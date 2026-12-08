// The query reader's SQL that needs no Postgres driver (stage 67 step 8): what the reconciler, which
// a D1 Worker loads too, runs after it remakes the rec_* views. The rest is ./query-sql.ts.

/** The function in every client's schema that runs query SQL as its reader. */
export const QUERY_FUNCTION = "cos_query";

/** The role that owns a schema's query function, its reader (else a name no role has). */
export const readerOf = (schema: string) => `coalesce((SELECT r.rolname FROM pg_catalog.pg_proc p
  JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
  JOIN pg_catalog.pg_roles r ON r.oid = p.proowner
  WHERE n.nspname = ${schema} AND p.proname = '${QUERY_FUNCTION}' AND p.prosecdef), 'cos_q_none')`;

/**
 * `queryReaderGrants` for the schema a unit's path names (`current_schema()`), for a statement
 * that does not know its schema's name: the reconciler's plan, which remakes the rec_* views and
 * so loses their grants (stage 67 step 7). A schema with no reader (a test's, PGlite's in
 * `cos ext check`) is left as it is.
 */
export function queryReaderGrantsHere(): string {
  return `DO $do$
DECLARE
  reader text := ${readerOf("current_schema()")};
  v text;
BEGIN
  IF reader = 'cos_q_none' THEN
    RETURN;
  END IF;
  FOR v IN SELECT c.relname FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = current_schema() AND c.relkind IN ('v', 'm') AND c.relname LIKE 'rec\\_%'
  LOOP
    EXECUTE format('GRANT SELECT ON %I.%I TO %I', current_schema(), v, reader);
  END LOOP;
END
$do$`;
}
