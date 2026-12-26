// A record's files (ADR 0834, amended 2026-12-16): a record file attached to an extension's record
// through a field of type `file`, as a note's are attached through `activity.log`'s `files`. The
// field holds the file's id; the row in core_record_file names the record (`object_type`,
// `record_id`) and the field (migration 1910). Here: what a write that sets a file field attaches
// and deletes, and what the paths that hard-delete records delete with them.
//
// A file's readers are exactly its record's, at every moment: `file.serve` reads the record through
// the pipeline as the caller (`record.get`) on every request. It stays with its record: a new value
// replaces the old file, which is deleted in the same batch; the erase, a dropped object and a
// dropped field delete it with the record; the Trash keeps it, unserved, as it keeps the record.
//
// A file field declared `members` holds a member's file instead (stage 150, ADR 2100): its rows are
// core_member_file's and its rules are photos/store.ts's; the same writes attach and delete it.
import type { CoreDatabase } from "@composable-os/db";
import { type CompiledQuery, type Kysely, sql } from "kysely";
import { ForbiddenError, ValidationError } from "../errors.ts";
import type { FieldDefinition, ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import { attachMemberFile } from "../photos/store.ts";
import { jsonList } from "./common.ts";
import { STAGED_FILE_HOURS } from "./files.ts";

/** The file fields of an object: an extension's own object's fields of type `file`. */
export function fileFieldsOf(object: ObjectDefinition): FieldDefinition[] {
  return object.fields.filter((f) => f.fieldType === "file");
}

/**
 * The account whose waiting upload a write may attach (ADR 0834: a person attaches what they
 * uploaded; no AI actor attaches what a person uploaded): a person's own call, or a tool of the
 * object's own extension that a person called (`ctx.extension.tool.calledBy`, the pipeline's
 * verified caller, never the input) and that does not stand as an AI's. Anyone else is refused.
 */
function uploaderOf(ctx: HandlerContext, object: ObjectDefinition, field: string): string {
  if (ctx.actor === "human" && ctx.principal.kind === "staff") return ctx.user.id;
  const called = ctx.extension?.tool?.calledBy;
  if (
    ctx.actor === "extension" &&
    ctx.extension?.id === object.extension &&
    called?.actor === "human" &&
    // A run that stands as an AI's (ADR 0590) is never a person's act, whoever called the tool.
    ctx.markStanding !== "ai"
  ) {
    return called.account;
  }
  throw new ForbiddenError(
    `${object.name}.${field}: only a person, or a tool a person called, attaches a file`,
    { field, rule: "file_person" },
  );
}

/**
 * The statements a write that sets file fields adds to its batch, after the record's own row:
 * for each file field whose value changes, the old file deleted (its R2 object queued by trigger)
 * and the new one attached. The new one must be the caller's own upload, waiting for its record
 * (uploaded within the day, on no note or record); anything else is refused as not found,
 * whatever the reason. The batch fails whole if it was attached or purged meanwhile.
 */
export async function recordFileWrites(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  written: Readonly<Record<string, unknown>>,
  before: Readonly<Record<string, unknown>> | null,
): Promise<CompiledQuery[]> {
  const statements: CompiledQuery[] = [];
  for (const field of fileFieldsOf(object)) {
    if (!Object.hasOwn(written, field.name)) continue;
    const next = written[field.name] ?? null;
    const was = before?.[field.name] ?? null;
    if (next === was) continue;
    const members = field.options?.members !== undefined;
    if (typeof was === "string") {
      statements.push(
        ctx.db
          .deleteFrom(members ? "core_member_file" : "core_record_file")
          .where("id", "=", was)
          .where("object_type", "=", object.name)
          .where("record_id", "=", id)
          .compile(),
      );
    }
    if (typeof next !== "string") continue;
    if (members) {
      // A customer's own write, or one a pack's tool makes for them: the account it is made for.
      const caller = ctx.onBehalfOf;
      const sender =
        caller?.kind === "customer"
          ? { customer: caller.customerId, person: caller.personId }
          : { user: uploaderOf(ctx, object, field.name) };
      statements.push(
        ...(await attachMemberFile(ctx, object, id, field, next, sender, {
          ...before,
          ...written,
        })),
      );
      continue;
    }
    const uploader = uploaderOf(ctx, object, field.name);
    const since = new Date(Date.parse(ctx.now) - STAGED_FILE_HOURS * 3_600_000).toISOString();
    const waiting = sql<boolean>`id = ${next} AND attached_at IS NULL AND uploaded_by = ${uploader} AND created_at >= ${since}`;
    const found = await ctx.db
      .selectFrom("core_record_file")
      .select("id")
      .where(waiting)
      .executeTakeFirst();
    if (!found) {
      throw new ValidationError(
        `${object.name}.${field.name}: no file of yours is waiting to be attached: upload it again`,
        { field: field.name, rule: "file_not_found" },
      );
    }
    statements.push(
      sql`INSERT INTO core_record_file_guard (rule, ok) SELECT 'attach', (SELECT count(*) = 1 FROM core_record_file WHERE ${waiting})`.compile(
        ctx.db,
      ),
      ctx.db
        .updateTable("core_record_file")
        .set({
          object_type: object.name,
          record_id: id,
          field: field.name,
          attached_at: ctx.now,
        })
        .where(waiting)
        .compile(),
    );
  }
  return statements;
}

/**
 * Deletes the files of these records of `object` (their R2 objects queued by trigger): for a path
 * that hard-deletes records, or erases them (ADR 0834, amended 2026-12-16).
 */
export function deleteFilesOfRecords(
  db: Kysely<CoreDatabase>,
  object: string,
  recordIds: readonly string[],
) {
  return (["core_record_file", "core_member_file"] as const).map((table) =>
    db
      .deleteFrom(table)
      .where("object_type", "=", object)
      .where("record_id", "in", jsonList(recordIds)),
  );
}
