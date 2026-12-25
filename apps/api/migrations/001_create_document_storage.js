export const up = (pgm) => {
  pgm.sql(`
    CREATE TABLE public.source_document (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      title text NOT NULL,
      url text NOT NULL,
      organization text NOT NULL,
      language varchar(10) NOT NULL,
      version text NOT NULL,
      status text NOT NULL DEFAULT 'pending_review',
      reuse_authorized boolean NOT NULL DEFAULT false,
      reuse_authorized_at timestamptz,
      reuse_authorization_reference text,
      collected_at timestamptz NOT NULL DEFAULT now(),
      published_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),

      CONSTRAINT uq_source_document_url_version
        UNIQUE (url, version),

      CONSTRAINT ck_source_document_title
        CHECK (char_length(btrim(title)) > 0),

      CONSTRAINT ck_source_document_url
        CHECK (url ~* '^https?://'),

      CONSTRAINT ck_source_document_organization
        CHECK (char_length(btrim(organization)) > 0),

      CONSTRAINT ck_source_document_language
        CHECK (char_length(btrim(language)) > 0),

      CONSTRAINT ck_source_document_version
        CHECK (char_length(btrim(version)) > 0),

      CONSTRAINT ck_source_document_status
        CHECK (status IN ('pending_review', 'approved', 'rejected', 'archived')),

      CONSTRAINT ck_source_document_reuse_authorization
        CHECK (
          (
            reuse_authorized = false
            AND reuse_authorized_at IS NULL
            AND reuse_authorization_reference IS NULL
          )
          OR
          (
            reuse_authorized = true
            AND reuse_authorized_at IS NOT NULL
            AND NULLIF(btrim(reuse_authorization_reference), '') IS NOT NULL
          )
        ),

      CONSTRAINT ck_source_document_approved_requires_authorization
        CHECK (status <> 'approved' OR reuse_authorized = true)
    );
  `);

  pgm.sql(`
    CREATE TABLE public.document_chunk (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      document_id uuid NOT NULL,
      ordinal integer NOT NULL,
      language varchar(10) NOT NULL,
      content text NOT NULL,
      content_hash text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),

      CONSTRAINT fk_document_chunk_document
        FOREIGN KEY (document_id)
        REFERENCES public.source_document(id)
        ON DELETE RESTRICT,

      CONSTRAINT uq_document_chunk_document_ordinal
        UNIQUE (document_id, ordinal),

      CONSTRAINT ck_document_chunk_ordinal
        CHECK (ordinal >= 0),

      CONSTRAINT ck_document_chunk_language
        CHECK (char_length(btrim(language)) > 0),

      CONSTRAINT ck_document_chunk_content
        CHECK (char_length(btrim(content)) > 0),

      CONSTRAINT ck_document_chunk_content_hash
        CHECK (content_hash ~ '^[a-f0-9]{64}$')
    );
  `);

  pgm.sql(`
    CREATE TABLE public.ingestion_run (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      document_id uuid NOT NULL,
      started_at timestamptz NOT NULL DEFAULT now(),
      finished_at timestamptz,
      status varchar(20) NOT NULL DEFAULT 'running',
      error_code text,
      extracted_chunks integer NOT NULL DEFAULT 0,

      CONSTRAINT fk_ingestion_run_document
        FOREIGN KEY (document_id)
        REFERENCES public.source_document(id)
        ON DELETE RESTRICT,

      CONSTRAINT ck_ingestion_run_status
        CHECK (status IN ('running', 'succeeded', 'failed', 'cancelled')),

      CONSTRAINT ck_ingestion_run_finished_at
        CHECK (
          (status = 'running' AND finished_at IS NULL)
          OR
          (status <> 'running' AND finished_at IS NOT NULL)
        ),

      CONSTRAINT ck_ingestion_run_error_code
        CHECK (error_code IS NULL OR char_length(btrim(error_code)) > 0),

      CONSTRAINT ck_ingestion_run_extracted_chunks
        CHECK (extracted_chunks >= 0)
    );
  `);

  pgm.sql(`
    CREATE INDEX idx_source_document_status_collected
    ON public.source_document (status, collected_at DESC);
  `);

  pgm.sql(`
    CREATE INDEX idx_ingestion_run_document_started
    ON public.ingestion_run (document_id, started_at DESC);
  `);

  pgm.sql(`
    CREATE FUNCTION public.darijaconnect_set_source_document_updated_at()
    RETURNS trigger
    LANGUAGE plpgsql
    AS $function$
    BEGIN
      NEW.updated_at = clock_timestamp();
      RETURN NEW;
    END;
    $function$;
  `);

  pgm.sql(`
    CREATE TRIGGER trg_source_document_updated_at
    BEFORE UPDATE ON public.source_document
    FOR EACH ROW
    EXECUTE FUNCTION public.darijaconnect_set_source_document_updated_at();
  `);

  pgm.sql(`
    CREATE FUNCTION public.darijaconnect_assert_document_approved()
    RETURNS trigger
    LANGUAGE plpgsql
    AS $function$
    DECLARE
      source_status text;
      source_reuse_authorized boolean;
    BEGIN
      SELECT d.status, d.reuse_authorized
      INTO source_status, source_reuse_authorized
      FROM public.source_document AS d
      WHERE d.id = NEW.document_id
      FOR SHARE;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Source document % does not exist', NEW.document_id
          USING ERRCODE = '23503';
      END IF;

      IF source_status IS DISTINCT FROM 'approved'
        OR source_reuse_authorized IS DISTINCT FROM TRUE THEN
        RAISE EXCEPTION
          'Source document % is not approved for ingestion',
          NEW.document_id
          USING ERRCODE = '23514';
      END IF;

      RETURN NEW;
    END;
    $function$;
  `);

  pgm.sql(`
    CREATE TRIGGER trg_document_chunk_approved_source
    BEFORE INSERT OR UPDATE OF document_id
    ON public.document_chunk
    FOR EACH ROW
    EXECUTE FUNCTION public.darijaconnect_assert_document_approved();
  `);

  pgm.sql(`
    CREATE TRIGGER trg_ingestion_run_approved_source
    BEFORE INSERT OR UPDATE OF document_id
    ON public.ingestion_run
    FOR EACH ROW
    EXECUTE FUNCTION public.darijaconnect_assert_document_approved();
  `);
};

export const down = (pgm) => {
  pgm.sql(`
    DROP TRIGGER trg_document_chunk_approved_source
    ON public.document_chunk;
  `);

  pgm.sql(`
    DROP TRIGGER trg_ingestion_run_approved_source
    ON public.ingestion_run;
  `);

  pgm.sql(`
    DROP TRIGGER trg_source_document_updated_at
    ON public.source_document;
  `);

  pgm.sql(`
    DROP FUNCTION public.darijaconnect_assert_document_approved();
  `);

  pgm.sql(`
    DROP FUNCTION public.darijaconnect_set_source_document_updated_at();
  `);

  pgm.sql('DROP TABLE public.ingestion_run;');
  pgm.sql('DROP TABLE public.document_chunk;');
  pgm.sql('DROP TABLE public.source_document;');
};