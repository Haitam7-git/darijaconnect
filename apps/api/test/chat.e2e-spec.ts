import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { RAG_PROVIDERS_CONFIGURED } from '../src/rag/rag.constants.js';

describe('Chat (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(RAG_PROVIDERS_CONFIGURED)
      .useValue(false)
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('POST /api/v1/chat/query returns the agreed response contract and request id', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/chat/query')
      .set('x-request-id', 'chat-request-123')
      .send({ question: 'Comment obtenir un passeport ?', sessionId: 'session-123' })
      .expect(200);

    expect(response.body).toMatchObject({
      requestId: 'chat-request-123',
      status: 'insufficient_sources',
      language: 'fr',
      answer: expect.any(String),
      sources: [],
    });
    expect(response.headers['x-request-id']).toBe('chat-request-123');
  });

  it('trims the question before processing it', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/chat/query')
      .send({ question: '   Comment obtenir un passeport ?   ' })
      .expect(200);

    expect(response.body.language).toBe('fr');
  });

  it('rejects a whitespace-only question after trimming', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/chat/query')
      .send({ question: '   ' })
      .expect(400);
  });

  it('rejects a question longer than 2000 characters', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/chat/query')
      .send({ question: 'a'.repeat(2001) })
      .expect(400);
  });

  it('rejects undocumented request properties', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/chat/query')
      .send({ question: 'Bonjour', debug: true })
      .expect(400);
  });

  it('includes the chat route in the OpenAPI document', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/docs-json').expect(200);

    expect(response.body.paths).toHaveProperty('/api/v1/chat/query');
  });
});