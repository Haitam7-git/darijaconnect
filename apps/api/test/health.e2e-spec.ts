import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';

describe('Health (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/v1/health returns the application status', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/health').expect(200);

    expect(response.body).toMatchObject({ status: 'ok', service: 'darijaconnect-api' });
    expect(response.headers['x-request-id']).toBeTruthy();
  });

  it('echoes a valid client request id', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/health')
      .set('x-request-id', 'client-req-12345')
      .expect(200);

    expect(response.headers['x-request-id']).toBe('client-req-12345');
  });

  it('serves the OpenAPI document and the Swagger UI under the global prefix', async () => {
    await request(app.getHttpServer()).get('/api/v1/docs').expect(200);
    const json = await request(app.getHttpServer()).get('/api/v1/docs-json').expect(200);
    expect(json.body.paths).toHaveProperty('/api/v1/health');
  });

  it('returns the unified error shape for unknown routes', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/nope').expect(404);

    expect(response.body).toEqual({
      requestId: expect.any(String),
      code: 'NOT_FOUND',
      message: expect.any(String),
    });
    expect(response.headers['x-powered-by']).toBeUndefined();
  });
});
