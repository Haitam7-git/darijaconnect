import { ServiceUnavailableException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { RagService } from '../rag/rag.service.js';
import { ChatService } from './chat.service.js';
import { detectChatLanguage } from './utils/chat-language.util.js';

const createService = (configured: boolean) => {
  const answerQuestion = vi.fn();
  const rag = { answerQuestion } as unknown as RagService;

  return {
    service: new ChatService(rag, configured),
    answerQuestion,
  };
};

describe('ChatService', () => {
  it('preserves the safe fallback when RAG providers are not configured', async () => {
    const { service, answerQuestion } = createService(false);

    const response = await service.query(
      { question: 'Comment obtenir un passeport marocain ?' },
      'request-chat-001',
    );

    expect(response.requestId).toBe('request-chat-001');
    expect(response.status).toBe('insufficient_sources');
    expect(response.language).toBe('fr');
    expect(response.answer).toContain('aucune source administrative officielle');
    expect(response.sources).toEqual([]);
    expect(answerQuestion).not.toHaveBeenCalled();
  });

  it('uses RAG and preserves verified citations when providers are configured', async () => {
    const { service, answerQuestion } = createService(true);

    answerQuestion.mockResolvedValue({
      status: 'answered',
      language: 'fr',
      answer: 'La démarche est décrite dans la source fournie.',
      sources: [
        {
          documentId: 'document-001',
          passageId: 'passage-001',
          title: 'Source officielle synthétique',
          url: 'https://example.invalid/source',
        },
      ],
    });

    const response = await service.query(
      { question: 'Comment obtenir un passeport marocain ?' },
      'request-chat-002',
    );

    expect(answerQuestion).toHaveBeenCalledWith(
      'Comment obtenir un passeport marocain ?',
      'fr',
    );
    expect(response).toEqual({
      requestId: 'request-chat-002',
      status: 'answered',
      language: 'fr',
      answer: 'La démarche est décrite dans la source fournie.',
      sources: [
        {
          documentId: 'document-001',
          passageId: 'passage-001',
          title: 'Source officielle synthétique',
          url: 'https://example.invalid/source',
        },
      ],
    });
  });

  it('preserves RAG abstention without inventing citations', async () => {
    const { service, answerQuestion } = createService(true);

    answerQuestion.mockResolvedValue({
      status: 'insufficient_sources',
      language: 'darija',
      answer: 'ما كايناش مصادر كافية.',
      sources: [],
    });

    const response = await service.query(
      { question: 'كيفاش نخرج جواز السفر؟' },
      'request-chat-003',
    );

    expect(response.status).toBe('insufficient_sources');
    expect(response.language).toBe('darija');
    expect(response.sources).toEqual([]);
  });

  it('does not hide real provider failures behind the fallback', async () => {
    const { service, answerQuestion } = createService(true);
    const failure = new ServiceUnavailableException('Provider unavailable.');

    answerQuestion.mockRejectedValue(failure);

    await expect(
      service.query(
        { question: 'Comment obtenir un passeport marocain ?' },
        'request-chat-004',
      ),
    ).rejects.toBe(failure);
  });
});

describe('detectChatLanguage', () => {
  it('recognizes French', () => {
    expect(detectChatLanguage('Comment obtenir un passeport ?')).toBe('fr');
  });

  it('recognizes Moroccan Darija in Arabic script', () => {
    expect(detectChatLanguage('كيفاش نخرج جواز السفر؟')).toBe('darija');
  });

  it('recognizes Moroccan Darija in Latin characters', () => {
    expect(detectChatLanguage('kifach ndir passeport ?')).toBe('darija');
  });

  it('recognizes mixed Arabic and Latin script', () => {
    expect(detectChatLanguage('بغيت savoir comment faire')).toBe('mixed');
  });

  it('does not guess an unsupported language', () => {
    expect(detectChatLanguage('hello there')).toBe('unknown');
  });
});