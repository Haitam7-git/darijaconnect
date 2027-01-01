import { EventEmitter } from 'node:events';
import { lookup as dnsLookup } from 'node:dns';
import type { ClientRequest, IncomingMessage } from 'node:http';
import { Readable } from 'node:stream';
import type { RequestOptions } from 'node:https';
import { ConfigService } from '@nestjs/config';
import {
  AuthorizedDocumentFetcher,
  IngestionConfigurationError,
  type SecureHttpsRequester,
  IngestionFetchError,
  isPublicUnicastAddress,
} from './authorized-document-fetcher.js';

interface TestAddress {
  address: string;
  family: 4 | 6;
}

interface ResponseSpec {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
}

function createConfig(values: Record<string, string | number>) {
  return {
    get: (key: string, fallback?: unknown) => values[key] ?? fallback,
  } as unknown as ConfigService;
}

function createResponse(spec: ResponseSpec): IncomingMessage {
  const stream = Readable.from(spec.body ? [Buffer.from(spec.body, 'utf8')] : []);

  Object.assign(stream, {
    statusCode: spec.statusCode,
    headers: spec.headers,
  });

  return stream as unknown as IncomingMessage;
}

function createHarness(
  responses: ResponseSpec[],
  addresses: TestAddress[] = [{ address: '8.8.8.8', family: 4 }],
  configValues: Record<string, string | number> = {},
) {
  const resolverMock = vi.fn(
    (
      _hostname: string,
      _options: { all: true; verbatim: true },
      callback: (error: NodeJS.ErrnoException | null, addresses: TestAddress[]) => void,
    ) => callback(null, addresses),
  );

  const resolver = resolverMock as unknown as typeof dnsLookup;

  const requestMock = vi.fn(
    (url: URL, options: RequestOptions, callback: (response: IncomingMessage) => void) => {
      const emitter = new EventEmitter();

      const request = Object.assign(emitter, {
        end: vi.fn(() => {
          const lookup = options.lookup;

          if (!lookup) {
            emitter.emit('error', new Error('Missing safe lookup.'));
            return;
          }

          lookup(url.hostname, { all: false }, (error) => {
            if (error) {
              emitter.emit('error', error);
              return;
            }

            const next = responses.shift();

            if (!next) {
              emitter.emit('error', new Error('No mock response was configured.'));
              return;
            }

            callback(createResponse(next));
          });
        }),
      });

      return request as unknown as ClientRequest;
    },
  );

  const requester: SecureHttpsRequester = { request: requestMock };

  const config = createConfig({
    INGESTION_ALLOWED_HOSTS: 'official.example',
    INGESTION_FETCH_TIMEOUT_MS: 15000,
    INGESTION_MAX_RESPONSE_BYTES: 1024,
    ...configValues,
  });

  const fetcher = new AuthorizedDocumentFetcher(config, requester, resolver);

  return {
    fetcher,
    requestMock,
    resolverMock,
  };
}

describe('AuthorizedDocumentFetcher', () => {
  it('reports a typed error when the ingestion host allowlist is missing', async () => {
    const { fetcher, requestMock } = createHarness([], [{ address: '8.8.8.8', family: 4 }], {
      INGESTION_ALLOWED_HOSTS: '',
    });

    const error = await fetcher
      .fetchDocument('https://official.example/page')
      .catch((caught) => caught);

    expect(error).toBeInstanceOf(IngestionConfigurationError);
    expect(error).toMatchObject({
      code: 'INGESTION_CONFIGURATION_MISSING',
    });
    expect(requestMock).not.toHaveBeenCalled();
  });

  it('fetches allowlisted HTTPS content using a connection-time DNS lookup', async () => {
    const { fetcher, requestMock, resolverMock } = createHarness([
      {
        statusCode: 200,
        headers: {
          'content-type': 'text/html; charset=utf-8',
        },
        body: '<main>Bonjour</main>',
      },
    ]);

    const result = await fetcher.fetchDocument('https://official.example/page');

    expect(result.contentType).toBe('text/html');
    expect(result.charset).toBe('utf-8');
    expect(result.body.toString('utf8')).toContain('Bonjour');

    expect(requestMock).toHaveBeenCalledOnce();

    const requestOptions = requestMock.mock.calls[0]?.[1];

    expect(requestOptions?.agent).toBe(false);
    expect(typeof requestOptions?.lookup).toBe('function');

    expect(resolverMock).toHaveBeenCalledWith(
      'official.example',
      { all: true, verbatim: true },
      expect.any(Function),
    );
  });

  it('rejects hosts that are not explicitly allowlisted', async () => {
    const { fetcher, requestMock } = createHarness([]);

    await expect(fetcher.fetchDocument('https://other.example/page')).rejects.toMatchObject({
      code: 'SOURCE_URL_NOT_ALLOWED',
    });

    expect(requestMock).not.toHaveBeenCalled();
  });

  it('rejects non-HTTPS URLs before making a request', async () => {
    const { fetcher, requestMock } = createHarness([]);

    await expect(fetcher.fetchDocument('http://official.example/page')).rejects.toBeInstanceOf(
      IngestionFetchError,
    );

    expect(requestMock).not.toHaveBeenCalled();
  });

  it('rejects redirects to hosts outside the allowlist', async () => {
    const { fetcher, requestMock } = createHarness([
      {
        statusCode: 302,
        headers: {
          location: 'https://other.example/redirected',
        },
        body: '',
      },
    ]);

    await expect(fetcher.fetchDocument('https://official.example/page')).rejects.toMatchObject({
      code: 'SOURCE_URL_NOT_ALLOWED',
    });

    expect(requestMock).toHaveBeenCalledOnce();
  });

  it('blocks private DNS results at connection time', async () => {
    const { fetcher, requestMock } = createHarness([], [{ address: '127.0.0.1', family: 4 }]);

    await expect(fetcher.fetchDocument('https://official.example/page')).rejects.toMatchObject({
      code: 'SOURCE_DNS_BLOCKED',
    });

    expect(requestMock).toHaveBeenCalledOnce();
  });

  it('blocks mixed public and private DNS answers', async () => {
    const { fetcher, requestMock } = createHarness(
      [],
      [
        { address: '8.8.8.8', family: 4 },
        { address: '10.0.0.5', family: 4 },
      ],
    );

    await expect(fetcher.fetchDocument('https://official.example/page')).rejects.toMatchObject({
      code: 'SOURCE_DNS_BLOCKED',
    });

    expect(requestMock).toHaveBeenCalledOnce();
  });

  it('rejects unsupported content types', async () => {
    const { fetcher } = createHarness([
      {
        statusCode: 200,
        headers: {
          'content-type': 'application/pdf',
        },
        body: 'not parsed as HTML',
      },
    ]);

    await expect(fetcher.fetchDocument('https://official.example/file.pdf')).rejects.toMatchObject({
      code: 'SOURCE_CONTENT_TYPE_UNSUPPORTED',
    });
  });

  it('rejects responses exceeding the configured body limit', async () => {
    const { fetcher } = createHarness(
      [
        {
          statusCode: 200,
          headers: {
            'content-type': 'text/plain',
          },
          body: 'This response is too large.',
        },
      ],
      [{ address: '8.8.8.8', family: 4 }],
      { INGESTION_MAX_RESPONSE_BYTES: 5 },
    );

    await expect(fetcher.fetchDocument('https://official.example/page')).rejects.toMatchObject({
      code: 'SOURCE_RESPONSE_TOO_LARGE',
    });
  });
});

describe('isPublicUnicastAddress', () => {
  it.each([
    '127.0.0.1',
    '10.0.0.1',
    '172.16.0.1',
    '192.168.1.1',
    '169.254.169.254',
    '100.64.0.1',
    '192.0.2.10',
    '198.18.0.1',
    '203.0.113.10',
    '224.0.0.1',
    '::',
    '::1',
    '::ffff:127.0.0.1',
    'fc00::1',
    'fe80::1',
    'ff02::1',
    '2001:db8::1',
  ])('rejects non-public address %s', (address) => {
    expect(isPublicUnicastAddress(address)).toBe(false);
  });

  it.each(['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111', '2001:4860:4860::8888'])(
    'accepts public unicast address %s',
    (address) => {
      expect(isPublicUnicastAddress(address)).toBe(true);
    },
  );

  it('rejects malformed addresses', () => {
    expect(isPublicUnicastAddress('not-an-ip-address')).toBe(false);
  });
});
