CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS synthetic_chunks (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    document_id TEXT NOT NULL,
    chunk_index INTEGER NOT NULL,

    language VARCHAR(10) NOT NULL,
    content TEXT NOT NULL,
    content_hash TEXT,

    is_synthetic BOOLEAN NOT NULL DEFAULT TRUE,
    embedding VECTOR,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_synthetic_chunk
        UNIQUE (document_id, chunk_index),

    CONSTRAINT chk_synthetic_only
        CHECK (is_synthetic = TRUE),

    CONSTRAINT chk_content_not_empty
        CHECK (length(trim(content)) > 0)
);

CREATE INDEX IF NOT EXISTS idx_synthetic_document
ON synthetic_chunks(document_id);
