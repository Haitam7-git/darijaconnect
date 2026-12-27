import { Module, ServiceUnavailableException } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { LLM_PROVIDER } from './llm.constants.js';
import { LlmService } from './llm.service.js';
import type { LlmProvider } from './llm.types.js';
import { OpenAiCompatibleLlmProvider } from './openai-compatible-llm.provider.js';

class UnconfiguredLlmProvider implements LlmProvider {
  async complete(): Promise<string> {
    throw new ServiceUnavailableException(
      'No supported LLM provider is configured. Configure the LLM provider before generating answers.',
    );
  }
}

@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: LLM_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService): LlmProvider => {
        const provider = config.get<string>('LLM_PROVIDER')?.trim().toLowerCase();

        const baseUrl = config.get<string>('LLM_BASE_URL')?.trim();
        const model = config.get<string>('LLM_MODEL')?.trim();

        if (provider !== 'openai-compatible' || !baseUrl || !model) {
          return new UnconfiguredLlmProvider();
        }

        return new OpenAiCompatibleLlmProvider({
          baseUrl,
          model,
          apiKey: config.get<string>('LLM_API_KEY'),
          timeoutMs: config.get<number>('LLM_TIMEOUT_MS', 30000),
        });
      },
    },
    LlmService,
  ],
  exports: [LlmService],
})
export class LlmModule {}
