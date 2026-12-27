import { Inject, Injectable } from '@nestjs/common';
import { RAG_PROVIDERS_CONFIGURED } from '../rag/rag.constants.js';
import { RagService } from '../rag/rag.service.js';
import type { RagLanguage } from '../rag/rag.types.js';
import type { ChatRequestDto } from './dto/chat-request.dto.js';
import { ChatResponseDto } from './dto/chat-response.dto.js';
import { detectChatLanguage } from './utils/chat-language.util.js';

const NO_VERIFIED_SOURCES_ANSWER: Record<RagLanguage, string> = {
  fr: 'Je ne peux pas encore répondre de manière fiable : aucune source administrative officielle et vérifiée n’est actuellement connectée au service.',
  ar: 'لا أستطيع تقديم جواب موثوق حالياً، لأن الخدمة غير متصلة بعد بمصادر إدارية رسمية وموثّقة.',
  darija: 'ما نقدرش نعطيك جواب موثوق دابا، حيث الخدمة مازال ما مربوطاش بمصادر إدارية رسمية ومتحقّق منها.',
  mixed:
    'Je ne peux pas encore répondre de manière fiable : aucune source administrative officielle et vérifiée n’est actuellement connectée au service.',
  unknown:
    'Je ne peux pas encore répondre de manière fiable : aucune source administrative officielle et vérifiée n’est actuellement connectée au service.',
};

@Injectable()
export class ChatService {
  constructor(
    private readonly rag: RagService,
    @Inject(RAG_PROVIDERS_CONFIGURED)
    private readonly ragProvidersConfigured: boolean,
  ) {}

  async query(request: ChatRequestDto, requestId: string): Promise<ChatResponseDto> {
    const language = detectChatLanguage(request.question);

    // Preserve the original safe contract until both providers are configured.
    if (!this.ragProvidersConfigured) {
      return {
        requestId,
        status: 'insufficient_sources',
        language,
        answer: NO_VERIFIED_SOURCES_ANSWER[language],
        sources: [],
      };
    }

    // Real provider failures intentionally propagate; they are not evidence abstentions.
    const result = await this.rag.answerQuestion(
      request.question,
      language as RagLanguage,
    );

    return {
      requestId,
      status: result.status,
      language: result.language,
      answer: result.answer,
      sources: result.sources.map((source) => ({
        documentId: source.documentId,
        passageId: source.passageId,
        title: source.title,
        url: source.url,
      })),
    };
  }
}