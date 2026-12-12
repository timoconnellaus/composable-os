// Acceptance of a record (stage 39 step 4, ADR 0753): an agreement point asked every time, for one
// record (a variation, a job's finished work). The record's customer accepts a fingerprint of
// exactly what they were shown; the acceptance keeps the snapshot itself; the database then holds
// what it covers (agreements/hold-sql.ts); accepting sets the record's facts in the same batch.
//
// This file holds the rules every path shares (the office's record, the hand-over on the
// business's phone, and later the customer's link and account): which point an object declares,
// what it shows (the snapshot, read from the record's view), its fingerprint, the business's
// wording attached at the point, whose acceptance it is and where the copy goes, and the
// statements of the accepting batch.
//
// The accepting batch inserts the acceptance only where every covered value is still the one read
// (INSERT … SELECT … WHERE), and a guard row after it fails the whole batch when it was not
// (migration 1071): so "what was shown" is checked against the record as it is at commit, and a
// write that slipped in between refuses the acceptance (`changed`) with nothing written.
import { type CoreDatabase, typed } from "@composable-os/db";
import type { RecordPointSpec } from "@composable-os/sdk";
import { type Compilable, type CompiledQuery, type Kysely, sql } from "kysely";
import { ConflictError, NotFoundError } from "../errors.ts";
import { getObject, listObjects } from "../fields/index.ts";
import type { FieldDefinition, ObjectDefinition } from "../fields/types.ts";
import { newId } from "../ids.ts";
import { viewColumnOf } from "../records/columns.ts";
import { loadGeneralSettings } from "../settings.ts";
import { paperCopyAddress } from "./copy.ts";

type Db = Kysely<CoreDatabase>;

/** A record point as the registry holds it: the declaring object and its declaration. */
export interface RecordPoint {
  object: ObjectDefinition;
  point: string;
  label: string;
  spec: RecordPointSpec;
}

/** The record point an object declares, or null. */
export function recordPointOf(objectName: string): RecordPoint | null {
  const object = getObject(objectName);
  const declared = object?.agreements;
  if (!object || !declared?.record) return null;
  return { object, point: declared.point, label: declared.label, spec: declared.record };
}

/** The names of every point asked for a record: never "due" for a person (My agreements). */
export function recordPointNames(): Set<string> {
  const names = new Set<string>();
  for (const object of listObjects()) {
    if (object.agreements?.record) names.add(object.agreements.point);
  }
  return names;
}

// --- What is shown -------------------------------------------------------------------------------

/** One value as shown: the field, its label, the stored value and, for a choice, its words. */
export interface ShownValue {
  name: string;
  label: string;
  /** The field's type (text, currency, datetime, …): how the value reads. */
  type: string;
  value: string | number | boolean | null;
  text?: string;
}

/** What one record point shows of one record: the snapshot, kept with the acceptance. */
export interface Snapshot {
  point: string;
  object: string;
  record: string;
  /** What the point is (Approving a variation), and the record's title. */
  label: string;
  title: string | null;
  /** The business's currency, in which every price shown is. */
  currency: string;
  fields: ShownValue[];
  from: { relation: string; label: string; fields: ShownValue[] }[];
  lists: {
    name: string;
    label: string;
    items: { id: string; fields: ShownValue[] }[];
    /** With `total`: the sum in minor units, or null when a record has no price. */
    total?: { currency: string; minor: number | null };
  }[];
}

function fieldOf(object: ObjectDefinition, name: string): FieldDefinition {
  const field = object.fields.find((f) => f.name === name);
  const column = field ? viewColumnOf(field) : null;
  if (!field || !column) {
    throw new ConflictError(`${object.name} has no field ${name} to show`, {
      rule: "record_point_invalid",
    });
  }
  return field;
}

const column = (field: FieldDefinition) => viewColumnOf(field) as string;

function shown(field: FieldDefinition, raw: unknown): ShownValue {
  const value =
    raw === null || raw === undefined
      ? null
      : typeof raw === "number" || typeof raw === "boolean"
        ? raw
        : String(raw);
  const choice = field.options?.choices?.find((c) => c.value === value);
  return {
    name: field.name,
    label: field.label,
    type: field.fieldType ?? String(field.type),
    value,
    ...(choice ? { text: choice.label } : {}),
  };
}

/** A relation's target object. */
function targetOf(object: ObjectDefinition, relation: string): ObjectDefinition {
  const field = fieldOf(object, relation);
  const target = typeof field.options?.to === "string" ? getObject(field.options.to) : undefined;
  if (!target) {
    throw new ConflictError(`${object.name}.${relation} names no object`, {
      rule: "record_point_invalid",
    });
  }
  return target;
}

/** Reads one live record's view row (out of the Trash), or null. */
async function viewRow(
  db: Db,
  object: ObjectDefinition,
  id: string,
): Promise<Record<string, unknown> | null> {
  const { rows } = await sql<Record<string, unknown>>`SELECT * FROM ${sql.table(
    object.source,
  )} WHERE id = ${id}`.execute(db);
  return rows[0] ?? null;
}

/** A list's state field, when the list names states. */
function stateFieldOf(object: ObjectDefinition): FieldDefinition | null {
  const name = object.states?.field;
  return name ? fieldOf(object, name) : null;
}

/** One record's own line amount, in minor units, as Jobs' unbilled reads it (rounded once). */
function amountMinor(quantity: unknown, price: unknown, digits: number): number | null {
  if (price === null || price === undefined || price === "") return null;
  const q = Number(quantity ?? 0);
  const p = Number(price);
  if (!Number.isFinite(q) || !Number.isFinite(p)) return null;
  return Math.round(Number((q * p * 10 ** digits).toFixed(6)));
}

const DIGITS: Record<string, number> = { JPY: 0, KRW: 0, VND: 0, CLP: 0, ISK: 0, UGX: 0 };

/** What a record point shows of one record, read now, with the values the batch rechecks. */
export interface Read {
  snapshot: Snapshot;
  fingerprint: string;
  row: Record<string, unknown>;
  /** The record's customer (the Person), or null. */
  customerId: string | null;
  /** The checks the accepting batch makes: each covered value as read, by view and id. */
  checks: { source: string; id: string; columns: [string, unknown][] }[];
  /** Each list's records as read, to check that no record was added or taken away. */
  sets: { source: string; via: string; id: string; state?: [string, string[]]; count: number }[];
}

/** Reads what `rp` shows of record `id`, or throws not found when it is gone. */
export async function readShown(db: Db, rp: RecordPoint, id: string): Promise<Read> {
  const { object, spec } = rp;
  const row = await viewRow(db, object, id);
  if (!row) throw new NotFoundError(object.name, id);
  const checks: Read["checks"] = [];
  const own = spec.shows.fields.map((name) => {
    const field = fieldOf(object, name);
    return { field, value: row[column(field)] };
  });
  checks.push({ source: object.source, id, columns: own.map((o) => [column(o.field), o.value]) });

  const from: Snapshot["from"] = [];
  for (const declared of spec.shows.from ?? []) {
    const relation = fieldOf(object, declared.relation);
    const target = targetOf(object, declared.relation);
    const otherId = row[column(relation)];
    const other = typeof otherId === "string" ? await viewRow(db, target, otherId) : null;
    const fields = declared.fields.map((name) => {
      const field = fieldOf(target, name);
      return { field, value: other ? other[column(field)] : null };
    });
    if (other && typeof otherId === "string") {
      checks.push({
        source: target.source,
        id: otherId,
        columns: fields.map((f) => [column(f.field), f.value]),
      });
    }
    from.push({
      relation: declared.relation,
      label: relation.label,
      fields: fields.map((f) => shown(f.field, f.value)),
    });
  }

  const settings = await loadGeneralSettings(db);
  const currency = settings.baseCurrency;
  const sets: Read["sets"] = [];
  const lists: Snapshot["lists"] = [];
  for (const list of spec.shows.lists ?? []) {
    const child = getObject(list.object);
    if (!child) throw new NotFoundError("object", list.object);
    const via = column(fieldOf(child, list.via));
    const stateField = list.states ? stateFieldOf(child) : null;
    const fields = list.fields.map((name) => fieldOf(child, name));
    const states = list.states ? [...list.states] : null;
    const { rows } = await sql<Record<string, unknown>>`SELECT * FROM ${sql.table(child.source)}
      WHERE ${sql.ref(via)} = ${id}
      ${stateField && states ? sql`AND ${sql.ref(column(stateField))} IN (${sql.join(states)})` : sql``}
      ORDER BY created_at, id LIMIT 200`.execute(db);
    sets.push({
      source: child.source,
      via,
      id,
      ...(stateField && states
        ? { state: [column(stateField), states] as [string, string[]] }
        : {}),
      count: rows.length,
    });
    const items = rows.map((r) => {
      checks.push({
        source: child.source,
        id: String(r.id),
        // Its state too: a record replaced by a corrected copy (the old one voided, the new one
        // in its place) keeps the count, so the state is what tells the batch it changed.
        columns: [
          ...fields.map((f) => [column(f), r[column(f)]] as [string, unknown]),
          [via, id],
          ...(stateField && states
            ? [[column(stateField), r[column(stateField)]] as [string, unknown]]
            : []),
        ],
      });
      return { id: String(r.id), fields: fields.map((f) => shown(f, r[column(f)])) };
    });
    let total: { currency: string; minor: number | null } | undefined;
    if (list.total) {
      const quantity = column(fieldOf(child, list.total.quantity));
      const price = column(fieldOf(child, list.total.price));
      const digits = DIGITS[currency] ?? 2;
      let sum: number | null = 0;
      for (const r of rows) {
        const amount = amountMinor(r[quantity], r[price], digits);
        sum = amount === null || sum === null ? null : sum + amount;
      }
      total = { currency, minor: sum };
    }
    lists.push({
      name: list.name,
      label: child.plural ?? child.label,
      items,
      ...(total ? { total } : {}),
    });
  }

  const titleField = object.titleField
    ? object.fields.find((f) => f.name === object.titleField)
    : undefined;
  const title = titleField ? row[column(titleField)] : null;
  const snapshot: Snapshot = {
    point: rp.point,
    object: object.name,
    record: id,
    label: rp.label,
    title: typeof title === "string" ? title : null,
    currency,
    fields: own.map((o) => shown(o.field, o.value)),
    from,
    lists,
  };
  return {
    snapshot,
    fingerprint: await fingerprintOf(snapshot),
    row,
    customerId: await customerOf(db, rp, row),
    checks,
    sets,
  };
}

/** JSON with every object's keys in order: the same snapshot always reads the same. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
}

/** SHA-256 of the snapshot's canonical JSON, in hex. */
export async function fingerprintOf(snapshot: Snapshot): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(canonicalJson(snapshot)),
  );
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** The record's customer: its relation to person, here or one step through a relation. */
async function customerOf(
  db: Db,
  rp: RecordPoint,
  row: Record<string, unknown>,
): Promise<string | null> {
  const [first, second] = rp.spec.customer.split(".") as [string, string | undefined];
  const value = row[column(fieldOf(rp.object, first))];
  if (typeof value !== "string" || !value) return null;
  if (second === undefined) return value;
  const target = targetOf(rp.object, first);
  const other = await viewRow(db, target, value);
  const customer = other?.[column(fieldOf(target, second))];
  return typeof customer === "string" && customer ? customer : null;
}

/** The record's state, when it declares states. */
export function stateOf(rp: RecordPoint, row: Record<string, unknown>): string | null {
  const field = stateFieldOf(rp.object);
  const value = field ? row[column(field)] : null;
  return typeof value === "string" ? value : null;
}

/** When the record's `accept.at` fact was set (a job signed off), or null. */
export function acceptedAtOf(rp: RecordPoint, row: Record<string, unknown>): string | null {
  const value = row[column(fieldOf(rp.object, rp.spec.accept.at))];
  return typeof value === "string" && value ? value : null;
}

// --- Whether it may be asked --------------------------------------------------------------------

/** The Person's name as the business has it. */
export async function personName(db: Db, personId: string): Promise<string | null> {
  const row = await db
    .selectFrom("core_person")
    .select("display_name")
    .where("id", "=", personId)
    .where("deleted_at", "is", null)
    .executeTakeFirst();
  return row?.display_name ?? null;
}

/** The business's wording at the point: the first live document attached, as in effect now. */
export async function wordingAt(
  db: Db,
  point: string,
): Promise<{
  documentId: string;
  versionId: string;
  number: number;
  how: "typed" | "drawn";
} | null> {
  const row = await db
    .selectFrom("core_agreement_point as p")
    .innerJoin("core_agreement_document as d", "d.id", "p.document_id")
    .innerJoin("core_agreement_version as v", "v.id", "d.current_version_id")
    .select(["d.id as documentId", "v.id as versionId", "v.number", "v.how"])
    .where("p.point", "=", point)
    .where("d.state", "=", "live")
    .orderBy("p.attached_at")
    .orderBy("d.id")
    .executeTakeFirst();
  return row
    ? {
        documentId: row.documentId,
        versionId: row.versionId,
        number: row.number,
        how: row.how as "typed" | "drawn",
      }
    : null;
}

/** Why a record cannot be asked now, as each path refuses it (the same codes everywhere). */
export async function askable(
  db: Db,
  rp: RecordPoint,
  read: Read,
  options: { wording: boolean },
): Promise<{ customerId: string; email: string; customerName: string }> {
  const state = stateOf(rp, read.row);
  if (rp.spec.while && (state === null || !rp.spec.while.includes(state))) {
    throw new ConflictError(
      `This ${rp.object.label.toLowerCase()} is not waiting for a decision.`,
      {
        rule: "not_waiting",
      },
    );
  }
  if (!rp.spec.while && acceptedAtOf(rp, read.row)) {
    throw new ConflictError(`This ${rp.object.label.toLowerCase()} was accepted already.`, {
      rule: "already_accepted",
    });
  }
  if (!read.customerId) {
    throw new ConflictError("It has no customer to ask.", { rule: "no_customer" });
  }
  const customerName = await personName(db, read.customerId);
  if (!customerName) throw new ConflictError("It has no customer to ask.", { rule: "no_customer" });
  const email = await paperCopyAddress(db, read.customerId);
  if (!email) {
    throw new ConflictError(
      "The customer has no email address for their copy. The office adds one first.",
      { rule: "no_address" },
    );
  }
  if (options.wording && !(await wordingAt(db, rp.point))) {
    throw new ConflictError(
      `The business has not published its wording for "${rp.label}" yet: attach a document at ` +
        `the ${rp.point} point first.`,
      { rule: "no_wording", point: rp.point },
    );
  }
  return { customerId: read.customerId, email, customerName };
}

// --- The accepting batch -------------------------------------------------------------------------

export interface AcceptanceInput {
  rp: RecordPoint;
  read: Read;
  decision: "accepted" | "declined";
  by: "self" | "customer" | "present" | "office";
  channel: "handover" | "link" | "account" | "office";
  how: "typed" | "drawn" | "office";
  personId: string;
  email: string;
  wording: { documentId: string; versionId: string } | null;
  typedName?: string | null;
  signature?: unknown;
  note?: string | null;
  handoverId?: string | null;
  startedBy?: string | null;
  recordedBy?: string | null;
  /** The office's record: the staff member's name, for the record's `name` field. */
  recordedByName?: string | null;
  accountId?: string | null;
  now: string;
}

/** The value a record's effect sets, by the registry's field names. */
export function effectValues(input: AcceptanceInput): Record<string, unknown> {
  const effect = input.decision === "accepted" ? input.rp.spec.accept : input.rp.spec.decline;
  if (!effect) {
    throw new ConflictError("There is nothing to decline here.", { rule: "no_decline" });
  }
  return {
    ...(effect.state ? { [input.rp.object.states?.field ?? "state"]: effect.state } : {}),
    [effect.at]: input.now,
    ...(effect.by ? { [effect.by]: input.channel === "office" ? "office" : "customer" } : {}),
    ...(effect.note && input.note ? { [effect.note]: input.note } : {}),
    ...(effect.name && input.recordedByName ? { [effect.name]: input.recordedByName } : {}),
  };
}

/**
 * The acceptance's own statements, first in its batch: the acceptance, inserted only where every
 * covered value is still the one read, and the guard that fails the batch when it was not.
 */
export function acceptanceStatements(
  db: Db,
  input: AcceptanceInput,
): {
  id: string;
  statements: (Compilable | CompiledQuery)[];
} {
  const id = newId("recordAcceptance");
  const values = [
    id,
    input.rp.object.name,
    input.read.snapshot.record,
    input.rp.point,
    input.decision,
    input.read.fingerprint,
    // A SELECT list gives Postgres no column to infer a type from: the jsonb and the instant say.
    typed(db, canonicalJson(input.read.snapshot), "jsonb"),
    input.wording?.documentId ?? null,
    input.wording?.versionId ?? null,
    input.personId,
    input.by,
    input.how,
    input.channel,
    input.typedName ?? null,
    typed(
      db,
      input.signature === undefined || input.signature === null
        ? null
        : JSON.stringify(input.signature),
      "jsonb",
    ),
    input.note ?? null,
    input.handoverId ?? null,
    input.startedBy ?? null,
    input.recordedBy ?? null,
    input.accountId ?? null,
    input.email,
    typed(db, input.now, "timestamptz"),
  ];
  const conditions = [
    ...input.read.checks.map(
      (check) =>
        sql`EXISTS (SELECT 1 FROM ${sql.table(check.source)} r WHERE r.id = ${check.id}${sql.join(
          check.columns.map(
            ([c, v]) => sql` AND r.${sql.ref(c)} IS NOT DISTINCT FROM ${v as string}`,
          ),
          sql``,
        )})`,
    ),
    ...input.read.sets.map(
      (set) =>
        sql`(SELECT count(*) FROM ${sql.table(set.source)} r WHERE r.${sql.ref(set.via)} = ${set.id}${
          set.state ? sql` AND r.${sql.ref(set.state[0])} IN (${sql.join(set.state[1])})` : sql``
        }) = ${set.count}`,
    ),
  ];
  const insert = sql`INSERT INTO core_record_acceptance (id, object, record_id, point, decision,
      fingerprint, snapshot, document_id, version_id, person_id, by, how, channel, typed_name,
      signature, note, handover_id, started_by, recorded_by, account_id, email, accepted_at)
    SELECT ${sql.join(values.map((v) => sql`${v}`))}
    WHERE ${sql.join(conditions, sql` AND `)}`;
  return {
    id,
    statements: [
      insert.compile(db),
      sql`INSERT INTO core_record_accept_guard (acceptance_id) VALUES (${id})`.compile(db),
      sql`DELETE FROM core_record_accept_guard WHERE acceptance_id = ${id}`.compile(db),
    ],
  };
}

/** The acceptances of one record, newest first (the staff's read). */
export async function acceptancesOfRecord(db: Db, object: string, recordId: string) {
  return db
    .selectFrom("core_record_acceptance")
    .selectAll()
    .where("object", "=", object)
    .where("record_id", "=", recordId)
    .orderBy("accepted_at", "desc")
    .orderBy("id", "desc")
    .execute();
}
