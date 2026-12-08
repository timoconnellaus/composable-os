// Tags on any record (core_tags + polymorphic core_record_tags). Shared by person, organisation
// and later task/extension operations.
import { type CoreDatabase, dialectSql } from "@composable-os/db";
import { type Kysely, sql } from "kysely";
import { z } from "zod";
import { newId } from "../ids.ts";
import type { HandlerContext } from "../operation.ts";
import { jsonList } from "./common.ts";

export const tagNameSchema = z.string().trim().min(1).max(50);
export const tagsInputSchema = z
  .array(tagNameSchema)
  .max(50)
  .describe("Tag names. Unknown tags are created. Replaces the record's tags.");

/** Tags per record id, sorted by name. */
export async function loadTags(
  db: Kysely<CoreDatabase>,
  object: string,
  recordIds: readonly string[],
): Promise<Map<string, string[]>> {
  const result = new Map<string, string[]>(recordIds.map((id) => [id, []]));
  if (!recordIds.length) return result;
  const rows = await db
    .selectFrom("core_record_tags as rt")
    .innerJoin("core_tags as t", "t.id", "rt.tag_id")
    .select(["rt.record_id", "t.name"])
    .where("rt.object_type", "=", object)
    .where("rt.record_id", "in", jsonList(recordIds))
    // Postgres has no NOCASE (core_tags.name is unique on lower(name) there); SQLite's NOCASE
    // folded ASCII only, as lower() does. On D1 the NOCASE order walks the name's index.
    .orderBy(
      dialectSql(db, {
        postgres: () => sql`lower(t.name), t.name`,
        sqlite: () => sql`t.name COLLATE NOCASE`,
      }),
    )
    .execute();
  for (const row of rows) result.get(row.record_id)?.push(row.name);
  return result;
}

/** De-duplicates names case-insensitively, keeping the first spelling. */
export function uniqueTagNames(names: readonly string[]): string[] {
  const seen = new Map<string, string>();
  for (const name of names) {
    const trimmed = name.trim();
    if (trimmed && !seen.has(trimmed.toLowerCase())) seen.set(trimmed.toLowerCase(), trimmed);
  }
  return [...seen.values()];
}

/**
 * Queues writes that set a record's tags to exactly `names`, creating unknown tags. Returns the
 * canonical names (existing tags keep their stored spelling), sorted, for the after-snapshot.
 */
export async function queueSetTags(
  ctx: HandlerContext,
  object: string,
  recordId: string,
  names: readonly string[],
): Promise<string[]> {
  const unique = uniqueTagNames(names);
  ctx.write(
    ctx.db
      .deleteFrom("core_record_tags")
      .where("object_type", "=", object)
      .where("record_id", "=", recordId),
  );
  const canonical = await queueCreateTags(ctx, unique);
  if (unique.length) {
    // Link by name through a subselect, so a tag created concurrently is still found.
    ctx.write(
      ctx.db
        .insertInto("core_record_tags")
        .columns(["tag_id", "object_type", "record_id", "created_at"])
        .expression(
          ctx.db
            .selectFrom("core_tags")
            .select([
              "id",
              sql<string>`${object}`.as("object_type"),
              sql<string>`${recordId}`.as("record_id"),
              sql<string>`${ctx.now}`.as("created_at"),
            ])
            // Without case: SQLite's NOCASE column did it on D1; Postgres has a lower(name) key.
            .where(sql<string>`lower(name)`, "in", lowered(unique)),
        ),
    );
  }
  return unique.map((name) => canonical.get(name.toLowerCase()) ?? name).sort(compareTagNames);
}

/**
 * Queues creating the tags among `names` (already de-duplicated) that do not exist yet. Returns
 * the stored spelling of those that do, by lower-cased name.
 */
export async function queueCreateTags(
  ctx: HandlerContext,
  names: readonly string[],
): Promise<Map<string, string>> {
  if (!names.length) return new Map();
  const existing = await ctx.db
    .selectFrom("core_tags")
    .select("name")
    .where(sql<string>`lower(name)`, "in", lowered(names))
    .execute();
  const canonical = new Map(existing.map((tag) => [tag.name.toLowerCase(), tag.name]));
  const missing = names.filter((name) => !canonical.has(name.toLowerCase()));
  if (missing.length) {
    ctx.write(
      ctx.db
        .insertInto("core_tags")
        .values(
          missing.map((name) => ({
            id: newId("tag"),
            name,
            created_at: ctx.now,
            created_by: ctx.user.id,
          })),
        )
        // No target: the name's unique key is NOCASE on D1 and lower(name) on Postgres.
        .onConflict((oc) => oc.doNothing()),
    );
  }
  return canonical;
}

/** Names as the case-blind key compares them (SQLite's NOCASE folds ASCII, as lower() does). */
function lowered(names: readonly string[]): string[] {
  return names.map((name) => name.toLowerCase());
}

/** The order loadTags returns (SQLite NOCASE: ASCII case-folded, then code units). */
export function compareTagNames(a: string, b: string): number {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  return x < y ? -1 : x > y ? 1 : 0;
}
