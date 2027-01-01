export type EmbeddingInputType = 'search_document' | 'search_query';

export interface EmbeddingProfile {
  provider: string;
  model: string;
  dimension: number;
}

export interface EmbeddingBatch {
  profile: EmbeddingProfile;
  vectors: number[][];
}

export interface EmbeddedQuery {
  profile: EmbeddingProfile;
  vector: number[];
}

export interface EmbeddingProvider {
  getProfile(): EmbeddingProfile;
  embed: (texts: string[], inputType: EmbeddingInputType) => Promise<number[][]>;
}
