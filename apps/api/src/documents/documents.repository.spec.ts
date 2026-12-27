import { type DatabaseService } from '../database/database.service.js';
import { DocumentsRepository } from './documents.repository.js';

const queryMock = vi.fn();

const database = {
  query: queryMock,
} as unknown as DatabaseService;

describe('DocumentsRepository', () => {
  let repository: DocumentsRepository;

  beforeEach(() => {
    vi.clearAllMocks();
    repository = new DocumentsRepository(database);
  });

  it('lists only approved and reuse-authorized sources with pagination', async () => {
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

    queryMock.mockResolvedValueOnce({
      rows: [{ total: 1, items: [source] }],
    });

    const result = await repository.findApprovedPage(25, 10);

    expect(result).toEqual({
      items: [source],
      total: 1,
    });

    const [sql, values] = queryMock.mock.calls[0];

    expect(sql).toContain("status = 'approved'");
    expect(sql).toContain('reuse_authorized IS TRUE');
    expect(sql).toContain('ORDER BY collected_at DESC, id DESC');
    expect(values).toEqual([25, 10]);
  });

  it('returns an empty page while preserving the total count', async () => {
    queryMock.mockResolvedValueOnce({
      rows: [{ total: 4, items: [] }],
    });

    const result = await repository.findApprovedPage(20, 100);

    expect(result).toEqual({
      items: [],
      total: 4,
    });
  });

  it('finds a source only when it is approved and authorized', async () => {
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

    queryMock.mockResolvedValueOnce({
      rows: [source],
    });

    const result = await repository.findApprovedById(source.id);

    expect(result).toEqual(source);

    const [sql, values] = queryMock.mock.calls[0];

    expect(sql).toContain("status = 'approved'");
    expect(sql).toContain('reuse_authorized IS TRUE');
    expect(values).toEqual([source.id]);
  });

  it('returns null when no public source matches the identifier', async () => {
    queryMock.mockResolvedValueOnce({
      rows: [],
    });

    const result = await repository.findApprovedById(
      'd3a7d143-9f8c-4e0b-a4a4-4c12c1252f76',
    );

    expect(result).toBeNull();
  });
});