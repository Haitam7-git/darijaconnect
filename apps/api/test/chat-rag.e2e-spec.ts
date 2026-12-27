import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { vi } from 'vitest';

import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { RagService } from '../src/rag/rag.service.js';
import { RAG_PROVIDERS_CONFIGURED } from '../src/rag/rag.constants.js';

const answerQuestion = vi.fn().mockResolvedValue({
  status: 'answered',
  language: 'fr',
  answer: 'La démarche est décrite dans la source officielle fournie.',
  sources: [
    {
      documentId: 'synthetic-document-001',
      passageId: 'synthetic-passage-001',
      title: 'Source officielle synthétique',
      url: 'https://example.invalid/source',
    },
  ],
});

describe('Chat with configured RAG providers (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    answerQuestion.mockClear();

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(RAG_PROVIDERS_CONFIGURED)
      .useValue(true)
      .overrideProvider(RagService)
      .useValue({ answerQuestion })
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns the RAG answer and verified citations through the HTTP endpoint', async () => {
    const question = 'Comment obtenir un passeport marocain ?';

    const response = await request(app.getHttpServer())
      .post('/api/v1/chat/query')
      .set('x-request-id', 'chat-rag-e2e-001')
      .send({ question })
      .expect(200);

    expect(response.body).toEqual({
      requestId: 'chat-rag-e2e-001',
      status: 'answered',
      language: 'fr',
      answer: 'La démarche est décrite dans la source officielle fournie.',
      sources: [
        {
          documentId: 'synthetic-document-001',
          passageId: 'synthetic-passage-001',
          title: 'Source officielle synthétique',
          url: 'https://example.invalid/source',
        },
      ],
    });

    expect(answerQuestion).toHaveBeenCalledWith(question, 'fr');
    expect(answerQuestion).toHaveBeenCalledOnce();
  });
});