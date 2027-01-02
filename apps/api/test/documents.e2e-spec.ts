import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { DatabaseService } from '../src/database/database.service.js';

describe('Documents / Sources (e2e)', () => {
  let app: INestApplication | undefined;
  let database: DatabaseService | undefined;
  let approvedId: string;
  let pendingId: string;

  const fixtureIds: string[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();

    database = app.get(DatabaseService);

    if (!database) {
      throw new Error('DatabaseService is unavailable for E2E tests.');
    }

    const marker = randomUUID();

    const pending = await database.query<{ id: string }>(
      `
        INSERT INTO public.source_document (
          title, url, organization, language, version
        )
        VALUES ($1, $2, $3, $4, $5)
        RETURNING id::text AS id
      `,
      [
        `E2E pending ${marker}`,
        `https://example.invalid/${marker}/pending`,
        'DarijaConnect E2E',
        'fr',
        `pending-${marker}`,
      ],
    );

    pendingId = pending.rows[0].id;
    fixtureIds.push(pendingId);

    const approved = await database.query<{ id: string }>(
      `
        INSERT INTO public.source_document (
          title, url, organization, language, version,
          status, reuse_authorized, reuse_authorized_at,
          reuse_authorization_reference
        )
        VALUES ($1, $2, $3, $4, $5, 'approved', TRUE, now(), $6)
        RETURNING id::text AS id
      `,
      [
        `E2E approved ${marker}`,
        `https://example.invalid/${marker}/approved`,
        'DarijaConnect E2E',
        'fr',
        `approved-${marker}`,
        `E2E-TEST-${marker}`,
      ],
    );

    approvedId = approved.rows[0].id;
    fixtureIds.push(approvedId);
  }, 20_000);

  afterAll(async () => {
    try {
      if (database && fixtureIds.length > 0) {
        await database.query(
          `
            DELETE FROM public.source_document
            WHERE id = ANY($1::uuid[])
          `,
          [fixtureIds],
        );
      }
    } finally {
      if (app) {
        await app.close();
      }
    }
  }, 20_000);

  it('lists only approved and authorized sources', async () => {
    const response = await request(app!.getHttpServer())
      .get('/api/v1/sources')
      .set('x-request-id', 'documents-e2e-list-123')
      .expect(200);

    expect(response.headers['x-request-id']).toBe('documents-e2e-list-123');
    expect(response.body.pagination).toMatchObject({
      limit: 20,
      offset: 0,
    });

    expect(
      response.body.items.some(
        (item: { id: string }) => item.id === approvedId,
      ),
    ).toBe(true);

    expect(
      response.body.items.some(
        (item: { id: string }) => item.id === pendingId,
      ),
    ).toBe(false);
  });

  it('supports pagination', async () => {
    const response = await request(app!.getHttpServer())
      .get('/api/v1/sources?limit=10&offset=0')
      .expect(200);

    expect(response.body.pagination).toMatchObject({
      limit: 10,
      offset: 0,
    });
  });

  it('returns metadata for an approved source', async () => {
    const response = await request(app!.getHttpServer())
      .get(`/api/v1/sources/${approvedId}`)
      .expect(200);

    expect(response.body).toMatchObject({
      id: approvedId,
      organization: 'DarijaConnect E2E',
      language: 'fr',
    });

    expect(response.body.title).toContain('E2E approved');
  });

  it('does not disclose a pending source', async () => {
    const response = await request(app!.getHttpServer())
      .get(`/api/v1/sources/${pendingId}`)
      .expect(404);

    expect(response.body).toMatchObject({
      requestId: expect.any(String),
      code: 'SOURCE_NOT_FOUND',
    });
  });

  it('rejects invalid UUIDs', async () => {
    const response = await request(app!.getHttpServer())
      .get('/api/v1/sources/not-a-uuid')
      .expect(400);

    expect(response.body).toMatchObject({
      requestId: expect.any(String),
      code: 'BAD_REQUEST',
    });
  });

  it('rejects invalid pagination and unknown parameters', async () => {
    await request(app!.getHttpServer())
      .get('/api/v1/sources?limit=101')
      .expect(400);

    await request(app!.getHttpServer())
      .get('/api/v1/sources?offset=-1')
      .expect(400);

    await request(app!.getHttpServer())
      .get('/api/v1/sources?unexpected=value')
      .expect(400);
  });

  it('documents both source routes in OpenAPI', async () => {
    const response = await request(app!.getHttpServer())
      .get('/api/v1/docs-json')
      .expect(200);

    expect(response.body.paths).toHaveProperty('/api/v1/sources');
    expect(response.body.paths).toHaveProperty('/api/v1/sources/{id}');
  });
});
