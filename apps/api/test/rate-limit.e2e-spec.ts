import { Controller, Get, Module, type INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import request from 'supertest';
import { configureApp } from '../src/app.setup.js';
import { AppConfigModule } from '../src/config/app-config.module.js';

@Controller('ping')
class PingController {
  @Get()
  ping() {
    return { ok: true };
  }
}

@Module({
  imports: [AppConfigModule, ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 2 }])],
  controllers: [PingController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
class RateLimitedTestModule {}

describe('Rate limiting (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [RateLimitedTestModule],
    }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('answers 429 with the unified error shape once the limit is exceeded', async () => {
    await request(app.getHttpServer()).get('/api/v1/ping').expect(200);
    await request(app.getHttpServer()).get('/api/v1/ping').expect(200);
    const response = await request(app.getHttpServer()).get('/api/v1/ping').expect(429);

    expect(response.body).toMatchObject({ code: 'TOO_MANY_REQUESTS' });
    expect(response.body.requestId).toBeTruthy();
  });
});
