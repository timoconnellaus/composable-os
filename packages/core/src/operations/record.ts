// record.* operations: generic records of extension objects, and extension fields on any object
// (ADR 0023). They read the rec_* views and write x_* tables, validated against the field registry
// and the field-type registry, so lists, filters, search, saved views, history (audit diffs) and
// timeline tracking work for extension schema exactly as for core objects.
//
// Core objects keep their own operations (person.update, …); `record.update` on a core object
// writes only extension fields (into side tables), and `record.get` returns them.
//
// This file holds the operations and hands the record code to the behaviours that write with it.
// The code itself is beside it, by subject, and what this file exported before the split it still
// exports:
//
//   record-shape.ts        the schemas, an object by name, a row read as a record
//   record-values.ts       values checked on their way in, and the rules between fields
//   record-references.ts   what a record's values point at
//   record-defaults.ts     the values a new record starts with
//   record-create.ts       creating a record
//   record-update.ts       changing one: locks, moves, followers, timeline
//   record-trash.ts        the Trash, and coming back from it
//   record-object-info.ts  what schema.objects says about an object

import { CompiledQuery, sql } from "kysely";
import { z } from "zod";
import { holderTrash, setAllowanceRecordUpdate } from "../allowance/records.ts";
import { assertChecklistHolderMove, checklistRecordRestored } from "../checklists/writes.ts";
import { NotFoundError, ValidationError } from "../errors.ts";
import { fieldStorage, objectTableOf } from "../extensions/schema.ts";
import { getObject, listObjects } from "../fields/index.ts";
import { listInputSchema, pageSchema, runListQuery } from "../list.ts";
import { oneLocation } from "../locations/index.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { looksAfterWhere } from "../pack-role-looks-after.ts";
import { mineWhere } from "../pack-role-mine.ts";
import { writesWhere } from "../pack-role-writes.ts";
import { viewColumnOf } from "../records/columns.ts";
import { restorableUntil, TRASH_RETENTION_DAYS } from "../records/common.ts";
import { recordUsers } from "../records/document-rules.ts";
import { assertMayChangeGatedStages } from "../records/host-facts.ts";
import { assertRestorable } from "../records/slug.ts";
import { assertUnique } from "../records/unique.ts";
import { seriesCreated, setRecurringWriter } from "../recurring/index.ts";
import { assertRosterRestore, staffedRestored, warningsOf } from "../staffing/index.ts";
import { assertStockLineRestorable } from "../stock/moves.ts";
import { visibleTable } from "../visibility/index.ts";
import { setRecordWriter } from "../visibility/writes.ts";
import { createRecord } from "./record-create.ts";
import { objectInfo, objectInfoSchema } from "./record-object-info.ts";
import { recordAdultMayKeep } from "./record-private.ts";
import { restoredDocumentRefs } from "./record-references.ts";
import {
  fromRow,
  loadRecord,
  objectName,
  type RecordOutput,
  recordId,
  recordSchema,
  recordWriteSchema,
  requireExtensionObject,
  requireObject,
  valuesSchema,
  withWarnings,
} from "./record-shape.ts";
import {
  assertFollowerRestorable,
  assertHolderTrashRule,
  trashRecord,
  trashRecordAsHost,
} from "./record-trash.ts";
import { explainUnchangedSince, updateRecord } from "./record-update.ts";

export { createRecord } from "./record-create.ts";
export {
  type FieldInfo,
  type ObjectInfo,
  objectInfo,
  objectInfoSchema,
} from "./record-object-info.ts";
export type { ReferenceCache } from "./record-references.ts";
export {
  fromRow,
  loadRecord,
  type RecordOutput,
  recordSchema,
  recordWriteSchema,
  requireExtensionObject,
  staffWarningSchema,
} from "./record-shape.ts";
export { lockedChange, updateRecord } from "./record-update.ts";
export { assertChoiceRequirements, checkRecordValues } from "./record-values.ts";

export const recordCreate = defineOperation({
  name: "record.create",
  description:
    "Create a record of an extension object (`<extension>.<object>`, see schema.objects) with " +
    "field values by name. Formula fields are computed and cannot be set; relation fields take " +
    "record ids (an array when the field holds many). Returns the stored record. Core objects " +
    "(person, organisation, …) use their own create operations.",
  input: z.object({ object: objectName, values: valuesSchema.default({}) }),
  output: recordWriteSchema,
  permission: "records:write",
  risk: "write",
  async handler(input, ctx) {
    const object = requireExtensionObject(input.object);
    const id = await createRecord(ctx, object, input.values);
    const warnings = warningsOf(ctx, object.name, id);
    return ctx.afterCommit(() => withWarnings(ctx, object, id, warnings));
  },
});

export const recordGet = defineOperation({
  name: "record.get",
  description:
    "Get one record by object and id. For extension objects returns every field; for core " +
    "objects returns only the values of extension fields (use person.get etc. for core fields). " +
    "Read-only.",
  input: z.object({ object: objectName, id: recordId }),
  output: recordSchema,
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const object = requireObject(input.object);
    const record = await loadRecord(ctx, object, input.id);
    if (!record) throw new NotFoundError(input.object, input.id);
    return record;
  },
});

// The seam's write helper (visibility/writes.ts) changes extension records with this code.
setRecordWriter({ create: createRecord, update: updateRecord, delete: trashRecord });

setAllowanceRecordUpdate(updateRecord);

// The recurring behaviour makes, moves and removes a series' records with this code.
setRecurringWriter({
  load: async (ctx, object, id) => (await loadRecord(ctx, object, id))?.values ?? null,
  create: (ctx, object, values, options) => createRecord(ctx, object, values, options),
  update: (ctx, object, id, values, options) => updateRecord(ctx, object, id, values, options),
  remove: trashRecordAsHost,
});

export const recordUpdate = defineOperation({
  name: "record.update",
  description:
    "Update field values of a record. On extension objects any writable field; on core objects " +
    "only extension fields (named `<extension>.<field>`). Pass null to clear a value. Changes " +
    "are recorded in the record's history; fields tracked on the timeline post a system " +
    "activity. Returns the stored record.",
  input: z.object({
    object: objectName,
    id: recordId,
    values: valuesSchema,
    from: z
      .string()
      .min(1)
      .max(64)
      .optional()
      .describe(
        "Only move the record if it is still in this state (or stage id), and move it out of " +
          "it: for a write two people may make at once, such as checking a ticket in. Refused " +
          "as a conflict (reason not_in_position or moved_meanwhile) when the record has left it.",
      ),
    while: z
      .string()
      .min(1)
      .max(64)
      .optional()
      .describe(
        "Only write if the record is still in this state, and leave it there: for a correction " +
          "that holds only in one state (why an item is out of service). Refused as a conflict " +
          "(reason not_in_position) when it is elsewhere, and when it moves before the write commits.",
      ),
    unchangedSince: z
      .string()
      .min(1)
      .max(64)
      .optional()
      .describe(
        "Only write if nobody has changed the record since you read it: its updatedAt, exactly as " +
          "it was returned. For a write that replaces a whole document made from that copy. An " +
          "extension's records only. Refused as a conflict (reason changed_meanwhile): read the " +
          "record again, bring your change to it and write that.",
      ),
  }),
  output: recordWriteSchema,
  permission: "records:write",
  risk: "write",
  explainFailure: explainUnchangedSince,
  async handler(input, ctx) {
    const object = requireObject(input.object);
    await updateRecord(ctx, object, input.id, input.values, {
      from: input.from,
      while: input.while,
      unchangedSince: input.unchangedSince,
    });
    const warnings = warningsOf(ctx, object.name, input.id);
    return ctx.afterCommit(() => withWarnings(ctx, object, input.id, warnings));
  },
});

/**
 * Platform code's way to write a record as the host (ADR 0425): the only way to make a move a
 * `states` declaration marks `host` (a payment confirmed, an order expired), and to set the
 * read-only fields that go with it. It queues the writes on the calling operation's batch.
 *
 * It is a function, not an operation: nothing a person, an MCP client, an extension or an import
 * can send reaches it, because they can only call operations, and no operation passes its input
 * here. Call it from a handler that has itself established the fact (a verified webhook).
 */
export async function updateRecordAsHost(
  ctx: HandlerContext,
  objectName: string,
  id: string,
  values: Record<string, unknown>,
): Promise<void> {
  const object = requireObject(objectName);
  await updateRecord(ctx, object, id, values, { by: "host" });
}

export const recordDelete = defineOperation({
  name: "record.delete",
  description:
    `Move a record of an extension object to Trash (soft delete). It can be restored with ` +
    `record.restore for ${TRASH_RETENTION_DAYS} days. Returns the id and the restore deadline.`,
  input: z.object({ object: objectName, id: recordId }),
  output: z.object({ id: z.string(), restorableUntil: z.string() }),
  permission: "records:write",
  risk: "destructive",
  async handler(input, ctx) {
    const object = requireExtensionObject(input.object);
    await trashRecord(ctx, object, input.id);
    return { id: input.id, restorableUntil: restorableUntil(ctx.now) };
  },
});

export const recordUsedBy = defineOperation({
  name: "record.usedBy",
  description:
    "The live records that hold one record out of the Trash (ADR 1340): those naming it by a " +
    "document ref that refuses its delete, each with where it does: its working copy " +
    "(working), its current published version (current) or a published version a live record " +
    "still runs (running, a class's or a person's program). Titles are given for the records " +
    "the caller may read. What record.delete would refuse, asked before any write. Read-only.",
  input: z.object({ object: objectName, id: recordId }),
  output: z.object({
    usedBy: z.array(
      z.object({
        object: z.string(),
        id: z.string(),
        title: z.string().nullable(),
        where: z.array(z.enum(["working", "current", "running"])),
      }),
    ),
  }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const object = requireExtensionObject(input.object);
    if (!(await loadRecord(ctx, object, input.id))) throw new NotFoundError(input.object, input.id);
    return { usedBy: await recordUsers(ctx, object, input.id) };
  },
});

export const recordRestore = defineOperation({
  name: "record.restore",
  description:
    "Restore a record of an extension object from Trash (within 30 days of its deletion). " +
    "Returns the restored record.",
  input: z.object({ object: objectName, id: recordId }),
  output: recordSchema,
  permission: "records:write",
  risk: "write",
  async handler(input, ctx) {
    const object = requireExtensionObject(input.object);
    const table = objectTableOf(object.name) as string;
    const row = await sql<{ deleted_at: string | null }>`
      SELECT deleted_at FROM ${visibleTable(ctx, object)} WHERE id = ${input.id}
    `.execute(ctx.db);
    const deletedAt = row.rows[0]?.deleted_at;
    if (deletedAt === undefined) throw new NotFoundError(input.object, input.id);
    if (deletedAt === null) throw new ValidationError(`${input.id} is not in Trash`);
    assertMayChangeGatedStages(ctx, object, undefined);
    // Its slug may have been taken while it was in the Trash (stage 28, ADR 0444).
    await assertRestorable(ctx, object, input.id);
    // Its declared unique values may have been taken while it was in the Trash (ADR 0864): said
    // so plainly here, and held at commit by the rule's index.
    if (object.unique?.length) {
      const named = new Set([
        ...object.unique.flatMap((r) => [...r.fields, ...(r.whenEmpty ? [r.whenEmpty] : [])]),
        ...(object.states ? [object.states.field] : []),
      ]);
      const stored = await sql<Record<string, unknown>>`
        SELECT * FROM ${visibleTable(ctx, object)} WHERE id = ${input.id}
      `.execute(ctx.db);
      const row = stored.rows[0] ?? {};
      const values = Object.fromEntries(
        [...named].map((name) => {
          const column = fieldStorage(object.name, name)?.column;
          return [name, column ? (row[column] ?? null) : null];
        }),
      );
      await assertUnique(ctx, object, input.id, values, { restoring: true });
    }
    // Back with someone on it (a shift's person, a series' regular person): a rosterer's (ADR 0626).
    await assertRosterRestore(ctx, object, input.id);
    // A shift's time may have been given to its person meanwhile (ADR 0621): refused naming it.
    await staffedRestored(ctx, object, input.id);
    // Back from the Trash: its checklist run is no longer ended (ADR 0650); a duty carrying a
    // checklist comes back by someone who rosters.
    checklistRecordRestored(ctx, object, input.id);
    await assertChecklistHolderMove(ctx, object, input.id, "restore", undefined);
    // Never a line back under a record that moved stock meanwhile (ADR 0681).
    await assertStockLineRestorable(ctx, object, input.id);
    // A granted holder comes back only in a final state (ADR 0513).
    const stateColumn = object.states
      ? fieldStorage(object.name, object.states.field)?.column
      : undefined;
    if (stateColumn) {
      const stored = await sql<Record<string, unknown>>`
        SELECT * FROM ${visibleTable(ctx, object)} WHERE id = ${input.id}
      `.execute(ctx.db);
      await assertHolderTrashRule(ctx, object, input.id, stored.rows[0]?.[stateColumn], true);
      // Never back live onto a parent that moved it meanwhile (ADR 0841).
      await assertFollowerRestorable(ctx, object, stored.rows[0]);
    }
    // Its documents may name a record put in the Trash meanwhile (ADR 1340): its replacement.
    const replaced = await restoredDocumentRefs(ctx, object, input.id);
    ctx.write(
      CompiledQuery.raw(
        `UPDATE ${table} SET deleted_at = NULL, deleted_by = NULL, updated_at = ? WHERE id = ?`,
        [ctx.now, input.id],
      ),
      ...replaced,
      ...(await holderTrash(ctx, object, input.id)),
    );
    ctx.recordChange({ object: object.name, id: input.id, action: "restore", diff: {} });
    // A series back from Trash is due now, so its records are made again (ADR 0500).
    seriesCreated(ctx, object, input.id);
    return ctx.afterCommit(async () => {
      const record = (await loadRecord(ctx, object, input.id)) as RecordOutput;
      await ctx.db
        .insertInto("core_search_docs")
        .values({
          object_type: object.name,
          record_id: input.id,
          title: record.title ?? "",
          body: "",
        })
        .onConflict((oc) => oc.columns(["object_type", "record_id"]).doNothing())
        .execute();
      return record;
    });
  },
});

export const recordList = defineOperation({
  name: "record.list",
  description:
    "List records of an extension object (or a core object's extension fields) with the same " +
    "filter JSON, sort and cursor as other list operations. Every field in schema.objects is " +
    "filterable, including formula fields; multi-valued fields match any value. Read-only.",
  input: listInputSchema.extend({ object: objectName }),
  output: pageSchema(recordSchema),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const object = requireObject(input.object);
    // A pack role limited to the People its holder looks after (ADR 0889), or to the records
    // that name its holder (ADR 0755): in the list's own query.
    const limits = [
      looksAfterWhere(ctx.roleLooksAfter, object.name, object.source),
      mineWhere(ctx.roleMine, object.name, object.source, Date.parse(ctx.now), ctx.db),
      // Or one that reads an object only as far as it changes it (ADR 1001).
      writesWhere(ctx.roleWrites, object.name, object.source),
    ].filter((w) => w !== undefined);
    const page = await runListQuery<{ id: string }>(
      ctx,
      object,
      input,
      limits.length ? sql.join(limits, sql` AND `) : undefined,
    );
    const items = page.rows.map((row) => {
      const record = fromRow(object, row as Record<string, unknown>);
      if (input.fields) {
        record.values = Object.fromEntries(
          Object.entries(record.values).filter(([key]) => input.fields?.includes(key)),
        );
        // Core fields named in `fields` come back too (board, calendar and gallery views of
        // core objects read them here), as their view columns' values.
        for (const name of input.fields) {
          const field = object.fields.find((f) => f.name === name);
          if (field && !field.extension && field.column && !(name in record.values)) {
            record.values[name] = (row as Record<string, unknown>)[field.column] ?? null;
          }
        }
      }
      return record;
    });
    return { items, nextCursor: page.nextCursor };
  },
});

/** An object as a business with one location sees it: nothing about where a record is. */
function withoutLocations(info: ReturnType<typeof objectInfo>): ReturnType<typeof objectInfo> {
  const works = getObject(info.name)?.worksAt?.field;
  const hidden = (f: { name: string; options: Record<string, unknown> | null }) =>
    f.options?.to === "location" || f.name === works;
  if (!info.fields.some(hidden)) return info;
  const gone = new Set(info.fields.filter(hidden).map((f) => f.name));
  return {
    ...info,
    fields: info.fields.map((f) => (gone.has(f.name) ? { ...f, internal: true } : f)),
    ...(info.byHand
      ? { byHand: { ...info.byHand, fields: info.byHand.fields.filter((f) => !gone.has(f)) } }
      : {}),
  };
}

export const schemaObjects = defineOperation({
  name: "schema.objects",
  description:
    "List every object in the field registry (core objects and extension objects) with their " +
    "fields: name, label, type, filterability, sortability, whether computed, and type options " +
    "(select choices, relation target, formula expression), and the archetype an object took " +
    "(staged, held, scheduled) with which of its fields plays each of the archetype's parts and " +
    "which of the archetype's states each of its own states plays (a scheduled object's " +
    "scheduled, done or cancelled; several of its states may play one), and the roles parties " +
    "can have on its records (party.add). Use it before record.* and list filters. Read-only.",
  input: z.object({ object: objectName.optional() }),
  output: z.object({ objects: z.array(objectInfoSchema) }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const objects = input.object ? [requireObject(input.object)] : listObjects();
    const infos = objects.map(objectInfo);
    // With one location nobody chooses or reads one (stage 168): the host fills it.
    return { objects: (await oneLocation(ctx.db)) ? infos.map(withoutLocations) : infos };
  },
});

export { viewColumnOf };

export const recordOperations = [
  recordCreate,
  recordGet,
  recordUpdate,
  recordDelete,
  recordUsedBy,
  recordAdultMayKeep,
  recordRestore,
  recordList,
  schemaObjects,
] as const;
