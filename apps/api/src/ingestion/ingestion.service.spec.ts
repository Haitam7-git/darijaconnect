import { NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { type EmbeddingService } from '../embeddings/embedding.service.js';
import {
  IngestionConfigurationError,
  type AuthorizedDocumentFetcher,
} from './authorized-document-fetcher.js';
import { type HtmlTextExtractor } from './html-text-extractor.js';
import { type IngestionRepository } from './ingestion.repository.js';
import { IngestionService } from './ingestion.service.js';
import { type TextChunkingService } from './text-chunking.service.js';

const documentId = 'd3a7d143-9f8c-4e0b-a4a4-4c12c1252f76';
const runId = 'f8b55e1b-9a4c-4a3c-bcb5-93f9f4175d84';
const profile = {
  provider: 'cohere',
  model: 'embed-multilingual-v3.0',
  dimension: 3,
};
const source = {
  id: documentId,
  title: 'Passeport',
  url: 'https://official.example/passport',
  organization: 'Official organization',
  language: 'fr',
  version: 'v1',
};

describe('IngestionService', () => {
  const repository = {
    findAuthorizedSource: vi.fn(),
    createRun: vi.fn(),
    replaceChunksAndCompleteRun: vi.fn(),
    markFailed: vi.fn(),
  };

  const fetcher = {
    fetchDocument: vi.fn(),
  };

  const extractor = {
    extract: vi.fn(),
  };

  const chunker = {
    chunk: vi.fn(),
  };

  const embeddings = {
    embedDocuments: vi.fn(),
  };

  let service: IngestionService;

  beforeEach(() => {
    vi.clearAllMocks();

    service = new IngestionService(
      repository as unknown as IngestionRepository,
      fetcher as unknown as AuthorizedDocumentFetcher,
      extractor as unknown as HtmlTextExtractor,
      chunker as unknown as TextChunkingService,
      embeddings as unknown as EmbeddingService,
    );

    repository.findAuthorizedSource.mockResolvedValue(source);
    repository.createRun.mockResolvedValue(runId);
    repository.replaceChunksAndCompleteRun.mockResolvedValue(1);
    repository.markFailed.mockResolvedValue(undefined);

    fetcher.fetchDocument.mockResolvedValue({
      body: Buffer.from('<p>Texte officiel</p>'),
      contentType: 'text/html',
    });
    extractor.extract.mockReturnValue('Texte officiel');
    chunker.chunk.mockReturnValue(['Texte officiel']);
    embeddings.embedDocuments.mockResolvedValue({
      profile,
      vectors: [[0.1, 0.2, 0.3]],
    });
  });

  it('fetches, extracts, chunks, embeds and persists an authorized source', async () => {
    const result = await service.ingestAuthorizedDocument(documentId);

    expect(result).toEqual({
      runId,
      documentId,
      chunkCount: 1,
      embeddingProfile: profile,
    });

    expect(fetcher.fetchDocument).toHaveBeenCalledWith(source.url);
    expect(extractor.extract).toHaveBeenCalledOnce();
    expect(chunker.chunk).toHaveBeenCalledWith('Texte officiel');
    expect(embeddings.embedDocuments).toHaveBeenCalledWith(['Texte officiel']);

    const expectedHash = createHash('sha256').update('Texte officiel', 'utf8').digest('hex');

    expect(repository.replaceChunksAndCompleteRun).toHaveBeenCalledWith(
      documentId,
      runId,
      profile,
      [
        {
          ordinal: 0,
          content: 'Texte officiel',
          contentHash: expectedHash,
          vector: [0.1, 0.2, 0.3],
        },
      ],
    );

    expect(repository.markFailed).not.toHaveBeenCalled();
  });

  it('does not start a run when the source is not authorized', async () => {
    repository.findAuthorizedSource.mockResolvedValue(null);

    await expect(service.ingestAuthorizedDocument(documentId)).rejects.toBeInstanceOf(
      NotFoundException,
    );

    expect(repository.createRun).not.toHaveBeenCalled();
    expect(fetcher.fetchDocument).not.toHaveBeenCalled();
  });

  it('records missing ingestion configuration separately from embedding failures', async () => {
    fetcher.fetchDocument.mockRejectedValue(new IngestionConfigurationError());

    await expect(service.ingestAuthorizedDocument(documentId)).rejects.toBeInstanceOf(
      IngestionConfigurationError,
    );

    expect(repository.markFailed).toHaveBeenCalledWith(runId, 'INGESTION_CONFIGURATION_MISSING');
    expect(repository.replaceChunksAndCompleteRun).not.toHaveBeenCalled();
  });

  it('marks the run failed when fetching fails', async () => {
    fetcher.fetchDocument.mockRejectedValue(new Error('network detail'));

    await expect(service.ingestAuthorizedDocument(documentId)).rejects.toThrow('network detail');

    expect(repository.markFailed).toHaveBeenCalledWith(runId, 'INGESTION_FAILED');
    expect(repository.replaceChunksAndCompleteRun).not.toHaveBeenCalled();
  });
});
