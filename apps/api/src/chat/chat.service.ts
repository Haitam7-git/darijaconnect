import { Injectable } from '@nestjs/common';
import type { ChatRequestDto } from './dto/chat-request.dto.js';
import { ChatResponseDto } from './dto/chat-response.dto.js';
import { detectChatLanguage } from './utils/chat-language.util.js';

const NO_VERIFIED_SOURCES_ANSWER = {
  fr: 'Je ne peux pas encore répondre de manière fiable : aucune source administrative officielle et vérifiée n’est actuellement connectée au service.',
  ar: 'لا أستطيع تقديم جواب موثوق حالياً، لأن الخدمة غير متصلة بعد بمصادر إدارية رسمية وموثّقة.',
  darija: 'ما نقدرش نعطيك جواب موثوق دابا، حيث الخدمة مازال ما مربوطاش بمصادر إدارية رسمية ومتحقّق منها.',
  mixed: 'Je ne peux pas encore répondre de manière fiable : aucune source administrative officielle et vérifiée n’est actuellement connectée au service.',
  unknown: 'Je ne peux pas encore répondre de manière fiable : aucune source administrative officielle et vérifiée n’est actuellement connectée au service.',
} as const;

@Injectable()
export class ChatService {
  /**
   * Safe first implementation: no retrieval or LLM provider is connected yet.
   * Never return an administrative answer or citation until verified passages exist.
   */
  query(request: ChatRequestDto, requestId: string): ChatResponseDto {
    const language = detectChatLanguage(request.question);

    // sessionId is accepted for API compatibility but is intentionally not stored yet.
    return {
      requestId,
      status: 'insufficient_sources',
      language,
      answer: NO_VERIFIED_SOURCES_ANSWER[language],
      sources: [],
    };
  }
}