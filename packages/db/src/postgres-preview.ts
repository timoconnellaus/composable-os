// The builder's preview copy on Postgres as a client's environment holds it (stage 67 step 5;
// ADR 1091 on D1): a schema beside the client's, made by step 11's `copySchema` (the client's
// schema copied inside the database in one unit holding the client's lock) and dropped by
// `dropSchemaCopy`. The directory hands it to a fleet client's environment (`ClientPart.copy`),
// and `singleClientEnv` to a single-client deployment's; `previewCopyOf` finds it there. Apart
// from client-draft.ts, which cos-client-db bundles and which never reaches Postgres's driver.
import type { CopyFilled, PreviewCopy, SchemaPreviewCopy } from "./client-draft.ts";
import type { CrmDb } from "./handle.ts";
import { createPostgresCrmDb, type PostgresConnection } from "./postgres.ts";
import { copySchema, dropSchemaCopy } from "./postgres-draft.ts";

/** A preview copy on Postgres: the schema it copies, and the schema the copy is made in. */
export interface SchemaCopyPart {
  connection: PostgresConnection;
  /** The client's own schema (`c_<client id>` on a fleet, a single-client deployment's own). */
  source: string;
  /** The copy's schema (`draftSchemaName`, `singleClientDraftSchema`). */
  draft: string;
}

/**
 * A client's preview copy on Postgres: filled by copying the client's schema (an old copy is
 * replaced in the same unit), thrown away by dropping it, never put back to a bookmark (there is
 * none per schema: the caller fills a new copy). `scope` makes the draft scope over the copy's
 * handle, the first time it is asked for.
 */
export function previewCopyOverSchema(
  part: SchemaCopyPart,
  scope: (database: CrmDb) => object,
): PreviewCopy {
  const { connection, source, draft } = part;
  let made: object | null = null;
  return Object.freeze({
    async fill(): Promise<CopyFilled> {
      const copied = await copySchema(connection, source, draft);
      return {
        filledAt: copied.filledAt,
        heldMs: copied.heldMs,
        tookMs: copied.tookMs,
        parts: 1,
        attempts: copied.attempts,
        method: "schema",
        bookmark: null,
      };
    },
    discard: () => dropSchemaCopy(connection, draft),
    restore: async () => false,
    environment<E extends object>(): E {
      made ??= scope(createPostgresCrmDb({ connection, schema: draft }));
      return made as E;
    },
  });
}

/** `previewCopyOverSchema` for `part`, waiting for how to make the draft scope. */
export function schemaPreviewCopy(part: SchemaCopyPart): SchemaPreviewCopy {
  return (scope) => previewCopyOverSchema(part, scope);
}
