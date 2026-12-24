-- L3 PROTOTYPE - migration 001: isolated table for the SYNTHETIC corpus only.
--
-- NOT applied by Docker at startup (infra/postgres/init only enables the extension).
-- Apply it explicitly, with the owner role of the database, after infra/sql/preflight_001.sql:
-- see infra/sql/README.md.
--
-- Atomic: BEGIN/COMMIT make the file all-or-nothing, also without psql --single-transaction.
-- Re-runnable: CREATE ... IF NOT EXISTS. WARNING: an existing table with the same name but a
-- different shape is NOT altered; run infra/sql/verify_001.sql afterwards to detect such a drift.
-- The embedding column has NO fixed dimension on purpose: model and dimension are still a team
-- decision (L2 section 4.4). No vector index can be created until it is decided.

BEGIN;

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS synthetic_chunks (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    document_id TEXT NOT NULL,
    chunk_index INTEGER NOT NULL,

    language VARCHAR(10) NOT NULL,
    content TEXT NOT NULL,
    content_hash TEXT NOT NULL,

    is_synthetic BOOLEAN NOT NULL DEFAULT TRUE,
    embedding VECTOR,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_synthetic_chunk
        UNIQUE (document_id, chunk_index),

    CONSTRAINT chk_synthetic_only
        CHECK (is_synthetic = TRUE),

    CONSTRAINT chk_content_not_empty
        CHECK (length(trim(content)) > 0),

    -- The importer detects changed text through content_hash: it must always be a SHA-256.
    CONSTRAINT chk_content_hash_sha256
        CHECK (content_hash ~ '^[0-9a-f]{64}$'),

    CONSTRAINT chk_chunk_index_positive
        CHECK (chunk_index >= 0)
);

CREATE INDEX IF NOT EXISTS idx_synthetic_document
ON synthetic_chunks(document_id);

COMMENT ON TABLE synthetic_chunks IS
    'DarijaConnect L3 prototype: FICTIONAL documents only. Never store official data here.';

COMMIT;
