// Rules on a document's content, and refs that refuse a delete (ADR 1340). Declared by a pack,
// checked here by the host for every actor; no pack code runs.
//
//   assertDocumentRules   a document field's `rules`, on create and update (on: write) and at
//                         publish (every rule), each only where its `when` holds
//   assertNotInUse        record.delete of a record a live working copy, or a published version
//                         still in use (current, or pinned by a live record), names by a
//                         `refuseDelete` ref is refused, naming those records
//   replacedRefs          record.restoreVersion: a ref to a deleted record of an object that
//                         declares `replacedBy` is written as its replacement

import { jsonColumn } from "@composable-os/db";
import {
  type DocumentRuleFault,
  type DocumentRuleSpec,
  type DocumentSchema,
  documentRefs,
  documentRuleApplies,
  documentRuleFaults,
  formatDocumentPath,
} from "@composable-os/sdk";
import { type Kysely, sql } from "kysely";
import { doorsNeeding } from "../door/needs.ts";
import { ValidationError } from "../errors.ts";
import { fieldStorage, objectTableOf } from "../extensions/schema.ts";
import { getObject, listObjects } from "../fields/index.ts";
import type { FieldDefinition, ObjectDefinition } from "../fields/types.ts";
import { neededRecords } from "../needs/facts.ts";
import { needsName } from "../needs/write.ts";
import type { HandlerContext } from "../operation.ts";
import { visibleSource } from "../visibility/index.ts";
import { viewColumnOf } from "./columns.ts";

// biome-ignore lint/suspicious/noExplicitAny: x_* tables and rec_x_* views are not in CoreDatabase; names come from the registry.
type AnyDb = Kysely<any>;

const schemaOf = (field: FieldDefinition) =>
  field.options?.document?.schema as DocumentSchema | undefined;

/**
 * Refuses values that break a document field's declared rules (ADR 1340). `written` is the fields
 * this write sets (null: a create, every field); a write rule is checked when its document or its
 * `when` field is written. At publish (`on: "publish"`) every rule is checked. `values` is the
 * record as it will be (on update, the record loaded and merged with the write).
 */
export function assertDocumentRules(
  object: ObjectDefinition,
  values: Readonly<Record<string, unknown>>,
  written: ReadonlySet<string> | null,
  on: "write" | "publish",
): void {
  for (const field of object.fields) {
    const rules = field.options?.document?.rules;
    const schema = schemaOf(field);
    if (!rules?.length || !schema) continue;
    const due = rules.filter(
      (rule) =>
        (on === "publish" || rule.on === "write") &&
        (written === null ||
          written.has(field.name) ||
          (rule.when !== undefined && written.has(rule.when.field))) &&
        documentRuleApplies(rule, values),
    );
    if (!due.length) continue;
    const faults = documentRuleFaults(schema, due, values[field.name]);
    const first = faults[0];
    if (!first) continue;
    throw documentRuleError(field.name, first, faults);
  }
}

function documentRuleError(
  field: string,
  first: DocumentRuleFault,
  faults: readonly DocumentRuleFault[],
): ValidationError {
  const where = formatDocumentPath([field, ...first.path]);
  const more = faults.length > 1 ? ` (and ${faults.length - 1} more)` : "";
  return new ValidationError(`${where}: ${first.message}${more}`, {
    reason: "document_rule",
    field,
    rule: first.rule,
    path: first.path,
    faults: faults.map((f) => ({ rule: f.rule, path: f.path, message: f.message })),
  });
}

/** The rules a field declares, for a caller that only reads them. */
export function documentRulesOf(field: FieldDefinition): readonly DocumentRuleSpec[] {
  return field.options?.document?.rules ?? [];
}

// --- Refs that refuse a delete -------------------------------------------------------------------

/** Whether a schema holds a `ref` to `to` that declares `refuseDelete`. */
function refusesDeleteOf(schema: DocumentSchema, to: string): boolean {
  const seen = new Set<unknown>();
  const walk = (node: unknown): boolean => {
    if (typeof node !== "object" || node === null || seen.has(node)) return false;
    seen.add(node);
    const n = node as Record<string, unknown>;
    if (n.type === "ref") return n.to === to && n.refuseDelete === true;
    if (n.type === "array") return walk(n.of);
    if (n.type === "object") return Object.values((n.fields as object) ?? {}).some(walk);
    if (n.type === "union") return Object.values((n.variants as object) ?? {}).some(walk);
    return false;
  };
  return walk(schema.root) || Object.values(schema.defs ?? {}).some(walk);
}

/** The document fields, of every object, that refuse a delete of a `to` they name. */
function guardingFields(to: string): {
  object: ObjectDefinition;
  field: FieldDefinition;
  names: (doc: unknown, id: string) => boolean;
}[] {
  const out: ReturnType<typeof guardingFields> = [];
  const needed = getObject(to)?.needed !== undefined;
  for (const object of listObjects()) {
    if (!objectTableOf(object.name)) continue;
    for (const field of object.fields) {
      const schema = schemaOf(field);
      if (!schema) continue;
      if (refusesDeleteOf(schema, to)) {
        const names = (doc: unknown, id: string) =>
          documentRefs(schema, doc).some((r) => r.to === to && r.id === id && r.refuseDelete);
        out.push({ object, field, names });
      } else if (needed && object.needs?.field === field.name) {
        // Something needs it first (ADR 2170): held as a ref with refuseDelete is.
        out.push({ object, field, names: (doc, id) => needsName(doc, to, id) });
      }
    }
  }
  return out;
}

/** How many records an in-use refusal names by title, at most. */
const IN_USE_NAMED = 5;

/** Where a record that names another holds it: its working copy, its current version, or a
 * published version a live `pinnedBy` record still runs. */
export type UsedWhere = "working" | "current" | "running";

/** A record that holds another out of the Trash, by title when the caller may read it. */
export interface RecordUser {
  object: string;
  id: string;
  title: string | null;
  where: UsedWhere[];
}

/**
 * The live records that name `id` by a ref that declares `refuseDelete` (ADR 1340, amended
 * 2026-12-22): in their working copy, or in a published version still in use (the current one,
 * or one a live `pinnedBy` record runs). Older versions are history and hold nothing. The live
 * rows whose document text holds the id are read (whoever the caller is: what they cannot see
 * still holds it), then confirmed against the schema's refs; titles are given only for the
 * records the caller may read.
 */
export async function recordUsers(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
): Promise<RecordUser[]> {
  const users: { object: ObjectDefinition; id: string; where: Set<UsedWhere> }[] = [];
  const add = (holder: ObjectDefinition, user: string, where: UsedWhere) => {
    if (holder.name === object.name && user === id) return;
    const found = users.find((u) => u.object === holder && u.id === user);
    if (found) found.where.add(where);
    else users.push({ object: holder, id: user, where: new Set([where]) });
  };
  for (const { object: holder, field, names } of guardingFields(object.name)) {
    const table = objectTableOf(holder.name);
    const storage = fieldStorage(holder.name, field.name);
    if (!table || !storage?.column) continue;
    const column = sql.ref(`s.${storage.column}`);
    const source = storage.own
      ? sql`${sql.table(table)} AS s`
      : sql`${sql.table(table)} AS t JOIN ${sql.table(storage.table)} AS s ON s.id = t.id`;
    const live = storage.own ? sql`s.deleted_at IS NULL` : sql`t.deleted_at IS NULL`;
    const rows = await sql<{ id: string; doc: unknown }>`
      SELECT s.id AS id, ${column} AS doc FROM ${source}
      WHERE ${live} AND strpos(CAST(${column} AS text), ${JSON.stringify(id)}) > 0
    `.execute(ctx.db);
    for (const row of rows.rows) {
      if (names(jsonColumn(row.doc), id)) add(holder, String(row.id), "working");
    }
    // The published versions still in use: a live record's current version, and those its
    // `pinnedBy` records run while live (a class running or queued, a person's program).
    if (!holder.publishable?.content.includes(field.name)) continue;
    const pin = holder.publishable.pinnedBy;
    const pinner = pin ? getObject(pin.object) : undefined;
    const columnOf = (name: string) => {
      const f = pinner?.fields.find((x) => x.name === name);
      return f ? viewColumnOf(f) : null;
    };
    const link = pin ? columnOf(pin.field) : null;
    const version = pin ? columnOf(pin.version) : null;
    const state = pin ? columnOf(pin.live.field) : null;
    const running =
      pin && pinner && link && version && state
        ? sql`EXISTS (SELECT 1 FROM ${sql.table(pinner.source)} AS p WHERE ${sql.ref(`p.${link}`)} = v.record_id AND ${sql.ref(`p.${version}`)} = v.version AND ${sql.ref(`p.${state}`)} IN (${sql.join(pin.live.in)}))`
        : sql`false`;
    const versions = await sql<{
      id: string;
      content: unknown;
      current: boolean;
      running: boolean;
    }>`
      SELECT v.record_id AS id, v.content AS content, v.current AS current, ${running} AS running
      FROM core_publish_version AS v JOIN ${sql.table(holder.source)} AS r ON r.id = v.record_id
      WHERE v.object_type = ${holder.name}
        AND strpos(CAST(v.content AS text), ${JSON.stringify(id)}) > 0
        AND (v.current OR ${running})
    `.execute(ctx.db);
    for (const row of versions.rows) {
      const content = jsonColumn<Record<string, unknown> | null>(row.content);
      if (!names(content?.[field.name], id)) continue;
      if (row.current) add(holder, String(row.id), "current");
      if (row.running) add(holder, String(row.id), "running");
    }
  }
  // A group (a set of levels) is held by what needs one of its records (ADR 2170).
  const members: RecordUser[] = [];
  for (const member of listObjects()) {
    const group = member.fields.find((f) => f.name === member.needed?.in);
    if (group?.options?.to !== object.name) continue;
    for (const one of await neededRecords(ctx.db, member, { by: "group", ids: [id] })) {
      members.push(...(await recordUsers(ctx, member, one.id)));
    }
  }
  const out: RecordUser[] = [];
  for (const holder of new Set(users.map((u) => u.object))) {
    const ids = users.filter((u) => u.object === holder).map((u) => u.id);
    const titleField = holder.fields.find((f) => f.name === holder.titleField);
    const titleColumn = titleField ? viewColumnOf(titleField) : null;
    const seen = new Map<string, string | null>();
    if (titleColumn) {
      const rows = await (ctx.db as AnyDb)
        .selectFrom(visibleSource(ctx, holder))
        .select(["id", sql.ref(titleColumn).as("title")])
        .where("id", "in", ids)
        .execute();
      for (const r of rows as { id: string; title: unknown }[]) {
        seen.set(String(r.id), r.title == null ? null : String(r.title));
      }
    }
    for (const u of users.filter((x) => x.object === holder)) {
      const where = (["working", "current", "running"] as const).filter((w) => u.where.has(w));
      out.push({ object: holder.name, id: u.id, title: seen.get(u.id) ?? null, where });
    }
  }
  if (object.needed) {
    // A location's door may ask for it too (ADR 2173).
    for (const door of await doorsNeeding(ctx.db, (needs) => needsName(needs, object.name, id))) {
      out.push({ object: "location", ...door, where: ["current"] });
    }
  }
  for (const user of members) if (!out.some((o) => o.id === user.id)) out.push(user);
  return out;
}

/**
 * Refuses putting `id` in the Trash while a live record names it by a ref that declares
 * `refuseDelete`, in its working copy or a published version still in use (`recordUsers`, ADR
 * 1340 amended 2026-12-22). The refusal names, by title, the records the caller may read.
 */
export async function assertNotInUse(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
): Promise<void> {
  const usedBy = await recordUsers(ctx, object, id);
  if (!usedBy.length) return;
  const shown = usedBy.flatMap((u) => (u.title ? [u.title] : [])).slice(0, IN_USE_NAMED);
  const rest = usedBy.length - shown.length;
  const kinds = new Set(usedBy.map((u) => u.object));
  const kind = kinds.size === 1 ? getObject([...kinds][0] ?? "") : undefined;
  const noun = usedBy.length === 1 ? (kind?.label ?? "record") : (kind?.plural ?? "records");
  const named = shown.length ? `: ${shown.join(", ")}${rest ? ` and ${rest} more` : ""}` : "";
  throw new ValidationError(
    `This ${object.label.toLowerCase()} is in use by ${usedBy.length} ${noun.toLowerCase()}${named}. Replace it there first.`,
    { reason: "in_use", usedBy },
  );
}

// --- Restoring a version: a deleted record's replacement -----------------------------------------

/** The most replacements followed from one deleted record. */
const REPLACED_MAX_HOPS = 10;

/** A ref a restore wrote as the deleted record's replacement. */
export interface ReplacedRef {
  field: string;
  path: (string | number)[];
  from: string;
  to: string;
}

/**
 * The content a version restores, with each ref to a deleted record of an object that declares
 * `replacedBy` written as its live replacement (ADR 1340), and what was replaced. A ref with no
 * live replacement is left: the write's own check refuses it, naming the path.
 */
export async function replacedRefs(
  ctx: HandlerContext,
  object: ObjectDefinition,
  values: Record<string, unknown>,
): Promise<{ values: Record<string, unknown>; replaced: ReplacedRef[] }> {
  const replaced: ReplacedRef[] = [];
  const out = { ...values };
  for (const field of object.fields) {
    const schema = schemaOf(field);
    const value = out[field.name];
    if (!schema || value === null || value === undefined) continue;
    const refs = documentRefs(schema, value).filter((r) => getObject(r.to)?.replacedBy);
    if (!refs.length) continue;
    const map = new Map<string, string>();
    for (const to of new Set(refs.map((r) => r.to))) {
      const ids = [...new Set(refs.filter((r) => r.to === to).map((r) => r.id))];
      for (const [from, by] of await replacementsOf(ctx, to, ids)) map.set(`${to}|${from}`, by);
    }
    if (!map.size) continue;
    const copy = structuredClone(value) as Record<string, unknown>;
    for (const ref of refs) {
      const by = map.get(`${ref.to}|${ref.id}`);
      if (!by) continue;
      setAt(copy, ref.path, by);
      replaced.push({ field: field.name, path: ref.path, from: ref.id, to: by });
    }
    out[field.name] = copy;
  }
  return { values: out, replaced };
}

/** Of `ids` of `to`, those in the Trash whose replacements lead to a live record: from → to. */
async function replacementsOf(
  ctx: HandlerContext,
  to: string,
  ids: readonly string[],
): Promise<Map<string, string>> {
  const target = getObject(to);
  const table = objectTableOf(to);
  const by = target?.replacedBy ? fieldStorage(to, target.replacedBy) : undefined;
  const out = new Map<string, string>();
  if (!table || !by?.column || !by.own) return out;
  const rows = new Map<string, { deleted: boolean; by: string | null }>();
  const read = async (want: readonly string[]) => {
    const fresh = want.filter((id) => !rows.has(id));
    if (!fresh.length) return;
    const found = await sql<{ id: string; deleted_at: unknown; by: unknown }>`
      SELECT id, deleted_at, ${sql.ref(by.column as string)} AS by FROM ${sql.table(table)}
      WHERE id IN (${sql.join(fresh)})
    `.execute(ctx.db);
    for (const r of found.rows) {
      rows.set(String(r.id), {
        deleted: r.deleted_at !== null,
        by: typeof r.by === "string" && r.by ? r.by : null,
      });
    }
  };
  await read(ids);
  for (const id of ids) {
    let at = id;
    for (let hop = 0; hop < REPLACED_MAX_HOPS; hop += 1) {
      const row = rows.get(at);
      if (!row?.deleted || !row.by) break;
      await read([row.by]);
      at = row.by;
    }
    const end = rows.get(at);
    if (at !== id && end && !end.deleted) out.set(id, at);
  }
  return out;
}

function setAt(doc: Record<string, unknown>, path: readonly (string | number)[], value: string) {
  let at: unknown = doc;
  for (const key of path.slice(0, -1)) at = (at as Record<string | number, unknown>)[key];
  const last = path.at(-1);
  if (last !== undefined && typeof at === "object" && at !== null) {
    (at as Record<string | number, unknown>)[last] = value;
  }
}
