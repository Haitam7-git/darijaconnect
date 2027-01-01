export type LlmRole = 'system' | 'user';

export interface LlmMessage {
  role: LlmRole;
  content: string;
}

export interface LlmProvider {
  complete(messages: LlmMessage[]): Promise<string>;
}

export interface OpenAiCompatibleLlmConfig {
  baseUrl: string;
  apiKey?: string;
  model: string;
  timeoutMs: number;
}

export interface GroundingPassage {
  id: string;
  title: string;
  organization: string;
  url: string;
  content: string;
}

export interface GroundedAnswerInput {
  question: string;
  language: 'fr' | 'ar' | 'darija' | 'mixed' | 'unknown';
  passages: GroundingPassage[];
}

export type GroundedAnswer =
  | {
      decision: 'answered';
      answer: string;
      citationIds: string[];
    }
  | {
      decision: 'insufficient_evidence';
    };
