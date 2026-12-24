-- READ-ONLY preflight before applying 001_synthetic_chunks.sql. Changes nothing.
--   psql -v ON_ERROR_STOP=1 -f infra/sql/preflight_001.sql
\set ON_ERROR_STOP on
BEGIN READ ONLY;

\echo '--- connection'
SELECT current_database() AS database, current_user AS role, current_setting('server_version') AS server_version;

\echo '--- the role must be able to create objects in the target schema'
SELECT has_schema_privilege(current_user, current_schema(), 'CREATE') AS can_create_in_current_schema,
       (SELECT rolsuper FROM pg_roles WHERE rolname = current_user) AS is_superuser;

\echo '--- pgvector (installed version, or available version if not installed yet)'
SELECT COALESCE((SELECT extversion FROM pg_extension WHERE extname = 'vector'), 'NOT INSTALLED') AS installed,
       (SELECT default_version FROM pg_available_extensions WHERE name = 'vector') AS available;

\echo '--- does synthetic_chunks already exist? (if yes, 001 will NOT alter it: compare with verify_001.sql)'
SELECT to_regclass('synthetic_chunks') AS existing_table;

\echo '--- existing rows (only if the table exists)'
SELECT CASE WHEN to_regclass('synthetic_chunks') IS NULL THEN NULL
            ELSE (xpath('/row/n/text()', query_to_xml('SELECT count(*) AS n FROM synthetic_chunks', false, true, '')))[1]::text::int
       END AS existing_rows;

ROLLBACK;
