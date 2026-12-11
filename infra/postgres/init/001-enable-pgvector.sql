-- Enables pgvector in the application database (POSTGRES_DB).
-- No table and no vector column is created here: the embedding dimension is still undecided.
CREATE EXTENSION IF NOT EXISTS vector;
