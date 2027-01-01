import { plainToInstance } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  Min,
  validateSync,
} from 'class-validator';

export enum NodeEnv {
  Development = 'development',
  Test = 'test',
  Production = 'production',
}

/**
 * Typed description of the environment variables read by the API.
 *
 * Variables whose value is still an open team decision (LLM provider, embedding
 * model/dimension) are intentionally optional and have NO default.
 */
export class EnvironmentVariables {
  @IsEnum(NodeEnv)
  NODE_ENV: NodeEnv = NodeEnv.Development;

  @IsInt()
  @Min(1)
  @Max(65535)
  API_PORT: number = 3000;

  @IsUrl({ require_tld: false })
  FRONTEND_URL: string = 'http://localhost:4200';

  @IsString()
  POSTGRES_HOST: string = 'localhost';

  @IsInt()
  @Min(1)
  @Max(65535)
  POSTGRES_PORT: number = 5432;

  @IsString()
  POSTGRES_DB: string = 'darijaconnect';

  @IsString()
  POSTGRES_USER: string = 'darija_user';

  @IsOptional()
  @IsString()
  POSTGRES_PASSWORD?: string;

  @IsOptional()
  @IsString()
  DATABASE_URL?: string;

  @IsOptional()
  @IsString()
  LLM_PROVIDER?: string;

  @IsOptional()
  @IsString()
  LLM_API_KEY?: string;

  @IsOptional()
  @IsUrl({ require_tld: false, require_protocol: true })
  LLM_BASE_URL?: string;

  @IsOptional()
  @IsString()
  LLM_MODEL?: string;

  @IsOptional()
  @IsInt()
  @Min(1000)
  @Max(120000)
  LLM_TIMEOUT_MS: number = 30000;

  @IsOptional()
  @IsString()
  EMBEDDING_PROVIDER?: string;

  @IsOptional()
  @IsString()
  EMBEDDING_API_KEY?: string;

  @IsOptional()
  @IsInt()
  @Min(1000)
  @Max(120000)
  EMBEDDING_TIMEOUT_MS: number = 30000;

  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  @Max(1)
  RAG_MIN_SIMILARITY: number = 0.5;

  @IsOptional()
  @IsString()
  EMBEDDING_MODEL?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  EMBEDDING_DIMENSION?: number;

  @IsOptional()
  @IsString()
  INGESTION_ALLOWED_HOSTS?: string;

  @IsOptional()
  @IsInt()
  @Min(1000)
  @Max(120000)
  INGESTION_FETCH_TIMEOUT_MS: number = 15000;

  @IsOptional()
  @IsInt()
  @Min(1024)
  @Max(10485760)
  INGESTION_MAX_RESPONSE_BYTES: number = 5242880;
}

/** Treat empty strings (`KEY=` in .env) as "not set". */
function dropEmptyValues(config: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(config).filter(([, value]) => value !== ''));
}

export function validateEnv(config: Record<string, unknown>): EnvironmentVariables {
  const validated = plainToInstance(EnvironmentVariables, dropEmptyValues(config), {
    enableImplicitConversion: true,
    exposeDefaultValues: true,
  });

  const errors = validateSync(validated, { skipMissingProperties: false });
  if (errors.length > 0) {
    const details = errors
      .map((error) => `${error.property}: ${Object.values(error.constraints ?? {}).join(', ')}`)
      .join('; ');
    throw new Error(`Invalid environment configuration -> ${details}`);
  }

  if (
    validated.NODE_ENV === NodeEnv.Production &&
    (!validated.POSTGRES_PASSWORD || validated.POSTGRES_PASSWORD === 'CHANGE_ME')
  ) {
    throw new Error(
      'Invalid environment configuration -> POSTGRES_PASSWORD must be set in production',
    );
  }

  return validated;
}
