export interface ChatRequest {
  question: string;
  sessionId?: string;
}

export interface ChatSource {
  documentId: string;
  passageId: string;
  title: string;
  url: string;
}

export type ChatStatus = 'answered' | 'clarification_needed' | 'insufficient_sources';

export interface ChatResponse {
  requestId: string;
  status: ChatStatus;
  language: string;
  answer: string;
  sources: ChatSource[];
}
