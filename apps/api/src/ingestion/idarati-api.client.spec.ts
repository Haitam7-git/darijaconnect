import {
  BadGatewayException,
  BadRequestException,
} from '@nestjs/common';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { IdaratiApiClient } from './idarati-api.client.js';

const PROCEDURE_ID = 'dfea8b5a-719c-4dc2-b269-0996748b808b';

const jsonResponse = (data: unknown): Response =>
  new Response(JSON.stringify(data), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });

describe('IdaratiApiClient', () => {
  let client: IdaratiApiClient;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    client = new IdaratiApiClient();
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('searches procedures using the expected query and language header', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        content: [
          {
            id: PROCEDURE_ID,
            title: 'Extrait acte de naissance',
            thematicId: 'theme-1',
            administrationId: 'admin-1',
            administrationTitle: 'Commune',
          },
        ],
        totalElements: 1,
      }),
    );

    const result = await client.searchProcedures(' acte de naissance ');

    expect(result.totalElements).toBe(1);
    expect(result.content[0].title).toBe('Extrait acte de naissance');

    const [input, options] = fetchMock.mock.calls[0] as [
      URL,
      RequestInit,
    ];

    const url = new URL(String(input));

    expect(url.origin).toBe('https://procedures.idarati.ma');
    expect(url.pathname).toBe(
      '/esapi/informational/v2/procedures/filter',
    );
    expect(url.searchParams.get('title')).toBe('acte de naissance');
    expect(url.searchParams.get('page')).toBe('0');
    expect(url.searchParams.get('size')).toBe('20');
    expect(options.headers).toMatchObject({
      Accept: 'application/json',
      'Content-Language': 'fr',
    });
  });

  it('retrieves and validates the four procedure resources', async () => {
    const procedure = {
      id: PROCEDURE_ID,
      locale: 'fr',
      title: 'Obtention d’un extrait de naissance',
      description: 'Description de test',
    };

    fetchMock.mockImplementation(async (input: unknown) => {
      const url = String(input);

      if (url.endsWith(`/${PROCEDURE_ID}/documents`)) {
        return jsonResponse([
          { id: 'doc-1', title: 'Copie de l’acte de naissance' },
        ]);
      }

      if (url.endsWith(`/${PROCEDURE_ID}/legal-provisions`)) {
        return jsonResponse([
          { id: 'law-1', content: 'Loi sur l’état civil' },
        ]);
      }

      if (url.endsWith(`/${PROCEDURE_ID}/durations`)) {
        return jsonResponse([
          {
            durationId: 0,
            description: 'Immédiatement',
            durationInDays: 1,
          },
        ]);
      }

      return jsonResponse(procedure);
    });

    const result = await client.getProcedureBundle(PROCEDURE_ID);

    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(result.procedure.title).toContain('naissance');
    expect(result.requiredDocuments).toHaveLength(1);
    expect(result.legalProvisions).toHaveLength(1);
    expect(result.durations[0].durationInDays).toBe(1);
    expect(result.durations[0].description).toBe('Immédiatement');
  });

  it('rejects an invalid procedure identifier before making a request', async () => {
    await expect(
      client.getProcedureBundle('invalid-id'),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects non-JSON upstream responses', async () => {
    fetchMock.mockResolvedValue(
      new Response('<html>Request rejected</html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      }),
    );

    await expect(
      client.searchProcedures('passeport'),
    ).rejects.toBeInstanceOf(BadGatewayException);
  });

  it('rejects malformed upstream JSON structures', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ unexpected: true }));

    await expect(
      client.searchProcedures('passeport'),
    ).rejects.toBeInstanceOf(BadGatewayException);
  });

  it('rejects invalid pagination parameters before making a request', async () => {
    await expect(
      client.searchProcedures('passeport', -1, 20),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
