export const up = (pgm) => {
  pgm.sql('CREATE EXTENSION IF NOT EXISTS vector;');

  pgm.sql(
    'ALTER TABLE public.document_chunk\n' +
      '  ADD COLUMN embedding vector,\n' +
      '  ADD COLUMN embedding_provider text,\n' +
      '  ADD COLUMN embedding_model text,\n' +
      '  ADD COLUMN embedding_dimension integer,\n' +
      '  ADD COLUMN embedding_content_hash text,\n' +
      '  ADD COLUMN embedded_at timestamptz;\n',
  );

  pgm.sql(
    'ALTER TABLE public.document_chunk\n' +
      'ADD CONSTRAINT ck_document_chunk_embedding_profile\n' +
      'CHECK (\n' +
      '  (\n' +
      '    embedding IS NULL\n' +
      '    AND embedding_provider IS NULL\n' +
      '    AND embedding_model IS NULL\n' +
      '    AND embedding_dimension IS NULL\n' +
      '    AND embedding_content_hash IS NULL\n' +
      '    AND embedded_at IS NULL\n' +
      '  )\n' +
      '  OR\n' +
      '  (\n' +
      '    embedding IS NOT NULL\n' +
      "    AND NULLIF(btrim(embedding_provider), '') IS NOT NULL\n" +
      "    AND NULLIF(btrim(embedding_model), '') IS NOT NULL\n" +
      '    AND embedding_dimension IS NOT NULL\n' +
      '    AND embedding_dimension > 0\n' +
      '    AND vector_dims(embedding) = embedding_dimension\n' +
      '    AND embedding_content_hash IS NOT NULL\n' +
      '    AND embedding_content_hash = content_hash\n' +
      '    AND embedded_at IS NOT NULL\n' +
      '  )\n' +
      ');',
  );

  pgm.sql(
    'CREATE INDEX idx_document_chunk_embedding_profile\n' +
      'ON public.document_chunk (\n' +
      '  embedding_provider,\n' +
      '  embedding_model,\n' +
      '  embedding_dimension\n' +
      ')\n' +
      'WHERE embedding IS NOT NULL;',
  );
};

export const down = (pgm) => {
  pgm.sql('DROP INDEX public.idx_document_chunk_embedding_profile;');

  pgm.sql(
    'ALTER TABLE public.document_chunk\n' +
      '  DROP CONSTRAINT ck_document_chunk_embedding_profile,\n' +
      '  DROP COLUMN embedding,\n' +
      '  DROP COLUMN embedding_provider,\n' +
      '  DROP COLUMN embedding_model,\n' +
      '  DROP COLUMN embedding_dimension,\n' +
      '  DROP COLUMN embedding_content_hash,\n' +
      '  DROP COLUMN embedded_at;',
  );
};
