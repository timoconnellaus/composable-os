import { jsonColumn } from "@composable-os/db";
import { type DocumentSchema, documentRefs, isDocumentType } from "@composable-os/sdk";
import { CompiledQuery, sql } from "kysely";
import { ValidationError } from "../errors.ts";
import { fieldStorage, objectTableOf } from "../extensions/schema.ts";
import { getObject } from "../fields/index.ts";
import { mediaObject } from "../fields/media.ts";
import type { FieldDefinition, ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import { jsonList } from "../records/common.ts";
import { replacedRefs } from "../records/document-rules.ts";
import { keepsPrivate, orgReader, visibleSource } from "../visibility/index.ts";
import type { AnyDb, PreparedValue } from "./record-shape.ts";

/**
 * The ids one call has already found live, by what was read (`user`, `checklist`, or the object
 * a relation or a document ref points at): `record.createMany`'s records point at the same few
 * (every session of an assignment at its program, assignment and person, ADR 0448), and nothing
 * the call writes commits before its end, so an id found live stays live for the rest of it. Each
 * record reads only the ids not found yet: on Postgres a read is a unit of its own (a connection,
 * a round trip), and one read per record and relation made a year's program take over 30 s.
 */
export type ReferenceCache = Map<string, Set<string>>;

/** Of `ids`, those live: the ones `references` already holds, and what `read` finds of the rest. */
async function liveIds(
  references: ReferenceCache | undefined,
  key: string,
  ids: readonly string[],
  read: (unknown: string[]) => Promise<readonly unknown[]>,
): Promise<Set<string>> {
  const known = references?.get(key);
  const wanted = [...new Set(ids)];
  const live = new Set(wanted.filter((id) => known?.has(id)));
  const unknown = wanted.filter((id) => !live.has(id));
  if (unknown.length) {
    for (const id of await read(unknown)) live.add(String(id));
    if (references) references.set(key, new Set([...(known ?? []), ...live]));
  }
  return live;
}

/** Relation and user fields must point at live records and real users. */
export async function assertReferences(
  ctx: HandlerContext,
  prepared: PreparedValue[],
  references?: ReferenceCache,
) {
  for (const p of prepared) {
    if (p.value == null) continue;
    if (isDocumentType(p.field.fieldType)) {
      await assertDocumentRefs(ctx, p.field, p.value, references);
      continue;
    }
    const ids = Array.isArray(p.value) ? (p.value as string[]) : [String(p.value)];
    if (!ids.length) continue;
    if (p.field.fieldType === "user") {
      const found = await liveIds(references, "user", ids, async (unknown) =>
        (
          await ctx.db
            .selectFrom("core_user")
            .select("id")
            .where("id", "in", jsonList(unknown))
            .where("kind", "=", "human")
            .execute()
        ).map((r) => r.id),
      );
      if (found.size !== new Set(ids).size) {
        throw new ValidationError(`${p.field.name}: no such user`, { field: p.field.name });
      }
      continue;
    }
    // A checklist field (ADR 0650) picks an active template.
    if (p.field.fieldType === "checklist") {
      const found = await liveIds(references, "checklist", ids, async (unknown) =>
        (
          await ctx.db
            .selectFrom("core_checklist")
            .select("id")
            .where("id", "in", jsonList(unknown))
            .where("active", "=", 1)
            .execute()
        ).map((r) => r.id),
      );
      if (found.size !== new Set(ids).size) {
        throw new ValidationError(`${p.field.name}: no such checklist in use`, {
          field: p.field.name,
        });
      }
      continue;
    }
    if (p.field.fieldType === "relation" && p.field.options?.to) {
      const target = getObject(p.field.options.to);
      if (!target) throw new ValidationError(`${p.field.name}: unknown target object`);
      const have = await liveIds(references, target.name, ids, (unknown) =>
        readIds(ctx, target, unknown),
      );
      const missing = [...new Set(ids)].filter((id) => !have.has(id));
      if (missing.length) {
        throw new ValidationError(
          `${p.field.name}: no live ${target.name} with id ${missing.join(", ")}`,
          {
            field: p.field.name,
            missing,
          },
        );
      }
    }
  }
}

/** Of `ids`, those of `target`'s records the caller's seam shows. */
async function readIds(
  ctx: HandlerContext,
  target: ObjectDefinition,
  ids: readonly string[],
): Promise<string[]> {
  // Staff who read a private record (ADR 2030) still cannot point another at it: a client's own
  // exercise in a program others are given would name it to them. The host writing for its
  // customer may.
  const reader =
    keepsPrivate(target) && ctx.principal.kind === "staff" && !ctx.principal.privateOf
      ? orgReader(ctx.db)
      : ctx;
  const found = await (ctx.db as AnyDb)
    .selectFrom(visibleSource(reader, target))
    .select("id")
    .where("id", "in", jsonList([...ids]))
    .execute();
  return found.map((r) => String((r as { id: string }).id));
}

/**
 * A document's refs must name live records of their objects, as a relation's do (ADR 0445): one
 * read per object named, through the caller's seam. The first missing one is named by its path.
 */
async function assertDocumentRefs(
  ctx: HandlerContext,
  field: FieldDefinition,
  value: unknown,
  references?: ReferenceCache,
  only?: (ref: ReturnType<typeof documentRefs>[number]) => boolean,
) {
  const schema = field.options?.document?.schema as DocumentSchema | undefined;
  if (!schema) return;
  const refs = documentRefs(schema, value).filter((r) => !only || only(r));
  const byObject = new Map<string, typeof refs>();
  for (const ref of refs) byObject.set(ref.to, [...(byObject.get(ref.to) ?? []), ref]);
  for (const [to, list] of byObject) {
    const target = getObject(to);
    if (!target) throw new ValidationError(`${field.name}: unknown object ${to}`);
    const ids = [...new Set(list.map((r) => r.id))];
    const have = await liveIds(references, target.name, ids, (unknown) =>
      readIds(ctx, target, unknown),
    );
    const missing = list.find((r) => !have.has(r.id));
    if (missing) {
      const where = [field.name, ...missing.path.map(String)].join(".");
      throw new ValidationError(`${where}: no live ${to} with id ${missing.id}`, {
        field: field.name,
        path: missing.path,
        missing: ids.filter((id) => !have.has(id)),
      });
    }
    if (to === "media") await assertMediaKinds(ctx, field, list);
  }
}

/**
 * A media ref that names a kind takes only that kind (stage 42, ADR 0475): a picture where a
 * picture goes, a file where a download goes, and a video only once Stream has it ready.
 */
async function assertMediaKinds(
  ctx: HandlerContext,
  field: FieldDefinition,
  refs: ReturnType<typeof documentRefs>,
) {
  const typed = refs.filter((r) => r.media);
  if (!typed.length) return;
  const rows = await ctx.db
    .selectFrom(visibleSource(ctx, mediaObject))
    .select(["id", "kind", "state"])
    .where("id", "in", jsonList([...new Set(typed.map((r) => r.id))]))
    .execute();
  const byId = new Map(rows.map((r) => [String(r.id), r]));
  for (const ref of typed) {
    const row = byId.get(ref.id);
    const where = [field.name, ...ref.path.map(String)].join(".");
    if (!row || row.kind !== ref.media) {
      throw new ValidationError(`${where}: ${ref.id} is not a ${ref.media}`, {
        field: field.name,
        path: ref.path,
        reason: "media_kind",
        expected: ref.media,
      });
    }
    if (ref.media === "video" && row.state !== "ready") {
      throw new ValidationError(`${where}: the video ${ref.id} is not ready yet`, {
        field: field.name,
        path: ref.path,
        reason: "video_not_ready",
        state: row.state,
      });
    }
  }
}

/**
 * A record back from the Trash may name, by a ref that refuses its record's delete (ADR 1340), a
 * record put in the Trash meanwhile (its phase, while the program was in the Trash): the ref is
 * written as the deleted record's replacement, as a restored version's is, and with none the
 * restore is refused naming the path, as a write would be (the builder's review, finding 3). Only
 * those refs are checked: one to a record that holds no delete (an exercise deleted meanwhile)
 * does not keep the record in the Trash, as on a restore a relation does not (the second review).
 * Its current published version is never rewritten, so one that names such a record in the Trash
 * refuses the restore until that record is back (`assertCurrentVersionRestorable`).
 * Returns the writes that put the replacements in.
 */
export async function restoredDocumentRefs(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
): Promise<CompiledQuery[]> {
  const fields = object.fields.filter((f) => f.options?.document?.schema);
  if (!fields.length) return [];
  const table = objectTableOf(object.name);
  if (!table) return [];
  await assertCurrentVersionRestorable(ctx, object, id, fields);
  const writes: CompiledQuery[] = [];
  for (const field of fields) {
    const storage = fieldStorage(object.name, field.name);
    if (!storage?.column || !storage.own) continue;
    const schema = field.options?.document?.schema as unknown as DocumentSchema;
    const row = await sql<{ doc: unknown }>`
      SELECT ${sql.ref(storage.column)} AS doc FROM ${sql.table(table)} WHERE id = ${id}
    `.execute(ctx.db);
    const value = jsonColumn<unknown>(row.rows[0]?.doc ?? null);
    if (value === null || !documentRefs(schema, value).some((r) => r.refuseDelete)) continue;
    const { values, replaced } = await replacedRefs(ctx, object, { [field.name]: value });
    const restored = values[field.name];
    await assertDocumentRefs(ctx, field, restored, undefined, (r) => Boolean(r.refuseDelete));
    if (replaced.length) {
      writes.push(
        CompiledQuery.raw(`UPDATE ${table} SET ${storage.column} = ? WHERE id = ?`, [
          JSON.stringify(restored),
          id,
        ]),
      );
    }
  }
  return writes;
}

/**
 * A live record's current published version holds what it names by a `refuseDelete` ref (ADR 1340,
 * amended 2026-12-22), and is never rewritten. A record back from the Trash would make its current
 * version live again: one that names a record in the Trash meanwhile (a phase deleted while the
 * program was in the Trash) refuses the restore, naming that record, until it is back first. A
 * record purged from the Trash cannot come back, so a version naming one is read as published.
 */
async function assertCurrentVersionRestorable(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  fields: readonly FieldDefinition[],
) {
  const published = fields.filter((f) => object.publishable?.content.includes(f.name));
  if (!published.length) return;
  const row = await sql<{ content: unknown }>`
    SELECT content FROM core_publish_version
    WHERE object_type = ${object.name} AND record_id = ${id} AND current
  `.execute(ctx.db);
  const content = jsonColumn<Record<string, unknown> | null>(row.rows[0]?.content ?? null);
  if (!content) return;
  const named = new Map<string, Set<string>>();
  for (const field of published) {
    const schema = field.options?.document?.schema as unknown as DocumentSchema;
    for (const ref of documentRefs(schema, content[field.name] ?? null)) {
      if (ref.refuseDelete) named.set(ref.to, new Set([...(named.get(ref.to) ?? []), ref.id]));
    }
  }
  const trashed: { object: string; id: string; title: string | null }[] = [];
  for (const [to, ids] of named) {
    const target = getObject(to);
    const table = target && objectTableOf(target.name);
    if (!target || !table) continue;
    const titleColumn = target.titleField
      ? fieldStorage(target.name, target.titleField)?.column
      : undefined;
    const rows = await sql<{ id: string; title: unknown }>`
      SELECT id, ${titleColumn ? sql.ref(titleColumn) : sql`NULL`} AS title FROM ${sql.table(table)}
      WHERE id IN (${sql.join([...ids])}) AND deleted_at IS NOT NULL
    `.execute(ctx.db);
    for (const r of rows.rows) {
      trashed.push({
        object: to,
        id: String(r.id),
        title: r.title == null ? null : String(r.title),
      });
    }
  }
  if (!trashed.length) return;
  const names = trashed.map((r) => r.title ?? r.id).join(", ");
  const one = trashed.length === 1;
  throw new ValidationError(
    `Its published version uses ${names}, which ${one ? "is" : "are"} in the Trash: restore ${one ? "it" : "them"} first`,
    { reason: "published_names_trashed", inTrash: trashed },
  );
}
