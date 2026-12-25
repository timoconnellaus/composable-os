// Publishing (ADR 0446, completed by stage 28's ADR 0441): the one module that writes
// core_publish_version and core_publish_schedule. The operations in operations/record-versions.ts
// call it; nothing else writes either table.
//
// A version is a snapshot of the object's content fields, taken when a person publishes or
// schedules. Scheduling takes it then, not when the cron runs, so what goes live is what the
// person decided on: an edit made afterwards (by anyone, the assistant included) waits for the
// next publish.
//
// An AI actor may ask for any of the four publish operations (ADR 0480). Its request always waits
// for a person (the operations' `alwaysReview`), shows what would go live against what is live
// (`publishDiff`), and applies only while the working copy is exactly what was asked for (the
// fingerprint under DRAFT_KEY, which the pipeline compares on approval).

import { type CoreDatabase, jsonColumn } from "@composable-os/db";
import { documentBytes } from "@composable-os/sdk";
import { CompiledQuery, type Kysely, sql } from "kysely";
import { clearPublishedTextWrite, publishedTextWrites } from "../content/published-text.ts";
import { type FieldDiff, valuesEqual } from "../diff.ts";
import { sha256Hex } from "../digest.ts";
import { ConflictError, ValidationError } from "../errors.ts";
import { schemaRead } from "../extensions/schema.ts";
import type { ObjectDefinition, PublishableDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import type { Actor } from "../principals.ts";
import { type MediaUse, mediaUsesOf } from "./media.ts";

/** The operations that change what the public reads; only a person approves an AI's request. */
export const PUBLISH_OPERATIONS: ReadonlySet<string> = new Set([
  "record.publish",
  "record.schedulePublish",
  "record.unpublish",
  "record.cancelSchedule",
]);

/**
 * The actors whose publish requests always wait for a person (ADR 0480): every actor that is not
 * a person. No policy preset, floor, agent grant or adjudicator lets one through.
 */
export const ALWAYS_REVIEWED_PUBLISHERS: readonly Actor[] = [
  "assistant",
  "mcp",
  "automation",
  "extension",
];

/**
 * The key of a publish's diff that holds the working copy's fingerprint: on approval the pipeline
 * refuses the request as stale when the working copy is no longer what was asked for. The
 * approvals inbox does not show it.
 */
export const DRAFT_KEY = "draftFingerprint";

/** Who publishes: the person, or for an approved request the approver, and who asked. */
export function publisherOf(ctx: HandlerContext): {
  user: string;
  requestedBy: string | null;
  requestedVia: Actor | null;
} {
  return ctx.approval
    ? { user: ctx.approval.approvedBy, requestedBy: ctx.user.id, requestedVia: ctx.actor }
    : { user: ctx.user.id, requestedBy: null, requestedVia: null };
}

/** SHA-256 of the record's content fields as they are in the working copy (before any fill). */
export async function draftFingerprint(
  object: PublishableObject,
  record: RecordValues,
): Promise<string> {
  const content = object.publishable.content.map((f) => [f, record.values[f] ?? null]);
  return sha256Hex(JSON.stringify(content));
}

/**
 * Applying an approved request: the working copy must be the one that was asked for, the one the
 * approver saw, and what is live and scheduled what it was then. Anything else (an edit since, by
 * anyone, or a publish meanwhile) is refused as a conflict, and the request is asked for again.
 * `now` holds the working copy's fingerprint under DRAFT_KEY and the values the request's diff
 * starts from (`publishedVersion`, `publishAt`). A person's own publish is not a request and skips
 * this. The pipeline's own check (assertUnchangedSincePreview) reads only the first change of a
 * record, which is the date filled in when a publish fills one; this reads the publish's own.
 */
export function assertAskedFor(
  ctx: HandlerContext,
  object: string,
  id: string,
  now: Record<string, unknown>,
): void {
  if (!ctx.approval) return;
  const asked = ctx.approval.preview.find(
    (p) => p.object === object && p.id === id && DRAFT_KEY in p.diff,
  )?.diff;
  const changed = asked
    ? Object.keys(now).find((key) => key in asked && !valuesEqual(asked[key]?.before, now[key]))
    : DRAFT_KEY;
  if (changed) {
    throw new ConflictError(
      `The ${object} ${id} changed after this publish was asked for (${changed}), so what would ` +
        "go live is not what was approved. Ask for the publish again.",
      { object, id, field: changed, reason: "changed_since_request" },
    );
  }
}

/** The longest a value is shown in a publish's diff; a longer one is shown as its start. */
const SUMMARY_CHARS = 280;

/** The words of a document (rich text, a layout): every `text` in it, in order. */
function documentWords(value: unknown, out: string[] = []): string[] {
  if (Array.isArray(value)) {
    for (const item of value) documentWords(item, out);
  } else if (value && typeof value === "object") {
    for (const [key, v] of Object.entries(value)) {
      if (key === "text" && typeof v === "string") out.push(v);
      else documentWords(v, out);
    }
  }
  return out;
}

/** A field's value as a reviewer reads it in a publish's diff: short, never a whole document. */
export function summaryOf(value: unknown): unknown {
  if (value === null || value === undefined) return null;
  const cut = (text: string) =>
    text.length > SUMMARY_CHARS ? `${text.slice(0, SUMMARY_CHARS).trimEnd()}…` : text;
  if (typeof value === "string") return cut(value);
  if (typeof value !== "object") return value;
  const words = documentWords(value).join(" ").replace(/\s+/g, " ").trim();
  return words ? cut(words) : `(${documentBytes(value)} bytes)`;
}

/**
 * The diff of a publish (or a scheduled one): `extra` (the version, the schedule), each content
 * field whose working value differs from the live one, as summaries (live before, working after),
 * and the working copy's fingerprint.
 */
export function publishDiff(
  object: PublishableObject,
  live: Record<string, unknown> | null,
  working: RecordValues,
  fingerprint: string,
  extra: FieldDiff,
): FieldDiff {
  const diff: FieldDiff = { ...extra };
  for (const field of object.publishable.content) {
    const before = live ? (live[field] ?? null) : null;
    const after = working.values[field] ?? null;
    if (valuesEqual(before, after)) continue;
    const b = summaryOf(before);
    let a = summaryOf(after);
    // Two long values that start alike: say it changed further on.
    if (valuesEqual(b, a)) a = `${String(a)} (changed further on)`;
    diff[field] = { before: b, after: a };
  }
  diff[DRAFT_KEY] = { before: fingerprint, after: fingerprint };
  return diff;
}

/** The record's current version and its content, or null when it is not published. */
export async function liveContent(
  ctx: Pick<HandlerContext, "db">,
  object: string,
  id: string,
): Promise<{ version: number; content: Record<string, unknown> } | null> {
  const row = await ctx.db
    .selectFrom("core_publish_version")
    .select(["version", "content"])
    .where("object_type", "=", object)
    .where("record_id", "=", id)
    .where(sql<boolean>`current`)
    .executeTakeFirst();
  return row
    ? { version: Number(row.version), content: jsonColumn(row.content) as Record<string, unknown> }
    : null;
}

/** The most a version's content may be, in bytes of its JSON (a row is kept under 2 MB). */
export const VERSION_MAX_BYTES = 1_048_576;

export type PublishableObject = ObjectDefinition & {
  titleField: string;
  publishable: PublishableDefinition;
};

interface RecordValues {
  values: Record<string, unknown>;
}

const empty = (value: unknown) => value === undefined || value === null || value === "";

/**
 * The content a version of `record` keeps, published (or to be published) at `at`: the content
 * fields as they are, with the object's `date` filled with `at` when it is empty (ADR 0441). The
 * fill is returned too, so the working copy gets the same date.
 */
export function snapshotOf(
  object: PublishableObject,
  record: RecordValues,
  at: string,
): { content: Record<string, unknown>; bytes: number; fill: Record<string, unknown> } {
  const { content: fields, slug, date } = object.publishable;
  assertPublishableState(object, record.values);
  if (slug && empty(record.values[slug])) {
    throw new ValidationError(`${object.label} needs an address (${slug}) to be published`, {
      field: slug,
      reason: "slug_required",
    });
  }
  const content: Record<string, unknown> = Object.fromEntries(
    fields.map((f) => [f, record.values[f] ?? null]),
  );
  const fill: Record<string, unknown> = {};
  if (date && empty(content[date])) {
    const type = object.fields.find((f) => f.name === date)?.type;
    fill[date] = type === "date" ? at.slice(0, 10) : at;
    content[date] = fill[date];
  }
  const bytes = documentBytes(content);
  if (bytes > VERSION_MAX_BYTES) {
    throw new ValidationError(
      `The content is ${bytes} bytes; a version holds at most ${VERSION_MAX_BYTES}`,
      { bytes, max: VERSION_MAX_BYTES },
    );
  }
  return { content, bytes, fill };
}

/**
 * The state a record is in, when its object publishes only in some (`publishIn`, ADR 0810): null
 * when it may be published in any.
 */
function stateOf(object: ObjectDefinition, values: Record<string, unknown>): string | null {
  const field = object.states?.field;
  const value = field ? values[field] : undefined;
  return typeof value === "string" ? value : null;
}

/** Whether a record with `values` may be published: in one of the object's `publishIn` states. */
export function inPublishableState(
  object: ObjectDefinition,
  values: Record<string, unknown>,
): boolean {
  const states = object.publishable?.publishIn;
  if (!states) return true;
  const state = stateOf(object, values);
  return state !== null && states.includes(state);
}

/** Refuses a publish of a record outside the object's `publishIn` states (ADR 0810). */
export function assertPublishableState(
  object: ObjectDefinition,
  values: Record<string, unknown>,
): void {
  if (inPublishableState(object, values)) return;
  const states = object.publishable?.publishIn ?? [];
  throw new ValidationError(
    `This ${object.label.toLowerCase()} is ${stateOf(object, values) ?? "in no state"}: it can be published only when it is ${states.join(" or ")}`,
    { field: object.states?.field ?? null, reason: "not_publishable_state", states },
  );
}

/**
 * The statements that unpublish a record its write moves out of the object's `publishIn` states
 * (ADR 0810), in the write's batch: a withdrawn review leaves the public's reads at once. None
 * when the write sets no state, or one it may be published in. Idempotent on a record that is not
 * published, so the write need not read whether it is.
 */
export function leavingPublishWrites(
  object: ObjectDefinition,
  id: string,
  written: Record<string, unknown>,
): CompiledQuery[] {
  const field = object.states?.field;
  if (!object.publishable?.publishIn || !field || !Object.hasOwn(written, field)) return [];
  return inPublishableState(object, written) ? [] : unpublishWrites(object.name, id);
}

/**
 * The statement that fails a publish's batch at commit when the record is no longer in one of
 * the object's `publishIn` states (ADR 0810): the state was read when the publish was planned,
 * and a withdrawal or consent taken back committed in between would otherwise leave a version
 * current outside them, which its unpublish never saw (the review of #367). It inserts an
 * `unmoved` guard that can never hold (a history count is never -1), only when the record's
 * state is not one of them, so the batch fails as migration 0670's guards do
 * (`moved_meanwhile`, a conflict: look again). None when the object publishes in any state.
 */
export function stillPublishableGuard(
  ctx: Pick<HandlerContext, "db">,
  object: ObjectDefinition,
  id: string,
): CompiledQuery | null {
  const states = object.publishable?.publishIn;
  const column = object.fields.find((f) => f.name === object.states?.field)?.column;
  if (!states?.length || !column) return null;
  return sql`INSERT INTO core_write_guard (kind, object_type, record_id, expected) SELECT 'unmoved', ${object.name}, ${id}, -1 WHERE NOT EXISTS (SELECT 1 FROM ${sql.table(object.source)} WHERE id = ${id} AND ${sql.ref(column)} IN (${sql.join(states)}))`.compile(
    ctx.db,
  );
}

/**
 * The statement that fails a publish's batch at commit when the object or its fields have changed since
 * the call read them (issue #1152): what a version shows is worked out from the document schema,
 * so a publish planned before a part turned on would list none of the media of the kind it adds.
 * An `unmoved` guard that can never hold, as `stillPublishableGuard`'s. None for a definition the
 * registry did not load.
 */
export function schemaUnchangedGuard(
  ctx: Pick<HandlerContext, "db">,
  object: ObjectDefinition,
  id: string,
): CompiledQuery | null {
  const changed = schemaRead(object);
  if (changed === null) return null;
  return sql`INSERT INTO core_write_guard (kind, object_type, record_id, expected) SELECT 'unmoved', CAST(${object.name} AS text), CAST(${id} AS text), -1 WHERE (SELECT updated_at FROM core_extension_objects WHERE name = ${object.name}) IS DISTINCT FROM CAST(${changed.object} AS timestamptz) OR (SELECT max(updated_at) FROM core_extension_fields WHERE object = ${object.name}) IS DISTINCT FROM CAST(${changed.fields} AS timestamptz)`.compile(
    ctx.db,
  );
}

/** The number the record's next version takes. */
export async function nextVersion(ctx: HandlerContext, object: string, id: string) {
  const latest = await sql<{ version: number | null }>`
    SELECT max(version) AS version FROM core_publish_version
    WHERE object_type = ${object} AND record_id = ${id}
  `.execute(ctx.db);
  return Number(latest.rows[0]?.version ?? 0) + 1;
}

/**
 * The statements that make `content` the record's current version, numbered `version`, and drop
 * any scheduled publish of it: its media (ADR 0444) and its words in the published-text index
 * (ADR 0700) follow it in the same batch. `readAgain` is an acknowledged object's choice (ADR
 * 0702): whether the version asks everyone who must read it to confirm again; null elsewhere.
 * Racing publishes take the same number: the second batch fails on the key, as a conflict
 * (`published_meanwhile`).
 */
export function publishWrites(
  definition: ObjectDefinition,
  id: string,
  version: number,
  snapshot: { content: Record<string, unknown> | string; bytes: number },
  by: {
    at: string;
    user: string | null;
    note: string | null;
    requestedBy?: string | null;
    requestedVia?: string | null;
    readAgain?: boolean | null;
  },
): CompiledQuery[] {
  const object = definition.name;
  const content =
    typeof snapshot.content === "string" ? snapshot.content : JSON.stringify(snapshot.content);
  const values =
    typeof snapshot.content === "string"
      ? (jsonColumn(snapshot.content) as Record<string, unknown>)
      : snapshot.content;
  return [
    // The media the new current version references (ADR 0444): what the public may be served.
    ...publishedMediaWrites(object, id, mediaUsesOf(definition, values)),
    CompiledQuery.raw(
      "UPDATE core_publish_version SET current = false WHERE object_type = ? AND record_id = ? AND current",
      [object, id],
    ),
    CompiledQuery.raw(
      "INSERT INTO core_publish_version (object_type, record_id, version, content, bytes, current, published_at, published_by, note, requested_by, requested_via, read_again) VALUES (?, ?, ?, ?, ?, true, ?, ?, ?, ?, ?, ?)",
      [
        object,
        id,
        version,
        content,
        snapshot.bytes,
        by.at,
        by.user,
        by.note,
        by.requestedBy ?? null,
        by.requestedVia ?? null,
        readAgainColumn(by.readAgain),
      ],
    ),
    ...publishedTextWrites(definition, id, version, values),
    clearScheduleWrite(object, id),
  ];
}

const readAgainColumn = (value: boolean | null | undefined) =>
  value === true ? 1 : value === false ? 0 : null;

/** No version is current: the public reads none of it. The versions are kept. */
export function unpublishWrites(object: string, id: string): CompiledQuery[] {
  return [
    ...publishedMediaWrites(object, id, []),
    CompiledQuery.raw(
      "UPDATE core_publish_version SET current = false WHERE object_type = ? AND record_id = ? AND current",
      [object, id],
    ),
    clearPublishedTextWrite(object, id),
    clearScheduleWrite(object, id),
  ];
}

/** The record's rows of core_published_media, replaced by `uses`. */
function publishedMediaWrites(object: string, id: string, uses: MediaUse[]): CompiledQuery[] {
  return [
    CompiledQuery.raw("DELETE FROM core_published_media WHERE object_type = ? AND record_id = ?", [
      object,
      id,
    ]),
    ...uses.map((use) =>
      CompiledQuery.raw(
        "INSERT INTO core_published_media (media_id, object_type, record_id, field, reach) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING",
        [use.media, object, id, use.field, use.reach],
      ),
    ),
  ];
}

/** The most versions `republishedMediaWrites` holds the content of at once. */
const REPUBLISH_PAGE = 50;

/**
 * The current versions of `objects` read again for the media they show. What a version shows is
 * found with the object's document schema, so a version published while one of its lesson or block
 * kinds was off (a declared part, ADR 1130) lists none of that kind's media: when the schema
 * changes, its objects are read again as they are now. Read a page at a time, and only a record
 * whose media differ is written, so an upgrade that changes no media costs reads alone. A record
 * published between this read and the batch had its media found with the schema before, so the
 * batch fails (`moved_meanwhile`, a conflict: look again); one unpublished meanwhile keeps what
 * that wrote.
 */
export async function republishedMediaWrites(
  db: Kysely<CoreDatabase>,
  objects: readonly ObjectDefinition[],
): Promise<CompiledQuery[]> {
  const writes: CompiledQuery[] = [];
  for (const object of objects) {
    if (!object.publishable) continue;
    const read: [id: string, version: number][] = [];
    for (let after = ""; ; ) {
      const page = await db
        .selectFrom("core_publish_version")
        .select(["record_id", "version", "content"])
        .where("object_type", "=", object.name)
        .where(sql<boolean>`current`)
        .where("record_id", ">", after)
        .orderBy("record_id")
        .limit(REPUBLISH_PAGE)
        .execute();
      const last = page.at(-1);
      if (!last) break;
      after = last.record_id;
      read.push(...page.map((v): [string, number] => [v.record_id, Number(v.version)]));
      writes.push(...(await changedMediaWrites(db, object, page)));
      if (page.length < REPUBLISH_PAGE) break;
    }
    writes.push(
      sql`INSERT INTO core_write_guard (kind, object_type, record_id, expected) SELECT 'unmoved', CAST(${object.name} AS text), '', -1 WHERE EXISTS (SELECT 1 FROM core_publish_version v WHERE v.object_type = ${object.name} AND v.current AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(CAST(${JSON.stringify(read)} AS jsonb)) r WHERE r->>0 = v.record_id AND CAST(r->>1 AS bigint) = v.version))`.compile(
        db,
      ),
    );
  }
  return writes;
}

/** The media rows of `versions` that are not what each shows now, replaced while it is current. */
async function changedMediaWrites(
  db: Kysely<CoreDatabase>,
  object: ObjectDefinition,
  versions: readonly { record_id: string; version: number; content: unknown }[],
): Promise<CompiledQuery[]> {
  const rows = await db
    .selectFrom("core_published_media")
    .select(["record_id", "media_id", "field", "reach"])
    .where("object_type", "=", object.name)
    .where(
      "record_id",
      "in",
      versions.map((v) => v.record_id),
    )
    .execute();
  const keys = (uses: readonly MediaUse[]) =>
    JSON.stringify(uses.map((u) => [u.media, u.field, u.reach].join("|")).sort());
  const changed = versions.flatMap((v) => {
    const uses = mediaUsesOf(object, jsonColumn(v.content as string) as Record<string, unknown>);
    const listed = rows
      .filter((r) => r.record_id === v.record_id)
      .map((r) => ({ media: r.media_id, field: r.field, reach: r.reach }) as MediaUse);
    return keys(uses) === keys(listed)
      ? []
      : [{ id: v.record_id, version: Number(v.version), uses }];
  });
  if (!changed.length) return [];
  const shown = changed.flatMap(({ id, version, uses }) =>
    uses.map((use) => ({ id, version, ...use })),
  );
  const records = JSON.stringify(changed.map(({ id, version }) => ({ id, version })));
  return [
    sql`DELETE FROM core_published_media m USING jsonb_to_recordset(CAST(${records} AS jsonb)) AS r(id text, version bigint), core_publish_version v WHERE m.object_type = ${object.name} AND m.record_id = r.id AND v.object_type = m.object_type AND v.record_id = r.id AND v.version = r.version AND v.current`.compile(
      db,
    ),
    sql`INSERT INTO core_published_media (media_id, object_type, record_id, field, reach) SELECT u.media, v.object_type, v.record_id, u.field, u.reach FROM jsonb_to_recordset(CAST(${JSON.stringify(shown)} AS jsonb)) AS u(id text, version bigint, media text, field text, reach text) JOIN core_publish_version v ON v.object_type = ${object.name} AND v.record_id = u.id AND v.version = u.version AND v.current ON CONFLICT DO NOTHING`.compile(
      db,
    ),
  ];
}

/** The media rows of an object that keeps no versions any more: nothing of it is published. */
export function noPublishedMediaWrite(object: string): CompiledQuery {
  return CompiledQuery.raw("DELETE FROM core_published_media WHERE object_type = ?", [object]);
}

/** A publish of `content` at `at`, replacing any scheduled before. */
export function scheduleWrite(
  object: string,
  id: string,
  at: string,
  snapshot: { content: Record<string, unknown>; bytes: number },
  by: {
    now: string;
    user: string;
    note: string | null;
    requestedBy: string | null;
    requestedVia: string | null;
    readAgain?: boolean | null;
  },
): CompiledQuery {
  return CompiledQuery.raw(
    "INSERT INTO core_publish_schedule (object_type, record_id, publish_at, content, bytes, note, scheduled_by, scheduled_at, requested_by, requested_via, read_again) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (object_type, record_id) DO UPDATE SET publish_at = excluded.publish_at, content = excluded.content, bytes = excluded.bytes, note = excluded.note, scheduled_by = excluded.scheduled_by, scheduled_at = excluded.scheduled_at, requested_by = excluded.requested_by, requested_via = excluded.requested_via, read_again = excluded.read_again",
    [
      object,
      id,
      at,
      JSON.stringify(snapshot.content),
      snapshot.bytes,
      by.note,
      by.user,
      by.now,
      by.requestedBy,
      by.requestedVia,
      readAgainColumn(by.readAgain),
    ],
  );
}

export function clearScheduleWrite(object: string, id: string): CompiledQuery {
  return CompiledQuery.raw(
    "DELETE FROM core_publish_schedule WHERE object_type = ? AND record_id = ?",
    [object, id],
  );
}

/** The record's scheduled publish, if any. */
export async function scheduleOf(ctx: HandlerContext, object: string, id: string) {
  return (
    (await ctx.db
      .selectFrom("core_publish_schedule")
      .select([
        "publish_at",
        "scheduled_by",
        "note",
        "bytes",
        "content",
        "requested_by",
        "requested_via",
        "read_again",
      ])
      .where("object_type", "=", object)
      .where("record_id", "=", id)
      .executeTakeFirst()) ?? null
  );
}

/** Whether the record has a current version. */
export async function currentVersion(ctx: HandlerContext, object: string, id: string) {
  const row = await ctx.db
    .selectFrom("core_publish_version")
    .select("version")
    .where("object_type", "=", object)
    .where("record_id", "=", id)
    .where(sql<boolean>`current`)
    .executeTakeFirst();
  return row ? Number(row.version) : null;
}

/** Whether any scheduled publish is due at `now`: one row of core_publish_schedule's index at most. */
export async function publishScheduleDue(db: HandlerContext["db"], now: string): Promise<boolean> {
  const row = await db
    .selectFrom("core_publish_schedule")
    .select("record_id")
    .where("publish_at", "<=", now)
    .limit(1)
    .executeTakeFirst();
  return row !== undefined;
}

/** Scheduled publishes due at `now`, oldest first. */
export async function dueSchedules(ctx: HandlerContext, now: string, limit: number) {
  return ctx.db
    .selectFrom("core_publish_schedule")
    .selectAll()
    .where("publish_at", "<=", now)
    .orderBy("publish_at")
    .orderBy("object_type")
    .orderBy("record_id")
    .limit(limit)
    .execute();
}
