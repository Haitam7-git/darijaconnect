import { ChatService } from './chat.service.js';
import { detectChatLanguage } from './utils/chat-language.util.js';

describe('ChatService', () => {
  const service = new ChatService();

  it('returns the supplied request id and an explicit insufficient-sources status', () => {
    const response = service.query(
      { question: 'Comment obtenir un passeport marocain ?' },
      'request-chat-001',
    );

    expect(response.requestId).toBe('request-chat-001');
    expect(response.status).toBe('insufficient_sources');
    expect(response.language).toBe('fr');
    expect(response.answer).toContain('aucune source administrative officielle');
    expect(response.sources).toEqual([]);
  });

  it('does not fabricate sources or claim an answer before RAG is connected', () => {
    const response = service.query(
      { question: 'كيفاش نخرج جواز السفر؟' },
      'request-chat-002',
    );

    expect(response.status).not.toBe('answered');
    expect(response.sources).toHaveLength(0);
    expect(response.language).toBe('darija');
    expect(response.answer).toContain('ما نقدرش');
  });
});

describe('detectChatLanguage', () => {
  it('recognizes a French question', () => {
    expect(detectChatLanguage('Comment obtenir un passeport ?')).toBe('fr');
  });

  it('recognizes Moroccan Darija written in Arabic script', () => {
    expect(detectChatLanguage('كيفاش نخرج جواز السفر؟')).toBe('darija');
  });

  it('recognizes Moroccan Darija written in Latin characters', () => {
    expect(detectChatLanguage('kifach ndir passeport ?')).toBe('darija');
  });

  it('marks mixed Arabic and Latin script as mixed', () => {
    expect(detectChatLanguage('بغيت savoir comment faire')).toBe('mixed');
  });

  it('does not guess a supported language for unrelated or ambiguous text', () => {
    expect(detectChatLanguage('hello there')).toBe('unknown');
  });
});