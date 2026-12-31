import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import {
  REQUEST_ID_HEADER,
  requestIdMiddleware,
} from './common/middleware/request-id.middleware.js';
import { requestLoggerMiddleware } from './common/middleware/request-logger.middleware.js';

export const API_PREFIX = 'api/v1';

/** Shared by main.ts and the e2e tests so both run the exact same HTTP pipeline. */
export function configureApp(app: INestApplication): void {
  const config = app.get(ConfigService);

  // Do not advertise the framework (Express adapter).
  (app.getHttpAdapter().getInstance() as { disable?: (name: string) => void }).disable?.(
    'x-powered-by',
  );

  app.use(requestIdMiddleware);
  app.use(requestLoggerMiddleware);
  app.setGlobalPrefix(API_PREFIX);

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());

  app.enableCors({
    origin: config.get<string>('FRONTEND_URL', 'http://localhost:4200'),
    exposedHeaders: [REQUEST_ID_HEADER],
  });

  if (config.get<string>('NODE_ENV') !== 'production') {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('DarijaConnect API')
        .setDescription('Multilingual RAG assistant for Moroccan public services.')
        .setVersion('0.1.0')
        .build(),
    );
    SwaggerModule.setup('docs', app, document, { useGlobalPrefix: true });
  }
}
