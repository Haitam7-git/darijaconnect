import { BadGatewayException, GatewayTimeoutException } from '@nestjs/common';
import { OpenAiCompatibleLlmProvider } from './openai-compatible-llm.provider.js';

const messages = [
  { role: 'system' as const, content: 'Return JSON.' },
  { role: 'user' as const, content: '{"question":"Bonjour"}' },
];

function createProvider(overrides: Record<string, unknown> = {}) {
  return new OpenAiCompatibleLlmProvider({
    baseUrl: 'https://llm.example/v1',
    apiKey: 'test-secret',
    model: 'test-model',
    timeoutMs: 5000,
    ...overrides,
  });
}

describe('OpenAiCompatibleLlmProvider', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends a Chat Completions request and returns the message content', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [
            {
              finish_reason: 'stop',
              message: {
                role: 'assistant',
                content: '{"decision":"insufficient_evidence","answer":null,"citationIds":[]}',
              },
            },
          ],
        }),
        {
          status: 200,
          headers: { 'content-type': 'application/json' },
        },
      ),
    );

    vi.stubGlobal('fetch', fetchMock);

    const result = await createProvider().complete(messages);

    expect(result).toContain('insufficient_evidence');

    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];

    expect(url).toBe('https://llm.example/v1/chat/completions');
    expect(options.method).toBe('POST');
    expect((options.headers as Record<string, string>).Authorization).toBe('Bearer test-secret');

    const body = JSON.parse(options.body as string) as Record<string, unknown>;

    expect(body.model).toBe('test-model');
    expect(body.messages).toEqual(messages);
    expect(body.max_completion_tokens).toBe(900);
    expect(body.response_format).toEqual({ type: 'json_object' });
  });

  it('does not require an API key for local OpenAI-compatible endpoints', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [
            {
              finish_reason: 'stop',
              message: { content: '{"ok":true}' },
            },
          ],
        }),
        { status: 200 },
      ),
    );

    vi.stubGlobal('fetch', fetchMock);

    const provider = createProvider({
      baseUrl: 'http://localhost:11434/v1',
      apiKey: undefined,
    });

    await provider.complete(messages);

    const options = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(options.headers).not.toHaveProperty('Authorization');
  });

  it('rejects non-HTTPS remote endpoints', () => {
    expect(() => createProvider({ baseUrl: 'http://llm.example/v1' })).toThrow('must use HTTPS');
  });

  it('does not expose provider error bodies or credentials', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response('secret provider diagnostics', {
        status: 500,
      }),
    );

    vi.stubGlobal('fetch', fetchMock);

    await expect(createProvider().complete(messages)).rejects.toThrow(BadGatewayException);

    try {
      await createProvider().complete(messages);
    } catch (error) {
      expect((error as Error).message).not.toContain('secret provider diagnostics');
      expect((error as Error).message).not.toContain('test-secret');
    }
  });

  it('rejects truncated completions', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [
            {
              finish_reason: 'length',
              message: { content: '{"decision":' },
            },
          ],
        }),
        { status: 200 },
      ),
    );

    vi.stubGlobal('fetch', fetchMock);

    await expect(createProvider().complete(messages)).rejects.toThrow(BadGatewayException);
  });

  it('converts provider timeouts into a gateway timeout', async () => {
    const timeout = Object.assign(new Error('aborted'), {
      name: 'TimeoutError',
    });

    const fetchMock = vi.fn().mockRejectedValue(timeout);
    vi.stubGlobal('fetch', fetchMock);

    await expect(createProvider().complete(messages)).rejects.toThrow(GatewayTimeoutException);
  });
});
