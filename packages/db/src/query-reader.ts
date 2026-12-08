// The query reader's SQL that needs no Postgres driver (stage 67 step 8): what the reconciler, which
// a D1 Worker loads too, runs after it remakes the rec_* views, and the statements that make a
// schema's reader, which scripts/dev-postgres.mjs (Node, no driver loaded through it) runs for a
// dev or e2e schema too (step 12). The rest is ./query-sql.ts.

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

/** A schema's name as the handle takes one (postgres.ts's `assertSchemaName`, which loads the driver). */
function readerSchema(schema: string): string {
  if (!/^[a-z_][a-z0-9_]{0,62}$/.test(schema) || schema.startsWith("pg_")) {
    throw new Error(`not a schema name: ${JSON.stringify(schema)}`);
  }
  return schema;
}

/** The reader's name for a schema: `cos_q_` and a hash of the database's and the schema's names. */
const readerName = (schema: string) =>
  `'cos_q_' || left(md5(current_database() || '/' || '${schema}'), 24)`;

/**
 * The statements that give a client's schema its query reader, run in the batch that makes the
 * schema (createClientSchema), after its views: a role that cannot log in, may use the schema and
 * SELECT its rec_* views and nothing else; and `cos_query(text)`, a SECURITY DEFINER function it
 * owns, which runs one query as it and which only the connecting role may call. The connecting role
 * needs CREATEROLE (Neon's owner role has it); it becomes a member of the reader with SET (to hand
 * it the function) and without INHERIT. A role of the name left behind by a schema dropped some
 * other way is taken over only if it is plainly a reader: no login, no attribute, a member of
 * nothing.
 */
export function queryReaderStatements(schema: string): string[] {
  const s = readerSchema(schema);
  return [
    `DO $do$
DECLARE
  reader text := ${readerName(s)};
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = reader) THEN
    IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = reader AND (rolcanlogin
        OR rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls))
      OR EXISTS (SELECT 1 FROM pg_catalog.pg_auth_members m
        JOIN pg_catalog.pg_roles r ON r.oid = m.member WHERE r.rolname = reader) THEN
      RAISE EXCEPTION 'cos_query_reader_taken %', reader;
    END IF;
  ELSE
    EXECUTE format('CREATE ROLE %I NOLOGIN', reader);
  END IF;
  EXECUTE format('GRANT %I TO CURRENT_USER WITH INHERIT FALSE, SET TRUE', reader);
  EXECUTE format('GRANT USAGE ON SCHEMA %I TO %I', '${s}', reader);
  -- Made here and handed to the reader, which may own it only with CREATE on the schema, for now.
  EXECUTE format('GRANT CREATE ON SCHEMA %I TO %I', '${s}', reader);
  EXECUTE format($f$CREATE FUNCTION %I.${QUERY_FUNCTION}(q text) RETURNS SETOF record
    LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = %I, extensions
    AS $body$
    BEGIN
      RETURN QUERY EXECUTE q;
      PERFORM pg_catalog.pg_advisory_unlock_all();
    EXCEPTION WHEN query_canceled OR others THEN
      PERFORM pg_catalog.pg_advisory_unlock_all();
      RAISE;
    END
    $body$$f$, '${s}', '${s}');
  EXECUTE format('REVOKE ALL ON FUNCTION %I.${QUERY_FUNCTION}(text) FROM PUBLIC', '${s}');
  EXECUTE format('ALTER FUNCTION %I.${QUERY_FUNCTION}(text) OWNER TO %I', '${s}', reader);
  EXECUTE format('REVOKE CREATE ON SCHEMA %I FROM %I', '${s}', reader);
  -- Only the connecting role may call it, granted by its owner.
  PERFORM pg_catalog.set_config('role', reader, true);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %I.${QUERY_FUNCTION}(text) TO %I', '${s}', session_user);
  PERFORM pg_catalog.set_config('role', 'none', true);
END
$do$`,
    queryReaderGrants(s),
  ];
}

/**
 * Grants a schema's reader SELECT on every rec_* view the schema has now. A view made again loses
 * its grants: the reconciler runs this after it remakes the rec_* views (stage 67 step 7).
 */
export function queryReaderGrants(schema: string): string {
  const s = readerSchema(schema);
  return `DO $do$
DECLARE
  reader text := ${readerOf(`'${s}'`)};
  v text;
BEGIN
  FOR v IN SELECT c.relname FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = '${s}' AND c.relkind IN ('v', 'm') AND c.relname LIKE 'rec\\_%'
  LOOP
    EXECUTE format('GRANT SELECT ON %I.%I TO %I', '${s}', v, reader);
  END LOOP;
END
$do$`;
}
