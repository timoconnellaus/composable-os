// The names of the records a pending action names, in its preview and its input (issue #695; U14:
// never show an id to a person). A reviewer reads "Variant Club tee, M" and "Item: Club tee →
// Club hoodie", not `rec_01M8…`. Each record is named as its page names it: a person by their
// name, an organisation by its name, a task by its title, an activity by its subject, any other
// record by its title, else the record it is about, else its object's label
// (records/display-name.ts). Read through the visibility seam as the reader, so a record the
// reader may not see, or one that is gone, has no name here.

import { jsonColumn } from "@composable-os/db";
import { sql } from "kysely";
import { getObject } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { isProvisionalId } from "../ids.ts";
import { inProductWords } from "../product.ts";
import { jsonList } from "../records/common.ts";
import { displayNameSql } from "../records/display-name.ts";
import { type Reader, visibleObject, visibleSource } from "../visibility/index.ts";
import { type PreviewEntry, toolOf } from "./describe.ts";
import { objectOfId } from "./queue.ts";

/** At most this many records are named per read: a bulk change names its first ones. */
const MAX_NAMED = 500;

type Refs = Map<string, Set<string>>;

function add(refs: Refs, object: string | undefined, id: unknown): void {
  if (!object || typeof id !== "string" || !id || isProvisionalId(id)) return;
  const ids = refs.get(object) ?? new Set<string>();
  ids.add(id);
  refs.set(object, ids);
}

function values(diff: { before: unknown; after: unknown } | undefined): unknown[] {
  if (!diff) return [];
  return [diff.before, diff.after].flatMap((v) => (Array.isArray(v) ? v : [v]));
}

/**
 * Records named anywhere in a value: core records by their id's prefix (`per_…`, `org_…`), and
 * any record written as `{ object, id }`.
 */
function coreIds(refs: Refs, value: unknown): void {
  if (typeof value === "string") {
    const object = objectOfId(value);
    if (object && getObject(object)) add(refs, object, value);
  } else if (Array.isArray(value)) {
    for (const item of value) coreIds(refs, item);
  } else if (value && typeof value === "object") {
    // A link written as its object and id (a task's or an activity's links).
    // A call's input names its records the same way: `{ object, id }`, `{ object, ids }`,
    // `{ object, recordIds }` (a tool, a bulk call, an automation run).
    const named = value as Record<string, unknown>;
    if (typeof named.object === "string" && getObject(named.object)) {
      for (const key of ["id", "ids", "record", "recordId", "recordIds"]) {
        const ids = named[key];
        for (const id of Array.isArray(ids) ? ids : [ids]) add(refs, named.object, id);
      }
    }
    for (const item of Object.values(value)) coreIds(refs, item);
  }
}

/**
 * The records an entry names: the record itself, the records its relation fields point at
 * before and after, the record a stock movement is about (its `object` and `record`), and core
 * records named anywhere in it.
 */
export function namedRecords(preview: readonly PreviewEntry[]): Refs {
  const refs: Refs = new Map();
  for (const entry of preview) {
    if (getObject(entry.object)) add(refs, entry.object, entry.id);
    const definition = getObject(entry.object);
    for (const field of definition?.fields ?? []) {
      const to = field.options?.to;
      if (field.fieldType !== "relation" || typeof to !== "string") continue;
      for (const value of values(entry.diff[field.name])) add(refs, to, value);
    }
    const about = values(entry.diff.object).find((v) => typeof v === "string" && getObject(v));
    if (typeof about === "string") {
      for (const value of values(entry.diff.record)) add(refs, about, value);
    }
    coreIds(refs, entry.diff);
  }
  return refs;
}

/**
 * The records an action names beyond its preview: those in the input it runs with (a tool's, or
 * a call that runs on approval, whose preview is empty), and the records its creates became once
 * applied (`bindings`, provisional id → real id, of the object its preview gave the provisional).
 */
export function inputRecords(
  action: {
    operation?: string;
    preview: readonly PreviewEntry[];
    input?: unknown;
    bindings?: Record<string, string> | null;
  },
  /** Each tool's record (`x.<extension>.<tool>` → the input that takes its id, and its object). */
  toolRecords: ReadonlyMap<string, { object: string; idInput: string }> = new Map(),
): Refs {
  const refs: Refs = new Map();
  coreIds(refs, action.input);
  // A tool with a record action takes its record's id in a named input (`shipmentId`).
  const record = action.operation ? toolRecords.get(action.operation) : undefined;
  if (record && action.input && typeof action.input === "object" && getObject(record.object)) {
    add(refs, record.object, (action.input as Record<string, unknown>)[record.idInput]);
  }
  for (const [provisional, real] of Object.entries(action.bindings ?? {})) {
    const object = action.preview.find((p) => p.id === provisional)?.object ?? objectOfId(real);
    if (object && getObject(object)) add(refs, object, real);
  }
  return refs;
}

/** The record each of these tools acts on, from its extension's manifest (`recordAction`). */
async function toolRecordsOf(
  reader: Reader,
  operations: readonly string[],
): Promise<Map<string, { object: string; idInput: string }>> {
  const out = new Map<string, { object: string; idInput: string }>();
  const tools = operations.map(toolOf).filter((t) => t !== null);
  if (!tools.length) return out;
  const rows = await reader.db
    .selectFrom("core_extensions")
    .select(["id", "manifest"])
    .where("status", "=", "active")
    .where("id", "in", [...new Set(tools.map((t) => t.extension))])
    .execute()
    .catch(() => []);
  for (const row of rows) {
    const manifest = (() => {
      try {
        return inProductWords(jsonColumn(row.manifest)) as {
          tools?: Record<string, { recordAction?: { object?: unknown; idInput?: unknown } }>;
        };
      } catch {
        return {};
      }
    })();
    for (const [name, tool] of Object.entries(manifest.tools ?? {})) {
      const { object, idInput } = tool.recordAction ?? {};
      if (typeof object === "string" && typeof idInput === "string") {
        out.set(`x.${row.id}.${name}`, { object, idInput });
      }
    }
  }
  return out;
}

/** Names by id for the records `refs` lists, as `reader` may see them. */
export async function loadRecordNames(reader: Reader, refs: Refs): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  let budget = MAX_NAMED;
  const reads: Promise<void>[] = [];
  for (const [name, set] of refs) {
    const object = getObject(name);
    if (!object || budget <= 0) continue;
    const ids = [...set].slice(0, budget);
    budget -= ids.length;
    const query = (() => {
      // An object the reader may not read at all, or one with no view: its records go unnamed.
      try {
        return nameQuery(reader, name, object, ids);
      } catch {
        return null;
      }
    })();
    if (!query) continue;
    reads.push(
      query
        .execute(reader.db)
        .then((result) => {
          for (const row of result.rows) {
            const text = typeof row.name === "string" ? row.name.trim() : "";
            if (text) names.set(row.id, text);
          }
        })
        .catch(() => {}),
    );
  }
  await Promise.all(reads);
  return names;
}

/** The query that names `ids` of `name`. */
function nameQuery(reader: Reader, name: string, object: ObjectDefinition, ids: string[]) {
  const source = visibleSource(reader, object, "t");
  if (name === "person") {
    return sql<{ id: string; name: string | null }>`
      SELECT t.id, t.display_name AS name FROM ${source} WHERE t.id IN ${jsonList(ids)}`;
  }
  if (name === "organisation") {
    return sql<{ id: string; name: string | null }>`
      SELECT t.id, t.name FROM ${source} WHERE t.id IN ${jsonList(ids)}`;
  }
  if (name === "task") {
    return sql<{ id: string; name: string | null }>`
      SELECT t.id, t.title AS name FROM ${source} WHERE t.id IN ${jsonList(ids)}`;
  }
  if (name === "activity") {
    return sql<{ id: string; name: string | null }>`
      SELECT t.id, coalesce(nullif(trim(t.subject), ''), nullif(trim(substr(t.body, 1, 80)), ''),
        upper(substr(t.type, 1, 1)) || substr(t.type, 2)) AS name
      FROM ${source} WHERE t.id IN ${jsonList(ids)}`;
  }
  // Named from the fields the reader may read: a customer's source has only those columns, so a
  // title, or a relation it is named after, that they may not read is not in it.
  return sql<{ id: string; name: string | null }>`
    SELECT t.id, ${displayNameSql(reader, visibleObject(reader, object), "t")} AS name FROM ${source}
    WHERE t.id IN ${jsonList(ids)}`;
}

/**
 * Each action with the names of the records it names (`names`, by id): in its preview, its input
 * and its applied creates.
 */
export async function withRecordNames<
  A extends {
    operation?: string;
    preview: readonly PreviewEntry[];
    input?: unknown;
    bindings?: Record<string, string> | null;
  },
>(reader: Reader, actions: readonly A[]): Promise<(A & { names: Record<string, string> })[]> {
  const all: Refs = new Map();
  const toolRecords = await toolRecordsOf(
    reader,
    actions.map((a) => a.operation ?? ""),
  );
  const perAction = actions.map((action) => {
    const refs = namedRecords(action.preview);
    for (const [object, ids] of inputRecords(action, toolRecords)) {
      const set = refs.get(object) ?? new Set<string>();
      for (const id of ids) set.add(id);
      refs.set(object, set);
    }
    for (const [object, ids] of refs) {
      const set = all.get(object) ?? new Set<string>();
      for (const id of ids) set.add(id);
      all.set(object, set);
    }
    return refs;
  });
  const names = all.size ? await loadRecordNames(reader, all) : new Map<string, string>();
  return actions.map((action, i) => {
    const own: Record<string, string> = {};
    for (const ids of perAction[i]?.values() ?? []) {
      for (const id of ids) {
        const name = names.get(id);
        if (name) own[id] = name;
      }
    }
    return { ...action, names: own };
  });
}
