-- READ-ONLY verification of migration 001.
-- Fails with a non-zero psql exit code on schema drift or data corruption.
\set ON_ERROR_STOP on
BEGIN READ ONLY;

DO $verify$
DECLARE
    schema_name TEXT := current_schema();
    missing_columns TEXT[];
    missing_constraints TEXT[];
    bad_rows BIGINT;
BEGIN
    IF schema_name IS NULL THEN
        RAISE EXCEPTION 'No current schema in search_path.';
    END IF;

    IF to_regclass('synthetic_chunks') IS NULL THEN
        RAISE EXCEPTION
            'synthetic_chunks does not exist in schema %.',
            schema_name;
    END IF;

    -- Verify exact expected column names, types and nullability.
    SELECT array_agg(expected.column_name)
    INTO missing_columns
    FROM (
        VALUES
            ('id', 'bigint', 'int8', 'NO'),
            ('document_id', 'text', 'text', 'NO'),
            ('chunk_index', 'integer', 'int4', 'NO'),
            ('language', 'character varying', 'varchar', 'NO'),
            ('content', 'text', 'text', 'NO'),
            ('content_hash', 'text', 'text', 'NO'),
            ('is_synthetic', 'boolean', 'bool', 'NO'),
            ('embedding', 'USER-DEFINED', 'vector', 'YES'),
            ('created_at', 'timestamp with time zone', 'timestamptz', 'NO')
    ) AS expected(column_name, data_type, udt_name, is_nullable)
    WHERE NOT EXISTS (
        SELECT 1
        FROM information_schema.columns actual
        WHERE actual.table_schema = schema_name
          AND actual.table_name = 'synthetic_chunks'
          AND actual.column_name = expected.column_name
          AND actual.data_type = expected.data_type
          AND actual.udt_name = expected.udt_name
          AND actual.is_nullable = expected.is_nullable
    );

    IF missing_columns IS NOT NULL THEN
        RAISE EXCEPTION
            'Missing or incompatible columns in %.synthetic_chunks: %',
            schema_name,
            array_to_string(missing_columns, ', ');
    END IF;

    -- Verify language length.
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = schema_name
          AND table_name = 'synthetic_chunks'
          AND column_name = 'language'
          AND character_maximum_length = 10
    ) THEN
        RAISE EXCEPTION
            'language column must be VARCHAR(10).';
    END IF;

    -- Verify constraints.
    SELECT array_agg(expected.constraint_name)
    INTO missing_constraints
    FROM unnest(ARRAY[
        'synthetic_chunks_pkey',
        'uq_synthetic_chunk',
        'chk_synthetic_only',
        'chk_content_not_empty',
        'chk_content_hash_sha256',
        'chk_chunk_index_positive'
    ]) AS expected(constraint_name)
    WHERE NOT EXISTS (
        SELECT 1
        FROM pg_constraint c
        WHERE c.conrelid = to_regclass('synthetic_chunks')
          AND c.conname = expected.constraint_name
          AND c.convalidated
    );

    IF missing_constraints IS NOT NULL THEN
        RAISE EXCEPTION
            'Missing or unvalidated constraints: %',
            array_to_string(missing_constraints, ', ');
    END IF;

    -- Verify the expected document index.
    IF NOT EXISTS (
        SELECT 1
        FROM pg_indexes
        WHERE schemaname = schema_name
          AND tablename = 'synthetic_chunks'
          AND indexname = 'idx_synthetic_document'
    ) THEN
        RAISE EXCEPTION
            'Required index idx_synthetic_document is missing.';
    END IF;

    -- Verify all existing rows.
    SELECT count(*)
    INTO bad_rows
    FROM synthetic_chunks
    WHERE is_synthetic IS NOT TRUE
       OR content_hash IS NULL
       OR content_hash !~ '^[0-9a-f]{64}$'
       OR length(trim(content)) = 0
       OR chunk_index < 0
       OR content_hash IS DISTINCT FROM
          encode(sha256(convert_to(content, 'UTF8')), 'hex');

    IF bad_rows > 0 THEN
        RAISE EXCEPTION
            'Integrity failure: % invalid row(s) detected.',
            bad_rows;
    END IF;

    RAISE NOTICE
        'Schema and data integrity checks passed for %.synthetic_chunks.',
        schema_name;
END
$verify$;

\echo '--- columns'
SELECT column_name, data_type, is_nullable, character_maximum_length
FROM information_schema.columns
WHERE table_schema = current_schema()
  AND table_name = 'synthetic_chunks'
ORDER BY ordinal_position;

\echo '--- constraints'
SELECT conname, pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE conrelid = to_regclass('synthetic_chunks')
ORDER BY conname;

\echo '--- content counts'
SELECT count(*) AS chunks,
       count(DISTINCT document_id) AS documents,
       count(embedding) AS with_embedding,
       count(*) - count(embedding) AS without_embedding
FROM synthetic_chunks;

\echo '--- embedding dimensions'
SELECT vector_dims(embedding) AS dimensions, count(*) AS chunks
FROM synthetic_chunks
WHERE embedding IS NOT NULL
GROUP BY 1
ORDER BY 1;

\echo '--- integrity'
SELECT
    count(*) FILTER (WHERE NOT is_synthetic) AS non_synthetic_rows,
    count(*) FILTER (
        WHERE content_hash IS NULL
           OR content_hash !~ '^[0-9a-f]{64}$'
    ) AS bad_hashes,
    count(*) FILTER (
        WHERE content_hash IS DISTINCT FROM
              encode(sha256(convert_to(content, 'UTF8')), 'hex')
    ) AS hash_content_mismatch
FROM synthetic_chunks;

ROLLBACK;
