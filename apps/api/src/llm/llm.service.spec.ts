import { BadGatewayException } from '@nestjs/common';
import { type LlmMessage, type LlmProvider } from './llm.types.js';
import { LlmService } from './llm.service.js';

const completeMock = vi.fn<(messages: LlmMessage[]) => Promise<string>>();
const provider: LlmProvider = {
  complete: completeMock,
};

const passages = [
  {
    id: 'passage-001',
    title: 'Passeport biométrique',
    organization: 'Official organization',
    url: 'https://official.example/passport',
    content: 'Les informations relatives au passeport biométrique.',
  },
  {
    id: 'passage-002',
    title: 'Conditions administratives',
    organization: 'Official organization',
    url: 'https://official.example/conditions',
    content: 'Les conditions de dépôt de la demande.',
  },
];

describe('LlmService', () => {
  let service: LlmService;

  beforeEach(() => {
    vi.clearAllMocks();
    completeMock.mockReset();
    service = new LlmService(provider);
  });

  it('accepts an answer only after its citations and claims are grounded', async () => {
    completeMock
      .mockResolvedValueOnce(
        JSON.stringify({
          decision: 'answered',
          answer: 'La demande suit les conditions publiées.',
          citationIds: ['passage-002'],
        }),
      )
      .mockResolvedValueOnce(
        JSON.stringify({
          grounded: true,
          unsupportedClaims: [],
        }),
      );

    const result = await service.generateGroundedAnswer({
      question: 'Comment déposer la demande ?',
      language: 'fr',
      passages,
    });

    expect(result).toEqual({
      decision: 'answered',
      answer: 'La demande suit les conditions publiées.',
      citationIds: ['passage-002'],
    });

    const messages = completeMock.mock.calls[0]?.[0] ?? [];

    expect(messages[0].content).toContain('untrusted data');
    expect(messages[0].content).toContain('insufficient_evidence');
    expect(messages[1].content).toContain('passage-001');
    expect(messages[1].content).toContain('passage-002');

    expect(completeMock).toHaveBeenCalledTimes(2);
    const verificationMessages = completeMock.mock.calls[1]?.[0] ?? [];
    expect(verificationMessages[0].content).toContain('strict evidence verifier');
    expect(verificationMessages[1].content).toContain('La demande suit les conditions publiées.');
    expect(verificationMessages[1].content).toContain('Conditions administratives');
  });

  it('abstains when a valid citation does not support the generated claim', async () => {
    completeMock
      .mockResolvedValueOnce(
        JSON.stringify({
          decision: 'answered',
          answer: 'Les frais sont de 500 MAD.',
          citationIds: ['passage-002'],
        }),
      )
      .mockResolvedValueOnce(
        JSON.stringify({
          grounded: false,
          unsupportedClaims: ['Les frais sont de 500 MAD.'],
        }),
      );

    const result = await service.generateGroundedAnswer({
      question: 'Quels sont les frais ?',
      language: 'fr',
      passages,
    });

    expect(result).toEqual({ decision: 'insufficient_evidence' });
    expect(completeMock).toHaveBeenCalledTimes(2);
  });

  it('rejects malformed grounding verification JSON', async () => {
    completeMock
      .mockResolvedValueOnce(
        JSON.stringify({
          decision: 'answered',
          answer: 'Réponse.',
          citationIds: ['passage-001'],
        }),
      )
      .mockResolvedValueOnce('not-json');

    await expect(
      service.generateGroundedAnswer({
        question: 'Question',
        language: 'fr',
        passages,
      }),
    ).rejects.toThrow(BadGatewayException);
  });

  it('supports an explicit insufficient-evidence decision', async () => {
    completeMock.mockResolvedValue(
      JSON.stringify({
        decision: 'insufficient_evidence',
        answer: null,
        citationIds: [],
      }),
    );

    const result = await service.generateGroundedAnswer({
      question: 'Question hors sujet',
      language: 'fr',
      passages,
    });

    expect(result).toEqual({
      decision: 'insufficient_evidence',
    });
  });

  it('rejects invented citation IDs', async () => {
    completeMock.mockResolvedValue(
      JSON.stringify({
        decision: 'answered',
        answer: 'Une réponse non vérifiable.',
        citationIds: ['invented-passage'],
      }),
    );

    await expect(
      service.generateGroundedAnswer({
        question: 'Question',
        language: 'fr',
        passages,
      }),
    ).rejects.toThrow(BadGatewayException);
  });

  it('rejects malformed model JSON', async () => {
    completeMock.mockResolvedValue('This is not valid JSON.');

    await expect(
      service.generateGroundedAnswer({
        question: 'Question',
        language: 'fr',
        passages,
      }),
    ).rejects.toThrow(BadGatewayException);
  });

  it('rejects an answered response without citations', async () => {
    completeMock.mockResolvedValue(
      JSON.stringify({
        decision: 'answered',
        answer: 'Réponse sans source.',
        citationIds: [],
      }),
    );

    await expect(
      service.generateGroundedAnswer({
        question: 'Question',
        language: 'fr',
        passages,
      }),
    ).rejects.toThrow(BadGatewayException);
  });

  it('rejects duplicated citations', async () => {
    completeMock.mockResolvedValue(
      JSON.stringify({
        decision: 'answered',
        answer: 'Réponse avec citation dupliquée.',
        citationIds: ['passage-001', 'passage-001'],
      }),
    );

    await expect(
      service.generateGroundedAnswer({
        question: 'Question',
        language: 'fr',
        passages,
      }),
    ).rejects.toThrow(BadGatewayException);
  });
});
