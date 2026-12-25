import { NotFoundException } from '@nestjs/common';
import { DocumentsRepository } from './documents.repository.js';
import { DocumentsService } from './documents.service.js';

const findApprovedPageMock = vi.fn();
const findApprovedByIdMock = vi.fn();

const repository = {
  findApprovedPage: findApprovedPageMock,
  findApprovedById: findApprovedByIdMock,
} as unknown as DocumentsRepository;

describe('DocumentsService', () => {
  let service: DocumentsService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new DocumentsService(repository);
  });

  it('returns the paginated list of approved sources', async () => {
    const items = [
      {
        id: 'd3a7d143-9f8c-4e0b-a4a4-4c12c1252f76',
        title: 'Test source',
        url: 'https://example.invalid/source',
        organization: 'Test organization',
        language: 'fr',
        version: 'v1',
        collectedAt: '2026-12-25T00:00:00.000Z',
        publishedAt: null,
      },
    ];

    findApprovedPageMock.mockResolvedValueOnce({
      items,
      total: 1,
    });

    const result = await service.listSources({
      limit: 10,
      offset: 0,
    });

    expect(result).toEqual({
      items,
      pagination: {
        limit: 10,
        offset: 0,
        total: 1,
      },
    });
  });

  it('returns an approved source by identifier', async () => {
    const source = {
      id: 'd3a7d143-9f8c-4e0b-a4a4-4c12c1252f76',
      title: 'Test source',
      url: 'https://example.invalid/source',
      organization: 'Test organization',
      language: 'fr',
      version: 'v1',
      collectedAt: '2026-12-25T00:00:00.000Z',
      publishedAt: null,
    };

    findApprovedByIdMock.mockResolvedValueOnce(source);

    await expect(service.getSourceById(source.id)).resolves.toEqual(source);
  });

  it('returns a stable 404 error for a source that is not public', async () => {
    findApprovedByIdMock.mockResolvedValueOnce(null);

    await expect(
      service.getSourceById('d3a7d143-9f8c-4e0b-a4a4-4c12c1252f76'),
    ).rejects.toBeInstanceOf(NotFoundException);

    try {
      await service.getSourceById(
        'd3a7d143-9f8c-4e0b-a4a4-4c12c1252f76',
      );
    } catch (error) {
      expect((error as NotFoundException).getResponse()).toEqual({
        code: 'SOURCE_NOT_FOUND',
        message: 'Source not found',
      });
    }
  });
});