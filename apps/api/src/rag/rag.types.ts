export type RagLanguage = 'fr' | 'ar' | 'darija' | 'mixed' | 'unknown';

export type RagStatus = 'answered' | 'insufficient_sources';

export interface RagSource {
  documentId: string;
  passageId: string;
  title: string;
  url: string;
}

export interface RagAnswer {
  status: RagStatus;
  language: RagLanguage;
  answer: string;
  sources: RagSource[];
}
