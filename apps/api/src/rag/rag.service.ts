import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EmbeddingService } from '../embeddings/embedding.service.js';
import { LlmService } from '../llm/llm.service.js';
import { VectorRepository } from './vector.repository.js';
import type { RagAnswer, RagLanguage } from './rag.types.js';

const RETRIEVAL_LIMIT = 5;

const INSUFFICIENT_SOURCES_ANSWER: Record<RagLanguage, string> = {
  fr: 'Je ne peux pas répondre de manière fiable : les sources officielles disponibles ne permettent pas de vérifier suffisamment cette information.',
  ar: 'لا أستطيع تقديم جواب موثوق: المصادر الرسمية المتاحة لا تسمح بالتحقق الكافي من هذه المعلومات.',
  darija:
    'ما نقدرش نعطيك جواب موثوق: المصادر الرسمية المتوفرة ما كافياش باش نتحقق من هاد المعلومة.',
  mixed:
    'Je ne peux pas répondre de manière fiable : les sources officielles disponibles ne permettent pas de vérifier suffisamment cette information.',
  unknown:
    'Je ne peux pas répondre de manière fiable : les sources officielles disponibles ne permettent pas de vérifier suffisamment cette information.',
};

@Injectable()
export class RagService {
  constructor(
    private readonly embeddings: EmbeddingService,
    private readonly vectors: VectorRepository,
    private readonly llm: LlmService,
    private readonly config: ConfigService,
  ) {}

  async answerQuestion(question: string, language: RagLanguage = 'unknown'): Promise<RagAnswer> {
    if (typeof question !== 'string' || !question.trim() || question.length > 2000) {
      throw new BadRequestException('Question must contain between 1 and 2000 characters.');
    }

    const normalizedQuestion = question.trim();
    const embeddedQuery = await this.embeddings.embedQuery(normalizedQuestion);

    const retrieved = await this.vectors.findSimilarChunks(embeddedQuery, RETRIEVAL_LIMIT);

    const minimumSimilarity = this.config.get<number>('RAG_MIN_SIMILARITY', 0.5);
    const relevant = retrieved.filter(
      (chunk) => Number.isFinite(chunk.similarity) && chunk.similarity >= minimumSimilarity,
    );

    if (relevant.length === 0) {
      return this.insufficientSources(language);
    }

    const generated = await this.llm.generateGroundedAnswer({
      question: normalizedQuestion,
      language,
      passages: relevant.map((chunk) => ({
        id: chunk.chunkId,
        title: chunk.sourceTitle,
        organization: chunk.organization,
        url: chunk.sourceUrl,
        content: chunk.content,
      })),
    });

    if (generated.decision === 'insufficient_evidence') {
      return this.insufficientSources(language);
    }

    const retrievedById = new Map(relevant.map((chunk) => [chunk.chunkId, chunk]));

    const sources = generated.citationIds.map((citationId) => {
      const chunk = retrievedById.get(citationId);

      if (!chunk) {
        throw new Error('Validated LLM citation was not present in retrieval results.');
      }

      return {
        documentId: chunk.documentId,
        passageId: chunk.chunkId,
        title: chunk.sourceTitle,
        url: chunk.sourceUrl,
      };
    });

    if (sources.length === 0) {
      return this.insufficientSources(language);
    }

    return {
      status: 'answered',
      language,
      answer: generated.answer,
      sources,
    };
  }

  private insufficientSources(language: RagLanguage): RagAnswer {
    return {
      status: 'insufficient_sources',
      language,
      answer: INSUFFICIENT_SOURCES_ANSWER[language],
      sources: [],
    };
  }
}
