import { BadGatewayException, GatewayTimeoutException } from '@nestjs/common';
import { type LlmMessage, type OpenAiCompatibleLlmConfig } from './llm.types.js';

interface ChatCompletionEnvelope {
  choices?: Array<{
    finish_reason?: string | null;
    message?: {
      content?: unknown;
    };
  }>;
}

export class OpenAiCompatibleLlmProvider {
  private readonly endpoint: string;

  constructor(private readonly config: OpenAiCompatibleLlmConfig) {
    const baseUrl = config.baseUrl.trim();

    let parsed: URL;

    try {
      parsed = new URL(baseUrl);
    } catch {
      throw new Error('LLM_BASE_URL must be a valid absolute URL.');
    }

    const hostname = parsed.hostname.toLowerCase();
    const loopbackHosts = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

    const secureProtocol =
      parsed.protocol === 'https:' || (parsed.protocol === 'http:' && loopbackHosts.has(hostname));

    if (!secureProtocol || parsed.username || parsed.password || parsed.search || parsed.hash) {
      throw new Error('LLM_BASE_URL must use HTTPS, except for a local loopback endpoint.');
    }

    if (!config.model.trim()) {
      throw new Error('LLM_MODEL must be configured.');
    }

    const baseWithSlash = parsed.toString().endsWith('/')
      ? parsed.toString()
      : `${parsed.toString()}/`;

    this.endpoint = new URL('chat/completions', baseWithSlash).toString();
  }

  async complete(messages: LlmMessage[]): Promise<string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };

    const apiKey = this.config.apiKey?.trim();

    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }

    let response: Response;

    try {
      response = await fetch(this.endpoint, {
        method: 'POST',
        headers,
        signal: AbortSignal.timeout(this.config.timeoutMs),
        body: JSON.stringify({
          model: this.config.model,
          messages,
          max_completion_tokens: 900,
          response_format: {
            type: 'json_object',
          },
        }),
      });
    } catch (error: unknown) {
      if (
        error instanceof Error &&
        (error.name === 'TimeoutError' || error.name === 'AbortError')
      ) {
        throw new GatewayTimeoutException('The LLM provider request timed out.');
      }

      throw new BadGatewayException('The LLM provider request failed.');
    }

    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);

      throw new BadGatewayException('The LLM provider returned an unsuccessful response.');
    }

    let envelope: ChatCompletionEnvelope;

    try {
      envelope = (await response.json()) as ChatCompletionEnvelope;
    } catch {
      throw new BadGatewayException('The LLM provider returned an invalid response.');
    }

    const choice = envelope.choices?.[0];

    if (
      !choice ||
      choice.finish_reason === 'length' ||
      choice.finish_reason === 'content_filter' ||
      typeof choice.message?.content !== 'string' ||
      !choice.message.content.trim()
    ) {
      throw new BadGatewayException('The LLM provider returned an incomplete completion.');
    }

    return choice.message.content;
  }
}
