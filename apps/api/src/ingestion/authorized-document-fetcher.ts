import { lookup as dnsLookup } from 'node:dns';
import { request as httpsRequest } from 'node:https';
import type { ClientRequest, IncomingMessage } from 'node:http';
import type { RequestOptions } from 'node:https';
import { isIP } from 'node:net';
import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import ipaddr from 'ipaddr.js';

export type IngestionFetchErrorCode =
  | 'SOURCE_URL_NOT_ALLOWED'
  | 'SOURCE_FETCH_FAILED'
  | 'SOURCE_REDIRECT_REJECTED'
  | 'SOURCE_RESPONSE_TOO_LARGE'
  | 'SOURCE_CONTENT_TYPE_UNSUPPORTED'
  | 'SOURCE_DNS_BLOCKED';

export class IngestionFetchError extends Error {
  constructor(readonly code: IngestionFetchErrorCode) {
    super(code);
    this.name = 'IngestionFetchError';
  }
}

export class IngestionConfigurationError extends ServiceUnavailableException {
  readonly code = 'INGESTION_CONFIGURATION_MISSING';

  constructor() {
    super('Document ingestion is disabled until its host allowlist is configured.');
  }
}

export interface FetchedDocument {
  body: Buffer;
  contentType: string;
  charset: string | null;
}

export interface SecureHttpsRequester {
  request(
    url: URL,
    options: RequestOptions,
    callback: (response: IncomingMessage) => void,
  ): ClientRequest;
}

type DnsResolver = typeof dnsLookup;

const DEFAULT_TIMEOUT_MS = 15000;
const DEFAULT_MAX_BYTES = 5 * 1024 * 1024;
const MAX_REDIRECTS = 3;

const defaultRequester: SecureHttpsRequester = {
  request: (url, options, callback) => httpsRequest(url, options, callback),
};

/**
 * Only globally routable unicast addresses are accepted.
 * ipaddr.process() normalizes IPv4-mapped IPv6 addresses before classification.
 */
export function isPublicUnicastAddress(address: string): boolean {
  try {
    return ipaddr.process(address).range() === 'unicast';
  } catch {
    return false;
  }
}

/**
 * DNS is resolved inside the actual HTTPS connection lookup callback.
 * Every returned address is checked, and only that validated answer is
 * returned to Node's socket layer. There is no second unchecked DNS lookup.
 */
export function createSafeDnsLookup(
  resolver: DnsResolver = dnsLookup,
): NonNullable<RequestOptions['lookup']> {
  const lookup: NonNullable<RequestOptions['lookup']> = (hostname, options, callback) => {
    resolver(hostname, { all: true, verbatim: true }, (error, addresses) => {
      if (error) {
        callback(error, '', 0);
        return;
      }

      if (
        addresses.length === 0 ||
        addresses.some(({ address }) => !isPublicUnicastAddress(address))
      ) {
        const blocked = Object.assign(new Error('DNS resolution returned a blocked destination.'), {
          code: 'EACCES',
        }) as NodeJS.ErrnoException;

        callback(blocked, '', 0);
        return;
      }

      if (options.all) {
        callback(null, addresses);
        return;
      }

      const selected = addresses[0];

      if (!selected) {
        const unavailable = Object.assign(new Error('DNS resolution returned no addresses.'), {
          code: 'EAI_FAIL',
        }) as NodeJS.ErrnoException;

        callback(unavailable, '', 0);
        return;
      }

      callback(null, selected.address, selected.family);
    });
  };

  return lookup;
}

export class AuthorizedDocumentFetcher {
  constructor(
    private readonly config: ConfigService,
    private readonly requester: SecureHttpsRequester = defaultRequester,
    private readonly resolver: DnsResolver = dnsLookup,
  ) {}

  async fetchDocument(sourceUrl: string): Promise<FetchedDocument> {
    const allowedHosts = new Set(
      (this.config.get<string>('INGESTION_ALLOWED_HOSTS', '') ?? '')
        .split(',')
        .map((host) => host.trim().toLowerCase())
        .filter(Boolean),
    );

    if (allowedHosts.size === 0) {
      throw new IngestionConfigurationError();
    }

    const timeoutMs = this.config.get<number>('INGESTION_FETCH_TIMEOUT_MS', DEFAULT_TIMEOUT_MS);

    const maxBytes = this.config.get<number>('INGESTION_MAX_RESPONSE_BYTES', DEFAULT_MAX_BYTES);

    let currentUrl = sourceUrl;
    const visited = new Set<string>();

    for (let redirectCount = 0; redirectCount <= MAX_REDIRECTS; redirectCount += 1) {
      const parsedUrl = this.validateUrl(currentUrl, allowedHosts);
      parsedUrl.hash = '';
      currentUrl = parsedUrl.toString();

      if (visited.has(currentUrl)) {
        throw new IngestionFetchError('SOURCE_REDIRECT_REJECTED');
      }

      visited.add(currentUrl);

      const response = await this.sendRequest(parsedUrl, timeoutMs);

      const status = response.statusCode ?? 0;

      if ([301, 302, 303, 307, 308].includes(status)) {
        const location = this.getHeader(response.headers.location);
        response.resume();

        if (!location || redirectCount === MAX_REDIRECTS) {
          throw new IngestionFetchError('SOURCE_REDIRECT_REJECTED');
        }

        currentUrl = new URL(location, currentUrl).toString();
        continue;
      }

      if (status < 200 || status >= 300) {
        response.resume();
        throw new IngestionFetchError('SOURCE_FETCH_FAILED');
      }

      const rawContentType = this.getHeader(response.headers['content-type']);

      const contentType = rawContentType.split(';')[0].trim().toLowerCase();

      const charsetParameter = rawContentType
        .split(';')
        .slice(1)
        .map((parameter) => parameter.trim())
        .find((parameter) => parameter.toLowerCase().startsWith('charset='));

      let charset = charsetParameter ? charsetParameter.slice('charset='.length).trim() : null;

      if (charset?.startsWith('"') && charset.endsWith('"')) {
        charset = charset.slice(1, -1);
      } else if (charset?.startsWith("'") && charset.endsWith("'")) {
        charset = charset.slice(1, -1);
      }

      if (!['text/html', 'application/xhtml+xml', 'text/plain'].includes(contentType)) {
        response.destroy();
        throw new IngestionFetchError('SOURCE_CONTENT_TYPE_UNSUPPORTED');
      }

      const declaredLength = Number(this.getHeader(response.headers['content-length']));

      if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
        response.destroy();
        throw new IngestionFetchError('SOURCE_RESPONSE_TOO_LARGE');
      }

      const buffers: Buffer[] = [];
      let totalBytes = 0;

      try {
        for await (const chunk of response) {
          const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);

          totalBytes += buffer.byteLength;

          if (totalBytes > maxBytes) {
            response.destroy();
            throw new IngestionFetchError('SOURCE_RESPONSE_TOO_LARGE');
          }

          buffers.push(buffer);
        }
      } catch (error: unknown) {
        response.destroy();

        if (error instanceof IngestionFetchError) {
          throw error;
        }

        throw new IngestionFetchError('SOURCE_FETCH_FAILED');
      }

      return {
        body: Buffer.concat(buffers, totalBytes),
        contentType,
        charset,
      };
    }

    throw new IngestionFetchError('SOURCE_REDIRECT_REJECTED');
  }

  private sendRequest(url: URL, timeoutMs: number): Promise<IncomingMessage> {
    return new Promise((resolve, reject) => {
      let request: ClientRequest;

      try {
        request = this.requester.request(
          url,
          {
            method: 'GET',
            agent: false,
            signal: AbortSignal.timeout(timeoutMs),
            lookup: createSafeDnsLookup(this.resolver),
            headers: {
              Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9',
              'User-Agent': 'DarijaConnectSourceIngestion/1.0',
            },
          },
          resolve,
        );
      } catch {
        reject(new IngestionFetchError('SOURCE_FETCH_FAILED'));
        return;
      }

      request.once('error', (error: NodeJS.ErrnoException) => {
        if (error.code === 'EACCES') {
          reject(new IngestionFetchError('SOURCE_DNS_BLOCKED'));
          return;
        }

        reject(new IngestionFetchError('SOURCE_FETCH_FAILED'));
      });

      request.end();
    });
  }

  private validateUrl(url: string, allowedHosts: Set<string>): URL {
    let parsed: URL;

    try {
      parsed = new URL(url);
    } catch {
      throw new IngestionFetchError('SOURCE_URL_NOT_ALLOWED');
    }

    const hostname = parsed.hostname.toLowerCase();

    const localHostname =
      hostname === 'localhost' ||
      hostname.endsWith('.localhost') ||
      hostname.endsWith('.local') ||
      hostname.endsWith('.internal') ||
      hostname.endsWith('.home.arpa');

    if (
      parsed.protocol !== 'https:' ||
      parsed.username !== '' ||
      parsed.password !== '' ||
      (parsed.port !== '' && parsed.port !== '443') ||
      isIP(hostname) !== 0 ||
      localHostname ||
      !allowedHosts.has(hostname)
    ) {
      throw new IngestionFetchError('SOURCE_URL_NOT_ALLOWED');
    }

    return parsed;
  }

  private getHeader(header: string | string[] | undefined): string {
    if (Array.isArray(header)) {
      return header[0] ?? '';
    }

    return header ?? '';
  }
}
