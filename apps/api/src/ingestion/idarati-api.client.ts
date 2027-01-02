import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';

export type IdaratiLanguage = 'fr' | 'ar' | 'amz';

export interface IdaratiProcedureSummary {
  id: string;
  title: string;
  thematicId: string | null;
  administrationId: string | null;
  administrationTitle: string | null;
}

export interface IdaratiProcedureSearchResult {
  content: IdaratiProcedureSummary[];
  totalElements: number;
  page: number;
  size: number;
}

export type IdaratiProcedure = Record<string, unknown> & {
  id: string;
  title: string;
  locale: string;
};

export type IdaratiRequiredDocument = Record<string, unknown> & {
  id: string;
  title: string;
};

export type IdaratiLegalProvision = Record<string, unknown> & {
  id: string;
  content: string;
};

export type IdaratiDuration = Record<string, unknown> & {
  durationId: number;
  durationInDays: number | null;
  description: string | null;
};

export interface IdaratiProcedureBundle {
  procedure: IdaratiProcedure;
  requiredDocuments: IdaratiRequiredDocument[];
  legalProvisions: IdaratiLegalProvision[];
  durations: IdaratiDuration[];
}

const API_BASE_URL = 'https://procedures.idarati.ma/esapi/';
const API_PATH = 'informational/v2/procedures/';
const REQUEST_TIMEOUT_MS = 15000;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requiredString(
  value: unknown,
  field: string,
): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new BadGatewayException(
      `Idarati response contains an invalid ${field}.`,
    );
  }

  return value;
}

function requiredArray(value: unknown, field: string): unknown[] {
  if (!Array.isArray(value)) {
    throw new BadGatewayException(
      `Idarati response contains an invalid ${field}.`,
    );
  }

  return value;
}

@Injectable()
export class IdaratiApiClient {
  async searchProcedures(
    title: string,
    page = 0,
    size = 20,
    language: IdaratiLanguage = 'fr',
  ): Promise<IdaratiProcedureSearchResult> {
    if (
      typeof title !== 'string' ||
      !title.trim() ||
      title.trim().length > 200
    ) {
      throw new BadRequestException('A valid procedure title is required.');
    }

    if (
      !Number.isSafeInteger(page) ||
      page < 0 ||
      !Number.isSafeInteger(size) ||
      size < 1 ||
      size > 100
    ) {
      throw new BadRequestException('Invalid pagination parameters.');
    }

    this.assertLanguage(language);

    const url = new URL(
      'informational/v2/procedures/filter',
      API_BASE_URL,
    );

    url.search = new URLSearchParams({
      title: title.trim(),
      page: String(page),
      size: String(size),
    }).toString();

    const response = await this.getJson(url, language);

    if (!isRecord(response)) {
      throw new BadGatewayException('Invalid Idarati search response.');
    }

    const content = requiredArray(response.content, 'procedure list');

    if (
      typeof response.totalElements !== 'number' ||
      !Number.isSafeInteger(response.totalElements) ||
      response.totalElements < 0
    ) {
      throw new BadGatewayException('Invalid Idarati pagination metadata.');
    }

    const procedures = content.map((item): IdaratiProcedureSummary => {
      if (!isRecord(item)) {
        throw new BadGatewayException('Invalid procedure item.');
      }

      return {
        id: requiredString(item.id, 'procedure id'),
        title: requiredString(item.title, 'procedure title'),
        thematicId:
          typeof item.thematicId === 'string' ? item.thematicId : null,
        administrationId:
          typeof item.administrationId === 'string'
            ? item.administrationId
            : null,
        administrationTitle:
          typeof item.administrationTitle === 'string'
            ? item.administrationTitle
            : null,
      };
    });

    return {
      content: procedures,
      totalElements: response.totalElements,
      page,
      size,
    };
  }

  async getProcedureBundle(
    procedureId: string,
    language: IdaratiLanguage = 'fr',
  ): Promise<IdaratiProcedureBundle> {
    if (!UUID_PATTERN.test(procedureId)) {
      throw new BadRequestException('Invalid procedure identifier.');
    }

    this.assertLanguage(language);

    const encodedId = encodeURIComponent(procedureId);
    const base = `${API_PATH}${encodedId}`;

    // Sequential requests avoid sending a burst of requests to the upstream API.
    const rawProcedure = await this.getJson(
      new URL(base, API_BASE_URL),
      language,
    );

    const rawDocuments = await this.getJson(
      new URL(`${base}/documents`, API_BASE_URL),
      language,
    );

    const rawLegalProvisions = await this.getJson(
      new URL(`${base}/legal-provisions`, API_BASE_URL),
      language,
    );

    const rawDurations = await this.getJson(
      new URL(`${base}/durations`, API_BASE_URL),
      language,
    );

    if (
      !isRecord(rawProcedure) ||
      rawProcedure.id !== procedureId
    ) {
      throw new BadGatewayException(
        'Idarati returned an unexpected procedure.',
      );
    }

    const procedure = {
      ...rawProcedure,
      id: requiredString(rawProcedure.id, 'procedure id'),
      title: requiredString(rawProcedure.title, 'procedure title'),
      locale: requiredString(rawProcedure.locale, 'procedure locale'),
    } as IdaratiProcedure;

    const requiredDocuments = requiredArray(
      rawDocuments,
      'required documents',
    ).map((item): IdaratiRequiredDocument => {
      if (!isRecord(item)) {
        throw new BadGatewayException('Invalid required document.');
      }

      return {
        ...item,
        id: requiredString(item.id, 'document id'),
        title: requiredString(item.title, 'document title'),
      };
    });

    const legalProvisions = requiredArray(
      rawLegalProvisions,
      'legal provisions',
    ).map((item): IdaratiLegalProvision => {
      if (!isRecord(item)) {
        throw new BadGatewayException('Invalid legal provision.');
      }

      return {
        ...item,
        id: requiredString(item.id, 'legal provision id'),
        content: requiredString(item.content, 'legal provision content'),
      };
    });

    const durations = requiredArray(
      rawDurations,
      'durations',
    ).map((item): IdaratiDuration => {
      if (!isRecord(item)) {
        throw new BadGatewayException('Invalid duration.');
      }

      const durationInDays = item.durationInDays;
      const description = item.description;

      if (
        typeof item.durationId !== 'number' ||
        !Number.isSafeInteger(item.durationId) ||
        !(
          durationInDays === null ||
          (typeof durationInDays === 'number' &&
            Number.isFinite(durationInDays) &&
            durationInDays >= 0)
        ) ||
        !(description === null || typeof description === 'string')
      ) {
        throw new BadGatewayException('Invalid duration fields.');
      }

      return {
        ...item,
        durationId: item.durationId,
        durationInDays,
        description,
      } as IdaratiDuration;
    });

    return {
      procedure,
      requiredDocuments,
      legalProvisions,
      durations,
    };
  }

  private async getJson(
    url: URL,
    language: IdaratiLanguage,
  ): Promise<unknown> {
    let response: Response;

    try {
      response = await fetch(url, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'Content-Language': language,
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw new ServiceUnavailableException(
        'Unable to reach the Idarati API.',
      );
    }

    if (!response.ok) {
      throw new BadGatewayException(
        `Idarati API returned HTTP ${response.status}.`,
      );
    }

    const contentType = response.headers.get('content-type') ?? '';

    if (!contentType.toLowerCase().includes('application/json')) {
      throw new BadGatewayException(
        'Idarati returned a non-JSON response.',
      );
    }

    try {
      return await response.json();
    } catch {
      throw new BadGatewayException(
        'Idarati returned malformed JSON.',
      );
    }
  }

  private assertLanguage(language: string): void {
    if (!['fr', 'ar', 'amz'].includes(language)) {
      throw new BadRequestException('Unsupported Idarati language.');
    }
  }
}
