import { type ConfigService } from '@nestjs/config';
import { type EmbeddingService } from '../embeddings/embedding.service.js';
import { type LlmService } from '../llm/llm.service.js';
import { RagService } from './rag.service.js';
import { type VectorRepository } from './vector.repository.js';

const embeddings = {
  embedQuery: vi.fn(),
};

const vectors = {
  findSimilarChunks: vi.fn(),
};

const llm = {
  generateGroundedAnswer: vi.fn(),
};

const config = {
  get: vi.fn().mockReturnValue(0.5),
};

const embeddedQuery = {
  profile: {
    provider: 'cohere',
    model: 'test-model',
    dimension: 3,
  },
  vector: [0.1, 0.2, 0.3],
};

const retrieved = [
  {
    chunkId: 'passage-001',
    documentId: 'document-001',
    sourceTitle: 'Passeport biométrique',
    sourceUrl: 'https://official.example/passport',
    organization: 'Official organization',
    sourceVersion: 'v1',
    chunkOrdinal: 0,
    chunkLanguage: 'fr',
    content: 'Informations vérifiées sur le passeport.',
    similarity: 0.92,
  },
  {
    chunkId: 'passage-002',
    documentId: 'document-002',
    sourceTitle: 'Acte de naissance',
    sourceUrl: 'https://official.example/birth',
    organization: 'Another organization',
    sourceVersion: 'v1',
    chunkOrdinal: 0,
    chunkLanguage: 'fr',
    content: 'Informations sur les actes de naissance.',
    similarity: 0.84,
  },
];

describe('RagService', () => {
  let service: RagService;

  beforeEach(() => {
    vi.clearAllMocks();
    config.get.mockReturnValue(0.5);

    embeddings.embedQuery.mockResolvedValue(embeddedQuery);
    vectors.findSimilarChunks.mockResolvedValue(retrieved);

    service = new RagService(
      embeddings as unknown as EmbeddingService,
      vectors as unknown as VectorRepository,
      llm as unknown as LlmService,
      config as unknown as ConfigService,
    );
  });

  it('returns insufficient_sources without calling the LLM when retrieval is empty', async () => {
    vectors.findSimilarChunks.mockResolvedValue([]);

    const result = await service.answerQuestion('Comment obtenir un passeport ?', 'fr');

    expect(result.status).toBe('insufficient_sources');
    expect(result.sources).toEqual([]);
    expect(result.answer).toContain('sources officielles');
    expect(llm.generateGroundedAnswer).not.toHaveBeenCalled();
  });

  it('returns only citations validated by the LLM service', async () => {
    llm.generateGroundedAnswer.mockResolvedValue({
      decision: 'answered',
      answer: 'La demande suit les conditions officielles.',
      citationIds: ['passage-001'],
    });

    const result = await service.answerQuestion('Comment obtenir un passeport ?', 'fr');

    expect(result).toEqual({
      status: 'answered',
      language: 'fr',
      answer: 'La demande suit les conditions officielles.',
      sources: [
        {
          documentId: 'document-001',
          passageId: 'passage-001',
          title: 'Passeport biométrique',
          url: 'https://official.example/passport',
        },
      ],
    });

    expect(embeddings.embedQuery).toHaveBeenCalledWith('Comment obtenir un passeport ?');
    expect(vectors.findSimilarChunks).toHaveBeenCalledWith(embeddedQuery, 5);
  });

  it('returns insufficient_sources when the LLM abstains', async () => {
    llm.generateGroundedAnswer.mockResolvedValue({
      decision: 'insufficient_evidence',
    });

    const result = await service.answerQuestion('Question non couverte', 'darija');

    expect(result.status).toBe('insufficient_sources');
    expect(result.answer).toContain('ما نقدرش');
    expect(result.sources).toEqual([]);
  });

  it('abstains when every retrieved passage is below the minimum similarity', async () => {
    vectors.findSimilarChunks.mockResolvedValue(
      retrieved.map((chunk) => ({ ...chunk, similarity: 0.49 })),
    );

    const result = await service.answerQuestion('Question non couverte', 'fr');

    expect(result.status).toBe('insufficient_sources');
    expect(llm.generateGroundedAnswer).not.toHaveBeenCalled();
  });

  it('passes only relevant passages and accepts the exact threshold boundary', async () => {
    vectors.findSimilarChunks.mockResolvedValue([
      { ...retrieved[0], similarity: 0.5 },
      { ...retrieved[1], similarity: 0.49 },
    ]);

    llm.generateGroundedAnswer.mockResolvedValue({
      decision: 'answered',
      answer: 'Réponse fondée.',
      citationIds: ['passage-001'],
    });

    const result = await service.answerQuestion('Question', 'fr');

    expect(result.status).toBe('answered');

    const call = llm.generateGroundedAnswer.mock.calls[0]?.[0];
    expect(call?.passages.map((passage: { id: string }) => passage.id)).toEqual(['passage-001']);
  });

  it('respects the configured minimum similarity', async () => {
    config.get.mockReturnValue(0.9);

    llm.generateGroundedAnswer.mockResolvedValue({
      decision: 'answered',
      answer: 'Réponse fondée.',
      citationIds: ['passage-001'],
    });

    await service.answerQuestion('Question', 'fr');

    const call = llm.generateGroundedAnswer.mock.calls[0]?.[0];
    expect(call?.passages.map((passage: { id: string }) => passage.id)).toEqual(['passage-001']);
  });

  it('rejects invalid questions before calling external services', async () => {
    await expect(service.answerQuestion('   ', 'fr')).rejects.toThrow();

    expect(embeddings.embedQuery).not.toHaveBeenCalled();
    expect(vectors.findSimilarChunks).not.toHaveBeenCalled();
  });
});
