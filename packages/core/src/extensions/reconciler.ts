// The schema reconciler (ADR 0024): turns an extension's declared objects and fields into an
// ordered DDL plan over x_* tables plus the regenerated rec_* views, which can be dry-run
// (`extension.check`) and is applied atomically in one batch with the state rows.
//
// Rules:
// - Additive changes (new objects, new fields) apply directly.
// - Renames need `renamedFrom`; without it a missing field is a removal.
// - Removals hide the field or object (data kept); dropping it is a separate, explicit call
//   (`planDropHidden`) once it has been hidden for 30 days.
// - Type changes are allowed only where lossless (LOSSLESS_TYPE_CHANGES); others are refused
//   with a suggestion.
// - It never touches core_* tables' schema. (Renaming an object re-points the object type of
//   its tags, links and search entries: data, not schema.)
import type { CoreDatabase } from "@composable-os/db";
import { queryReaderGrantsHere } from "@composable-os/db/query-reader";
import {
  type ExtensionManifest,
  type FieldManifest,
  type FieldTypeName,
  foldCode,
  isLosslessChange,
  isRestrictedField,
  type ObjectManifest,
} from "@composable-os/sdk";
import { CompiledQuery, type Kysely, sql } from "kysely";
import { createHoldTriggers, dropHoldTriggers, type HoldTables } from "../agreements/hold-sql.ts";
import { dropAllowanceStatements, termsSyncStatements } from "../allowance/index.ts";
import { releaseAllClaimsStatements } from "../capacity/claimants.ts";
import { backfillCounters, dropCapacityStatements } from "../capacity/records.ts";
import { FIELD_TYPE_REGISTRY } from "../fields/field-types.ts";
import { getObject } from "../fields/index.ts";
import type { ObjectSignal } from "../fields/types.ts";
import {
  type AgreeSide,
  type AgreeTables,
  agreeClashQuery,
  agreeIndexColumns,
  createAgreeTriggers,
  dropAgreeTriggers,
  type Presence,
} from "../locations/sql.ts";
import {
  createOccupiesTriggers,
  dropOccupiesTriggers,
  dropClaims as dropThingClaims,
  type OccupiesTables,
  occupiesIndexColumns,
  resyncClaims as resyncThingClaims,
  type ThingClashRow,
  clashQuery as thingClashQuery,
} from "../occupies/sql.ts";
import { partiesCarries } from "../records/parties.ts";
import { dropRecurringStatements } from "../recurring/bookkeeping.ts";
import { loadGeneralSettings, ORG_TIMEZONE_SETTING } from "../settings.ts";
import {
  type ClashRow,
  clashQuery,
  createStaffedTriggers,
  dropClaims,
  dropStaffedTriggers,
  resyncClaims,
  type StaffedTables,
  syncTimes,
} from "../staffing/sql.ts";
import { backfillStockCounters } from "../stock/index.ts";
import { orgReader, visibleSource, visibleTable } from "../visibility/index.ts";
import {
  columnName,
  fitName,
  ident,
  isCoreTarget,
  objectTable,
  objectView,
  registryFieldName,
  sideTable,
  splitObjectName,
} from "./naming.ts";
import {
  buildViews,
  type FieldState,
  loadSchemaState,
  type ObjectState,
  type SchemaState,
} from "./schema.ts";
import { seedStatements } from "./seed.ts";

export const HIDDEN_RETENTION_DAYS = 30;

export type SchemaChangeKind =
  | "create_object"
  | "rename_object"
  | "hide_object"
  | "restore_object"
  | "update_object"
  | "add_field"
  | "rename_field"
  | "hide_field"
  | "restore_field"
  | "update_field"
  | "change_type"
  | "drop_field"
  | "drop_object"
  | "add_index"
  | "drop_index"
  | "seed_records"
  | "skip_claims"
  | "fill_main_location"
  | "carry_parties";

export interface SchemaChange {
  kind: SchemaChangeKind;
  object: string;
  field?: string;
  from?: string;
  detail?: string;
}

export interface ReconcileIssue {
  code:
    | "lossy_type_change"
    | "rename_conflict"
    | "hidden_conflict"
    | "unknown_target"
    | "formula"
    | "foreign_object"
    | "seed"
    | "unique_conflict"
    | "code_word_conflict"
    | "unique_fold_rows"
    | "claims_conflict"
    | "grants_conflict"
    | "staffed_conflict"
    | "occupies_conflict"
    | "agree_conflict"
    | "stock_change"
    | "restricted_change"
    | "parties_carry";
  path: string;
  message: string;
  suggestion?: string;
}

export interface ReconcilePlan {
  extension: string;
  /** The schema DDL, in order (drop views → tables and columns → create views). For display. */
  ddl: string[];
  /** Everything to run in one batch: DDL and state-row writes. */
  statements: CompiledQuery[];
  changes: SchemaChange[];
  /** Refusals. A plan with issues must not be applied. */
  issues: ReconcileIssue[];
  /** The schema state after the plan. */
  next: SchemaState;
  /**
   * The located columns this plan fills with the main location (ADR 0911): `added` when the
   * column is new in this plan (every row is filled), else a field newly declared located (its
   * empty rows are).
   */
  locationFills?: LocationFill[];
}

/** A located column a plan fills with the main location (ADR 0911). */
export interface LocationFill {
  object: string;
  field: string;
  table: string;
  column: string;
  added: boolean;
}

/**
 * The journey signals `manifest` declares on its object `local` (stage 53, ADR 0802), with their
 * ids and Person fields resolved, for the object's definition. Only a shipped extension's reach
 * here: the check refuses them in a runtime one (install.ts).
 */
function objectSignals(manifest: ExtensionManifest, local: string): { signals?: ObjectSignal[] } {
  const object = manifest.objects[local];
  const signals = Object.entries(manifest.journeySignals ?? {})
    .filter(([, signal]) => signal.object === local)
    .map(([name, signal]) => ({
      id: `${manifest.id}.${name}`,
      person: signal.person ?? object?.customer?.field ?? "",
      ...(signal.enters ? { enters: [...signal.enters] } : {}),
      ...(signal.from ? { from: [...signal.from] } : {}),
      ...(signal.created === false ? { created: false } : {}),
      ...(signal.counted ? { counted: true } : {}),
      ...(signal.leaves ? { leaves: [...signal.leaves] } : {}),
      ...(signal.day ? { day: signal.day } : {}),
    }));
  return signals.length ? { signals } : {};
}

function clone(state: SchemaState): SchemaState {
  return structuredClone(state);
}

/**
 * A field's column type on Postgres (stage 67, decision 9): a flag `boolean`, a date `date`, a
 * date and time `timestamptz`, JSON (a document, a list of choices, a relation to many) `jsonb`,
 * a number `double precision` as SQLite's REAL, and text compared by bytes (`COLLATE "C"`), as on
 * SQLite.
 */
export function postgresColumnType(type: FieldTypeName, many = false): string {
  const storage = FIELD_TYPE_REGISTRY[type].storage;
  if (!storage) throw new Error(`${type} fields have no column`);
  if (type === "boolean") return "boolean";
  if (type === "date") return "date";
  if (type === "datetime") return "timestamptz";
  if (FIELD_TYPE_REGISTRY[type].filterType({ type } as FieldManifest) === "json") return "jsonb";
  if (type === "multiSelect" || (type === "relation" && many)) return "jsonb";
  if (storage === "REAL") return "double precision";
  if (storage === "INTEGER") return "bigint";
  return 'text COLLATE "C"';
}

function columnDdl(name: string, spec: FieldManifest): string {
  const storage = FIELD_TYPE_REGISTRY[spec.type].storage;
  if (!storage) throw new Error(`${spec.type} fields have no column`);
  return `${ident(name)} ${postgresColumnType(spec.type, spec.many === true)}`;
}

/** The columns every extension object's table starts with (ADR 0024), for SQLite or Postgres. */
function objectTableColumns(): string {
  return 'id text COLLATE "C" PRIMARY KEY NOT NULL, created_at timestamptz NOT NULL, updated_at timestamptz NOT NULL, created_by text COLLATE "C", updated_by text COLLATE "C", deleted_at timestamptz, deleted_by text COLLATE "C"';
}

/** The longest name Postgres keeps (NAMEDATALEN - 1); a longer one is cut, silently. */
const POSTGRES_NAME_MAX = 63;

/**
 * An index's name as the database keeps it: on Postgres a name past 63 bytes is fitted (cut and
 * ended with a hash, as `fitName` does), so the name the reconciler compares with the catalogue is
 * the one Postgres stores, and a reconcile run twice finds its indexes. Unchanged on SQLite.
 */
function indexName(name: string): string {
  if (name.length <= POSTGRES_NAME_MAX) return name;
  let hash = 0x811c9dc5;
  for (let i = 0; i < name.length; i += 1) {
    hash ^= name.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return ident(`${name.slice(0, POSTGRES_NAME_MAX - 9)}_${hash.toString(16).padStart(8, "0")}`);
}

/**
 * A state field's column defaults to the initial state (ADR 0425), so a column added to an object
 * that already has records is never empty. Other columns have no default.
 */
function stateDefault(object: ObjectManifest | undefined, field: string): string {
  const states = object?.states;
  return states?.field === field ? ` DEFAULT '${states.initial.replace(/'/g, "''")}'` : "";
}

/** The definition stored for a field (without volatile keys). */
function storedDefinition(field: FieldManifest): FieldManifest {
  const { renamedFrom: _renamed, ...rest } = field;
  return rest;
}

function sameDefinition(a: FieldManifest, b: FieldManifest): boolean {
  const { resultType: _a, ...left } = a as FieldManifest & { resultType?: string };
  const { resultType: _b, ...right } = b as FieldManifest & { resultType?: string };
  return JSON.stringify(left) === JSON.stringify(right);
}

/**
 * Whether a field has a column of its own: not a formula (computed in the view) and not a
 * restricted field, whose value the host keeps in core_restricted_value (ADR 0811).
 */
function hasColumn(field: FieldManifest): boolean {
  return field.type !== "formula" && !isRestrictedField(field);
}

function sameStorage(a: FieldTypeName, b: FieldTypeName): boolean {
  return FIELD_TYPE_REGISTRY[a].storage === FIELD_TYPE_REGISTRY[b].storage;
}

const raw = (text: string) => CompiledQuery.raw(text);

/**
 * `(…)` of the text values of a JSON array bound as one `?` (the statement is raw: the handle
 * numbers its `?`), for an `IN`: SQLite's `json_each`, Postgres's `jsonb_array_elements_text`.
 */
const jsonIds = () => "(SELECT v FROM jsonb_array_elements_text(CAST(? AS jsonb)) AS v)";

/**
 * Plans reconciling `manifest` against the current state. Pure apart from reading state; nothing
 * is written. Apply with `applyPlan` (or queue `plan.statements` in an operation's batch).
 */
export async function planReconcile(
  db: Kysely<CoreDatabase>,
  manifest: ExtensionManifest,
  options: {
    now: string;
    /**
     * The schema state to plan from, when another plan earlier in the same batch changes it (a
     * pack installed, then the extensions whose parts wait for it: stage 78 step 5). Default: the
     * database's.
     */
    current?: SchemaState;
  },
): Promise<ReconcilePlan> {
  const { timezone } = await loadGeneralSettings(db);
  const current = options.current ?? (await loadSchemaState(db));
  const plan = planFromState(db, current, manifest, options.now, timezone);
  plan.issues.push(...(await dataIssues(db, current, plan.next, manifest.id, options.now, plan)));
  // A pack's data step (ADR 1141): a retired object's records become parties, in this batch,
  // counted here so the dry run (extension.check) says how many first.
  const parties = await partiesCarries(db as Kysely<unknown>, manifest, current);
  for (const problem of parties.problems) plan.issues.push({ code: "parties_carry", ...problem });
  for (const carry of parties.carries) {
    plan.statements.push(carry.statement);
    plan.changes.push({
      kind: "carry_parties",
      object: carry.object,
      from: carry.from,
      detail: `${carry.count} ${carry.from} record${carry.count === 1 ? "" : "s"} carried onto ${carry.object}'s parties`,
    });
  }
  plan.changes.push(...(await locationFillNotices(db, plan)));
  // Promo code words already there, before their unique index is built (ADR 0940, review of PR
  // #459 F4): folded in place first; two that fold to one word stop the plan, naming them.
  const words = await codeWordData(db, current, plan.next, manifest.id);
  plan.issues.push(...words.issues);
  plan.statements.unshift(...words.statements);
  // A uniqueness rule that starts folding (ADR 0864, the review of PR #502): the records already
  // there folded in place first, so the stored values are what the host keeps from then on.
  const folds = await uniqueFoldData(db, current, plan.next, manifest.id);
  plan.issues.push(...folds.issues);
  plan.statements.unshift(...folds.statements);
  return plan;
}

/** The most records whose folded text needs more than SQLite's fold a reconcile may report. */
const FOLD_REPORT_IDS = 5;

/**
 * The stored text of every folded rule whose index is about to be built (a rule gaining `fold`),
 * folded in place in one UPDATE per column, in the Trash too: trimmed and upper case, a value of
 * spaces alone emptied. SQLite's `trim` and `upper` fold exactly as the host does
 * (`foldUniqueText`) for printable ASCII; a value with any other character (a letter outside A-Z,
 * a tab, an invisible character) is not folded by SQL, and the plan is refused with how many there
 * are and how to fold them first, in pages, so no reconcile ever leaves a value unfolded. One
 * statement per column whatever the size of the table.
 */
async function uniqueFoldData(
  db: Kysely<CoreDatabase>,
  current: SchemaState,
  next: SchemaState,
  ext: string,
): Promise<{ issues: ReconcileIssue[]; statements: CompiledQuery[] }> {
  const issues: ReconcileIssue[] = [];
  const statements: CompiledQuery[] = [];
  for (const object of next.objects) {
    if (object.extensionId !== ext || object.status !== "active") continue;
    const before = current.objects.find(
      (o) => o.name === object.name && o.tableName === object.tableName && o.status === "active",
    );
    if (!before) continue; // A new object has no records.
    for (const index of uniqueIndexes(next, object, ext)) {
      const rule = object.definition.unique?.[index.rule];
      if (!rule?.fold) continue;
      if ((current.indexes ?? []).some((i) => i.name === index.name)) continue;
      for (const local of rule.fields) {
        const column = current.fields.find(
          (f) =>
            f.object === object.name &&
            f.extensionId === ext &&
            f.localName === local &&
            f.status === "active" &&
            f.tableName === object.tableName,
        )?.columnName;
        if (!column) continue; // A new field: no record has a value yet.
        const table = sql.table(object.tableName);
        const col = sql.ref(column);
        // Any character outside printable ASCII: SQLite's GLOB class, Postgres's expression.
        const outside = sql`${col} ~ '[^ -~]'`;
        const list = sql`string_agg(id, ', ')`;
        const odd = await sql<{ n: number; ids: string | null }>`
          SELECT count(*) AS n, (SELECT ${list} FROM (SELECT id FROM ${table}
            WHERE ${outside} LIMIT ${FOLD_REPORT_IDS}) AS o) AS ids
          FROM ${table} WHERE ${outside}
        `.execute(db);
        const n = Number(odd.rows[0]?.n ?? 0);
        if (n > 0) {
          issues.push({
            code: "unique_fold_rows",
            path: `objects.${object.localName}.unique.${index.rule}.fold`,
            message: `${object.name}.${local}: ${n} record${n === 1 ? "" : "s"} (${odd.rows[0]?.ids ?? ""}${n > FOLD_REPORT_IDS ? ", ..." : ""}) hold characters the database cannot fold as the host does (a letter outside A-Z, a tab, an invisible character). Write each one's ${local} folded first (foldUniqueText: invisible characters removed, trimmed, upper case) with record.update, a page of records at a time (record.list with a cursor), then install again.`,
          });
          continue;
        }
        statements.push(
          sql`UPDATE ${table} SET ${col} = CASE WHEN trim(${col}) = '' THEN NULL ELSE upper(trim(${col})) END WHERE ${col} IS NOT NULL AND ${col} IS DISTINCT FROM upper(trim(${col}))`.compile(
            db,
          ),
        );
      }
    }
  }
  return { issues, statements };
}

/**
 * The live records' code words of every code-word index about to be built: folded in place (one
 * UPDATE per record not already folded), or, when two would fold to one word, an issue naming them.
 */
async function codeWordData(
  db: Kysely<CoreDatabase>,
  current: SchemaState,
  next: SchemaState,
  ext: string,
): Promise<{ issues: ReconcileIssue[]; statements: CompiledQuery[] }> {
  const issues: ReconcileIssue[] = [];
  const statements: CompiledQuery[] = [];
  for (const object of next.objects) {
    if (object.extensionId !== ext || object.status !== "active") continue;
    const before = current.objects.find(
      (o) => o.name === object.name && o.tableName === object.tableName && o.status === "active",
    );
    if (!before) continue; // A new object has no records.
    for (const index of codeWordIndexes(next, object, ext)) {
      if ((current.indexes ?? []).some((i) => i.name === index.name)) continue;
      const exists = current.fields.some(
        (f) => f.tableName === object.tableName && f.columnName === index.column,
      );
      if (!exists) continue; // A new field: no record has a word yet.
      // Org-wide, through the seam: the installed object's live records, as dataIssues reads them.
      const installed = getObject(object.name);
      const viewColumn = installed?.fields.find((f) => f.column === index.column)?.column;
      if (!installed || !viewColumn) continue;
      // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
      const rows = (await (db as unknown as Kysely<any>)
        .selectFrom(visibleSource(orgReader(db), installed))
        .select(["id", sql.ref(viewColumn).as("word")])
        .where(viewColumn, "is not", null)
        .execute()) as { id: string; word: string }[];
      const byWord = new Map<string, string[]>();
      for (const row of rows) {
        const folded = foldCode(String(row.word));
        byWord.set(folded, [...(byWord.get(folded) ?? []), row.id]);
        if (folded !== row.word) {
          statements.push(
            CompiledQuery.raw(
              `UPDATE ${ident(object.tableName)} SET ${ident(index.column)} = ? WHERE id = ?`,
              [folded === "" ? null : folded, row.id],
            ),
          );
        }
      }
      const clashes = [...byWord].filter(([word, ids]) => word !== "" && ids.length > 1);
      if (clashes.length) {
        issues.push({
          code: "code_word_conflict",
          path: `objects.${object.localName}`,
          message: `${object.name}: live records share a promo code once it is compared without case or spaces, and a code must name one record: ${clashes
            .slice(0, 5)
            .map(([word, ids]) => `${word} (${ids.join(", ")})`)
            .join("; ")}. Change or delete all but one of each first.`,
        });
      }
    }
  }
  return { issues, statements };
}

/** A declared uniqueness rule's partial index (ADR 0502): its name, columns and condition. */
function uniqueIndexes(state: SchemaState, object: ObjectState, ext: string) {
  const out: { rule: number; name: string; columns: string[]; where: string }[] = [];
  (object.definition.unique ?? []).forEach((rule, i) => {
    const columnOf = (local: string) =>
      state.fields.find(
        (f) =>
          f.object === object.name &&
          f.extensionId === ext &&
          f.localName === local &&
          f.status === "active" &&
          f.tableName === object.tableName,
      )?.columnName ?? null;
    const columns = rule.fields.map(columnOf);
    const stateColumn =
      rule.states && object.definition.states ? columnOf(object.definition.states.field) : null;
    if (columns.some((c) => c === null) || (rule.states && !stateColumn)) return;
    const named = (columns as string[]).map((c) => ident(c));
    const filled = named.map((c) => `${c} IS NOT NULL`);
    const states = rule.states
      ? [`${ident(stateColumn as string)} IN (${rule.states.map(sqlString).join(", ")})`]
      : [];
    const where = ["deleted_at IS NULL", ...filled, ...states].join(" AND ");
    // A rule that folds (ADR 0864) is another index: gaining `fold` checks the live records again.
    const hashed = rule.fold ? `${where}|fold` : where;
    // Fitted (naming.ts `fitName`): a name that fits is unchanged, so no index is renamed.
    const name = indexName(
      ident(fitName(`${object.tableName}__${named.join("__")}__u${shortHash(hashed)}`)),
    );
    out.push({ rule: i, name, columns: named, where });
  });
  return out;
}

/**
 * A promo code's word, kept folded by the host (ADR 0940): unique among the object's live records,
 * and the index a code is looked up by. A discount object's own `code` field, and the `word` field
 * of an object some discount of this extension names as its `codes`.
 */
function codeWordIndexes(state: SchemaState, object: ObjectState, ext: string) {
  const locals: string[] = [];
  const own = object.definition.discount?.code;
  if (own) locals.push(own);
  for (const other of state.objects) {
    if (other.extensionId !== ext || other.status !== "active") continue;
    const codes = other.definition.discount?.codes;
    if (codes && codes.object === object.localName && !locals.includes(codes.word)) {
      locals.push(codes.word);
    }
  }
  return locals.flatMap((local) => {
    const column = state.fields.find(
      (f) =>
        f.object === object.name &&
        f.extensionId === ext &&
        f.localName === local &&
        f.status === "active" &&
        f.tableName === object.tableName,
    )?.columnName;
    if (!column) return [];
    const name = indexName(ident(`${object.tableName}__${column}__code`));
    const col = ident(column);
    return [
      {
        name,
        column,
        ddl: `CREATE UNIQUE INDEX IF NOT EXISTS ${name} ON ${ident(object.tableName)} (${col}) WHERE deleted_at IS NULL AND ${col} IS NOT NULL`,
      },
    ];
  });
}

/**
 * Refusals that depend on the records already there (stage 31): a uniqueness rule the live
 * records already break (ADR 0502), and a claims declaration changed while records are in a
 * state it names, before or after (ADR 0501: their claims would be missing or never given back).
 * Each names the records to put right first.
 */
async function dataIssues(
  db: Kysely<CoreDatabase>,
  current: SchemaState,
  next: SchemaState,
  ext: string,
  at: string,
  plan: { changes: SchemaChange[]; locationFills?: LocationFill[] | undefined },
): Promise<ReconcileIssue[]> {
  const issues: ReconcileIssue[] = [];
  const pg = true;
  // Org-wide, through the seam: the installed object's view as the registry has it now.
  const reader = orgReader(db);
  // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
  const anyDb = db as unknown as Kysely<any>;
  for (const object of next.objects) {
    if (object.extensionId !== ext || object.status !== "active") continue;
    const before = current.objects.find(
      (o) => o.name === object.name && o.tableName === object.tableName && o.status === "active",
    );
    const installed = getObject(object.name);
    if (!before || !installed) continue; // A new object has no records.
    const columnOf = (name: string | undefined) =>
      name ? installed.fields.find((f) => f.name === name)?.column : undefined;
    for (const index of uniqueIndexes(next, object, ext)) {
      if ((current.indexes ?? []).some((i) => i.name === index.name)) continue;
      const rule = object.definition.unique?.[index.rule];
      const columns = (rule?.fields ?? []).map(columnOf);
      if (!rule || columns.some((c) => !c)) continue; // A new field: no record has a value yet.
      const stateColumn = rule.states ? columnOf(object.definition.states?.field) : undefined;
      if (rule.states && !stateColumn) continue;
      let query = anyDb
        .selectFrom(visibleSource(reader, installed))
        .select(sql<string>`string_agg(id, ', ')`.as("ids"));
      for (const column of columns) query = query.where(column as string, "is not", null);
      // A value of spaces alone is no value once folded (ADR 0864).
      if (rule.fold) {
        for (const column of columns)
          query = query.where(sql`trim(${sql.ref(column as string)})`, "<>", "");
      }
      if (rule.states && stateColumn) query = query.where(stateColumn, "in", [...rule.states]);
      // A folded rule's text compares as the host will keep it (ADR 0864): trimmed, upper case.
      // SQLite's fold is the host's for what uniqueFoldData lets through (printable ASCII).
      const groups = rule.fold
        ? (columns as string[]).map((c) => sql`upper(trim(${sql.ref(c)}))`)
        : (columns as string[]);
      const clash = (await query
        .groupBy(groups)
        .having(sql`count(*)`, ">", 1)
        .limit(5)
        .execute()) as { ids: string }[];
      if (clash.length) {
        issues.push({
          code: "unique_conflict",
          path: `objects.${object.localName}.unique.${index.rule}`,
          message: `${object.name}: live records already share these values: ${clash.map((r) => r.ids).join("; ")}. Change or delete them first.`,
        });
      }
    }
    // Stock added to or taken from an object that has records (ADR 0680, the review of #370):
    // its counters would keep what they held before (a capacity's places, NULL being unlimited,
    // or units sold with no `sold` row), so on hand would no longer be the ledger's sum and the
    // database could sell without limit. Refused while any record or counter exists.
    if (Boolean(before.definition.stock) !== Boolean(object.definition.stock)) {
      const rows = await sql<{
        n: number;
      }>`SELECT (SELECT count(*) FROM (SELECT 1 FROM ${sql.table(object.tableName)} LIMIT 1)) + (SELECT count(*) FROM (SELECT 1 FROM core_capacity WHERE object_type = ${object.name} LIMIT 1)) AS n`.execute(
        db,
      );
      if (Number(rows.rows[0]?.n ?? 0) > 0) {
        issues.push({
          code: "stock_change",
          path: `objects.${object.localName}.stock`,
          message: object.definition.stock
            ? `${object.name} already has records: stock can only be declared on a new object, whose records start with nothing on hand. Declare a new object for the things you count.`
            : `${object.name} has records with stock: stock cannot be taken off it, or orders being paid would sell with no record in the ledger.`,
        });
      }
    }
    // A shift declaration over records that already put one person on two overlapping shifts
    // (imported data) is refused before its triggers are built, naming them (ADR 0621).
    // Shifts that clash and have both ended are not refused: the claim is not made for the later
    // one, and the plan says which (they happened before anything checked).
    const staffed = staffedTables(next, object, pg);
    if (staffed && staffedColumnsExist(current, staffed)) {
      const seconds = Math.floor(Date.parse(at) / 1000);
      const clash = await sql.raw<ClashRow>(clashQuery(staffed, seconds)).execute(db);
      const named = async (r: ClashRow) =>
        `${await shiftLabel(db, r.object_type, r.record_id, r.starts)} and ${await shiftLabel(db, r.other_object, r.other, r.other_starts)}`;
      const live = clash.rows.filter((r) => Math.max(r.ends, r.other_ends) > seconds);
      if (live.length) {
        const names = await Promise.all(live.map(named));
        issues.push({
          code: "staffed_conflict",
          path: `objects.${object.localName}.staffed`,
          message: `${object.name}: these shifts put one person on two at once: ${names.join("; ")}. Change their person or time first.`,
        });
      } else if (clash.rows.length) {
        const names = await Promise.all(clash.rows.map(named));
        const total = Number(clash.rows[0]?.total ?? clash.rows.length);
        plan.changes.push({
          kind: "skip_claims",
          object: object.name,
          detail: `${total} past shift(s) overlapped another of their person's and claim no time: ${names.join("; ")}${total > names.length ? "; …" : ""}`,
        });
      }
    }
    // A claim on a thing over records that already share one at once (ADR 0765): refused for
    // records not yet ended, naming them; past ones are reported and claim nothing.
    const occupies = occupiesTables(next, object, pg);
    if (occupies && occupiesColumnsExist(current, occupies)) {
      const seconds = Math.floor(Date.parse(at) / 1000);
      const clash = await sql.raw<ThingClashRow>(thingClashQuery(occupies, seconds)).execute(db);
      const named = async (r: ThingClashRow) =>
        `${await shiftLabel(db, r.object_type, r.record_id, r.starts)} and ${await shiftLabel(db, r.other_object, r.other, r.other_starts)}`;
      const live = clash.rows.filter((r) => Math.max(r.ends, r.other_ends) > seconds);
      if (live.length) {
        const names = await Promise.all(live.map(named));
        issues.push({
          code: "occupies_conflict",
          path: `objects.${object.localName}.occupies`,
          message: `${object.name}: these records take one ${getObject(occupies.holder.object)?.label.toLowerCase() ?? "thing"} at once: ${names.join("; ")}. Change their ${occupies.thing} or time first.`,
        });
      } else if (clash.rows.length) {
        const names = await Promise.all(clash.rows.map(named));
        const total = Number(clash.rows[0]?.total ?? clash.rows.length);
        plan.changes.push({
          kind: "skip_claims",
          object: object.name,
          detail: `${total} past record(s) shared a ${occupies.thing} with another at once and claim it for no time: ${names.join("; ")}${total > names.length ? "; …" : ""}`,
        });
      }
    }
    // Two paths that must agree (ADR 0911) over live records that already name two locations,
    // once the plan's located fields are filled: refused, naming them, before the triggers exist.
    // Read only when the rule, its tables or the plan's fills of them change: otherwise the
    // triggers have held it all along.
    const agree = agreeTables(next, object, pg);
    const present = presence(current, plan.locationFills ?? []);
    if (agree && agreeChanged(agreeTables(current, before, pg), agree, present)) {
      const clash = await sql.raw<{ id: string }>(agreeClashQuery(agree, present)).execute(db);
      if (clash.rows.length) {
        issues.push({
          code: "agree_conflict",
          path: `objects.${object.localName}.agree`,
          message: `${object.name}: these live records name two different locations: ${clash.rows.map((r) => r.id).join(", ")}. Change them first.`,
        });
      }
    }
    // What a plan's subscriptions grant (ADR 0510) cannot be dropped or changed while a
    // subscription still running holds a record of it: its records would stop following it and
    // keep what they give for good. End those first, or keep the declaration.
    const grantsWas = before.definition.sellable?.recurring?.grants;
    const grantsNow = object.definition.sellable?.recurring?.grants;
    const grantKey = (g: typeof grantsWas) =>
      g
        ? JSON.stringify({
            object: g.object.includes(".") ? g.object : `${ext}.${g.object}`,
            states: g.states,
            from: g.from ?? null,
            until: g.until ?? null,
          })
        : null;
    if (grantsWas && grantKey(grantsWas) !== grantKey(grantsNow)) {
      const running = await db
        .selectFrom("core_subscription_grant as g")
        .innerJoin("core_subscription as s", "s.id", "g.subscription_id")
        .select(["s.id", "g.record_id"])
        .where("s.plan_object", "=", object.name)
        .where("s.state", "not in", ["ended", "expired"])
        .limit(10)
        .execute();
      if (running.length) {
        issues.push({
          code: "grants_conflict",
          path: `objects.${object.localName}.sellable.recurring.grants`,
          message: `${object.name}: what its subscriptions grant cannot be dropped or changed while subscriptions still running hold one (${running.map((r) => `${r.id} → ${r.record_id}`).join(", ")}). End them first, or keep the declaration.`,
        });
      }
    }
    const was = before.definition.claims;
    const now = object.definition.claims;
    // A waitlist added or changed holds no record's place (ADR 0520): only what holds and takes
    // places must not change under live records. Its holds are given back if it is dropped.
    const placesOf = (c: typeof was) =>
      c ? JSON.stringify({ on: c.on, held: c.held ?? [], confirmed: c.confirmed ?? [] }) : null;
    if (was?.waitlist && !now?.waitlist) {
      const holds = await anyDb
        .selectFrom("core_capacity_claim")
        .select("id")
        .where("for_type", "=", "waitlist")
        .where("for_id", "=", object.name)
        .where("state", "=", "held")
        .limit(1)
        .execute();
      if (holds.length) {
        issues.push({
          code: "claims_conflict",
          path: `objects.${object.localName}.claims.waitlist`,
          message: `${object.name}: its waitlist holds places for people waiting; it cannot be dropped until they are promoted or the holds are given back (within a minute of nobody waiting).`,
        });
      }
    }
    if (placesOf(was) === placesOf(now)) continue;
    const column = columnOf(object.definition.states?.field ?? before.definition.states?.field);
    const states = [
      ...new Set([
        ...(was?.held ?? []),
        ...(was?.confirmed ?? []),
        ...(now?.held ?? []),
        ...(now?.confirmed ?? []),
      ]),
    ];
    if (!column || !states.length) continue;
    const live = (await anyDb
      .selectFrom(visibleSource(reader, installed))
      .select("id")
      .where(column, "in", states)
      .limit(10)
      .execute()) as { id: string }[];
    if (live.length) {
      issues.push({
        code: "claims_conflict",
        path: `objects.${object.localName}.claims`,
        message: `${object.name}: claims cannot change while records are in a state it names (${states.join(", ")}): ${live.map((r) => r.id).join(", ")}. Move them out of those states first.`,
      });
    }
  }
  return issues;
}

export function planFromState(
  db: Kysely<CoreDatabase>,
  current: SchemaState,
  manifest: ExtensionManifest,
  now: string,
  /** The organisation's zone, for holders' terms written for the first time (ADR 0494). */
  orgZone = "UTC",
): ReconcilePlan {
  const ext = manifest.id;
  const pg = true;
  const next = clone(current);
  const tableDdl: string[] = [];
  const dataStatements: CompiledQuery[] = [];
  const fills: LocationFill[] = [];
  const changes: SchemaChange[] = [];
  const issues: ReconcileIssue[] = [];
  const seedWrites: CompiledQuery[] = [];
  const knownTables = new Set([
    ...current.objects.map((o) => o.tableName),
    ...current.fields.map((f) => f.tableName),
  ]);

  // Objects ---------------------------------------------------------------------------------
  const declaredObjects = new Set<string>();
  for (const [local, object] of Object.entries(manifest.objects)) {
    const name = `${ext}.${local}`;
    declaredObjects.add(name);
    const definition = {
      label: object.label,
      plural: object.plural,
      ...(object.icon ? { icon: object.icon } : {}),
      titleField: object.titleField,
      ...(object.description ? { description: object.description } : {}),
      fieldOrder: Object.keys(object.fields),
      ...(object.navigation ? { navigation: object.navigation } : {}),
      ...(object.place ? { place: object.place } : {}),
      ...(object.indexes?.length ? { indexes: object.indexes } : {}),
      ...(object.timelineLinks?.length ? { timelineLinks: object.timelineLinks } : {}),
      ...(object.live?.length ? { live: object.live } : {}),
      ...(object.stages ? { stages: object.stages } : {}),
      ...(object.capacity ? { capacity: object.capacity } : {}),
      ...(object.sellable ? { sellable: object.sellable } : {}),
      ...(object.stock ? { stock: object.stock } : {}),
      ...(object.stockMoves ? { stockMoves: object.stockMoves } : {}),
      ...(object.allowance ? { allowance: object.allowance } : {}),
      ...(object.discount ? { discount: object.discount } : {}),
      ...(object.agreements ? { agreements: object.agreements } : {}),
      ...(object.healthNotes ? { healthNotes: object.healthNotes } : {}),
      ...(object.states ? { states: object.states } : {}),
      ...objectSignals(manifest, local),
      ...(object.claims ? { claims: object.claims } : {}),
      ...(object.unique?.length ? { unique: object.unique } : {}),
      ...(object.recurring ? { recurring: object.recurring } : {}),
      ...(object.staffed ? { staffed: object.staffed } : {}),
      ...(object.workedOn ? { workedOn: object.workedOn } : {}),
      ...(object.billable ? { billable: object.billable } : {}),
      ...(object.occupies ? { occupies: object.occupies } : {}),
      ...(object.located ? { located: object.located } : {}),
      ...(object.agree?.length ? { agree: object.agree } : {}),
      ...(object.calendarEntry ? { calendarEntry: object.calendarEntry } : {}),
      ...(object.intake ? { intake: object.intake } : {}),
      ...(object.checklists ? { checklists: object.checklists } : {}),
      ...(object.owner ? { owner: object.owner } : {}),
      ...(object.customer ? { customer: object.customer } : {}),
      ...(object.public ? { public: object.public } : {}),
      ...(object.signedIn ? { signedIn: object.signedIn } : {}),
      ...(object.customerVia ? { customerVia: object.customerVia } : {}),
      ...(object.access ? { access: object.access } : {}),
      ...(object.publishable ? { publishable: object.publishable } : {}),
      ...(object.requireOneOf?.length ? { requireOneOf: object.requireOneOf } : {}),
      ...(object.differ?.length ? { differ: object.differ } : {}),
      ...(object.replacedBy ? { replacedBy: object.replacedBy } : {}),
      ...(object.titleDefault ? { titleDefault: object.titleDefault } : {}),
      ...(object.byHand ? { byHand: object.byHand } : {}),
      ...(object.calendar ? { calendar: object.calendar } : {}),
      ...(object.archetype ? { archetype: object.archetype } : {}),
      ...(object.parties ? { parties: { roles: object.parties.roles } } : {}),
    };
    let existing = next.objects.find((o) => o.name === name);
    if (!existing && object.renamedFrom) {
      const oldName = `${ext}.${object.renamedFrom}`;
      const old = next.objects.find((o) => o.name === oldName);
      if (old) {
        const table = objectTable(ext, local);
        if (knownTables.has(table)) {
          issues.push({
            code: "rename_conflict",
            path: `objects.${local}.renamedFrom`,
            message: `Cannot rename ${oldName} to ${name}: table ${table} already exists`,
          });
          continue;
        }
        tableDdl.push(`ALTER TABLE ${ident(old.tableName)} RENAME TO ${table}`);
        for (const table of [
          "core_activity_links",
          "core_task_links",
          "core_record_tags",
          // Parties follow their record's object (ADR 1141).
          "core_party",
          "core_search_docs",
          "core_published_text",
          // Restricted values follow their object's name (ADR 0811).
          "core_restricted_value",
          // And a record's files (ADR 0834, amended 2026-12-16; its trigger lets this through).
          "core_record_file",
        ]) {
          dataStatements.push(
            CompiledQuery.raw(`UPDATE ${table} SET object_type = ? WHERE object_type = ?`, [
              name,
              oldName,
            ]),
          );
        }
        for (const field of next.fields) {
          if (field.object === oldName) {
            field.object = name;
            if (field.tableName === old.tableName) field.tableName = table;
            field.updatedAt = now;
          }
        }
        old.name = name;
        old.localName = local;
        old.tableName = table;
        old.updatedAt = now;
        knownTables.add(table);
        changes.push({ kind: "rename_object", object: name, from: oldName });
        existing = old;
      }
    }
    if (existing) {
      if (existing.status === "hidden") {
        existing.status = "active";
        existing.hiddenAt = null;
        changes.push({ kind: "restore_object", object: name });
      }
      if (JSON.stringify(existing.definition) !== JSON.stringify(definition)) {
        changes.push({ kind: "update_object", object: name });
      }
      existing.definition = definition;
      existing.updatedAt = now;
      continue;
    }
    const table = objectTable(ext, local);
    const columns = Object.entries(object.fields)
      .filter(([, field]) => hasColumn(field))
      .map(([field, spec]) => columnDdl(columnName(field), spec) + stateDefault(object, field));
    tableDdl.push(
      `CREATE TABLE ${table} (${objectTableColumns()}${columns.length ? `, ${columns.join(", ")}` : ""})`,
    );
    knownTables.add(table);
    next.objects.push({
      name,
      extensionId: ext,
      localName: local,
      tableName: table,
      status: "active",
      hiddenAt: null,
      definition,
      createdAt: now,
      updatedAt: now,
    });
    changes.push({ kind: "create_object", object: name });
    // Seed records are inserted once, with the table that holds them (ADR 0100).
    if (object.seed && Object.keys(object.seed).length) {
      const seeded = seedStatements(manifest, local, now);
      for (const issue of seeded.issues) issues.push({ code: "seed", ...issue });
      seedWrites.push(...seeded.statements);
      changes.push({
        kind: "seed_records",
        object: name,
        detail: `${Object.keys(object.seed).length} record(s)`,
      });
    }
    // Its fields are added below with columns already present.
    for (const [field, spec] of Object.entries(object.fields)) {
      next.fields.push({
        extensionId: ext,
        object: name,
        localName: field,
        name: field,
        tableName: table,
        columnName: hasColumn(spec) ? columnName(field) : null,
        type: spec.type,
        definition: storedDefinition(spec),
        status: "active",
        hiddenAt: null,
        createdAt: now,
        updatedAt: now,
      });
      changes.push({ kind: "add_field", object: name, field });
    }
  }
  for (const object of next.objects) {
    if (object.extensionId !== ext || object.status !== "active") continue;
    if (!declaredObjects.has(object.name)) {
      object.status = "hidden";
      object.hiddenAt = now;
      object.updatedAt = now;
      changes.push({
        kind: "hide_object",
        object: object.name,
        detail: `Hidden; its records are kept and can be dropped after ${HIDDEN_RETENTION_DAYS} days`,
      });
    }
  }

  // Fields ----------------------------------------------------------------------------------
  const targets: [string, Record<string, FieldManifest>, string][] = [
    ...Object.entries(manifest.objects).map(
      ([local, o]) =>
        [`${ext}.${local}`, o.fields, `objects.${local}.fields`] as [
          string,
          Record<string, FieldManifest>,
          string,
        ],
    ),
    ...Object.entries(manifest.fields).map(
      ([target, fields]) =>
        [target, fields, `fields.${target}`] as [string, Record<string, FieldManifest>, string],
    ),
  ];
  const declaredFields = new Set<string>();
  for (const [target, fields, basePath] of targets) {
    const own = target.startsWith(`${ext}.`);
    if (!own) {
      if (!isCoreTarget(target)) {
        const parts = splitObjectName(target);
        const exists = next.objects.some((o) => o.name === target && o.status === "active");
        if (!parts || !exists) {
          issues.push({
            code: "unknown_target",
            path: basePath,
            message: `Cannot add fields to ${target}: no such object is installed`,
          });
          continue;
        }
      }
    }
    const table = own
      ? (next.objects.find((o) => o.name === target) as ObjectState).tableName
      : sideTable(ext, target);
    for (const [local, spec] of Object.entries(fields)) {
      const name = registryFieldName(ext, target, local);
      const path = `${basePath}.${local}`;
      declaredFields.add(`${target}|${name}`);
      const mine = (f: FieldState) => f.extensionId === ext && f.object === target;
      let existing = next.fields.find((f) => mine(f) && f.localName === local);
      if (existing && existing.createdAt === now && existing.updatedAt === now && own) {
        // Created with its object above.
        if (changes.some((c) => c.kind === "create_object" && c.object === target)) continue;
      }
      if (!existing && spec.renamedFrom) {
        const old = next.fields.find(
          (f) => mine(f) && f.localName === spec.renamedFrom && f.status === "active",
        );
        if (old) {
          if (old.columnName) {
            const column = columnName(local);
            tableDdl.push(
              `ALTER TABLE ${ident(old.tableName)} RENAME COLUMN ${ident(old.columnName)} TO ${column}`,
            );
            old.columnName = column;
          }
          changes.push({ kind: "rename_field", object: target, field: name, from: old.name });
          // A file field's files follow its name (ADR 0834, amended 2026-12-16).
          if (old.type === "file") {
            dataStatements.push(
              CompiledQuery.raw(
                "UPDATE core_record_file SET field = ? WHERE object_type = ? AND field = ?",
                [name, target, old.name],
              ),
            );
          }
          old.localName = local;
          old.name = name;
          old.updatedAt = now;
          existing = old;
        }
      }
      if (existing) {
        // A value moves between the record's table and the restricted store only by a person's
        // copy (ADR 0811): never by changing the declaration.
        if (isRestrictedField(existing.definition) !== isRestrictedField(spec)) {
          issues.push({
            code: "restricted_change",
            path: `${path}.restricted`,
            message: `${target}.${name} cannot become ${isRestrictedField(spec) ? "restricted" : "unrestricted"}: its values are kept ${isRestrictedField(spec) ? "with the record" : "apart from the record"}`,
            suggestion: "Add a new field instead, and remove this one",
          });
          continue;
        }
        if (existing.status === "hidden") {
          if (
            !sameStorage(existing.type, spec.type) ||
            (existing.type === "formula") !== (spec.type === "formula")
          ) {
            issues.push({
              code: "hidden_conflict",
              path,
              message: `A removed ${existing.type} field named ${local} still holds data on ${target}`,
              suggestion: `Choose another name, or drop the hidden field first (extension.dropHidden)`,
            });
            continue;
          }
          existing.status = "active";
          existing.hiddenAt = null;
          changes.push({ kind: "restore_field", object: target, field: name });
        }
        if (existing.type !== spec.type) {
          const formulaSwap = (existing.type === "formula") !== (spec.type === "formula");
          const manyChange = (existing.definition.many ?? false) !== (spec.many ?? false);
          if (formulaSwap || manyChange || !isLosslessChange(existing.type, spec.type)) {
            issues.push({
              code: "lossy_type_change",
              path: `${path}.type`,
              message: `Changing ${target}.${name} from ${existing.type} to ${spec.type} could lose data`,
              suggestion:
                spec.type === "select" && (existing.type === "text" || existing.type === "longText")
                  ? `Add a new select field with editableOptions, carry the values into it with fieldOptions.carry (a product's setup runs it once per client, as an upgrade entry), keep ${local} internal and readOnly until then, then remove it`
                  : `Add a new ${spec.type} field (e.g. ${local}${spec.type[0]?.toUpperCase()}${spec.type.slice(1)}), copy the values with a tool, then remove ${local}`,
            });
            continue;
          }
          changes.push({
            kind: "change_type",
            object: target,
            field: name,
            detail: `${existing.type} → ${spec.type}`,
          });
          // SQLite keeps both in TEXT; on Postgres a date becoming a date and time is a new column
          // type, each date its midnight UTC (the views are dropped before this and made after).
          const from = existing.columnName
            ? postgresColumnType(existing.type, spec.many === true)
            : null;
          const to = existing.columnName ? postgresColumnType(spec.type, spec.many === true) : null;
          if (from !== to && existing.columnName) {
            const column = ident(existing.columnName);
            const using =
              existing.type === "date" && spec.type === "datetime"
                ? `(CAST(${column} AS timestamp) AT TIME ZONE 'UTC')`
                : `CAST(${column} AS ${(to as string).replace(' COLLATE "C"', "")})`;
            tableDdl.push(
              `ALTER TABLE ${ident(existing.tableName)} ALTER COLUMN ${column} TYPE ${to} USING ${using}`,
            );
          }
          existing.type = spec.type;
        } else if ((existing.definition.many ?? false) !== (spec.many ?? false)) {
          issues.push({
            code: "lossy_type_change",
            path: `${path}.many`,
            message: `Changing ${target}.${name} between one and many could lose data`,
            suggestion: "Add a new relation field instead",
          });
          continue;
        } else if (!sameDefinition(existing.definition, storedDefinition(spec))) {
          changes.push({ kind: "update_field", object: target, field: name });
        }
        existing.definition = storedDefinition(spec);
        existing.updatedAt = now;
        continue;
      }
      // A new field.
      const column = hasColumn(spec) ? columnName(local) : null;
      if (column) {
        if (!own && !knownTables.has(table)) {
          tableDdl.push(`CREATE TABLE ${table} (${'id text COLLATE "C" PRIMARY KEY NOT NULL'})`);
          knownTables.add(table);
        }
        if (next.fields.some((f) => f.tableName === table && f.columnName === column)) {
          issues.push({
            code: "rename_conflict",
            path,
            message: `Column ${column} already exists on ${table}`,
            suggestion: "Choose another field name",
          });
          continue;
        }
        const declaring = own ? manifest.objects[target.slice(ext.length + 1)] : undefined;
        tableDdl.push(
          `ALTER TABLE ${table} ADD COLUMN ${columnDdl(column, spec)}${stateDefault(declaring, local)}`,
        );
        // A time zone added to records that already exist is the deployment's zone, as a new
        // record's is (ADR 0460): no record is left without one, so a required zone never makes
        // an unrelated edit fail. The setting is read in the batch, so it is the zone then. A
        // located record's is its location's (ADR 0911).
        if (spec.type === "timezone" && !spec.default) {
          const at = declaring ? locatedZoneExpr(current, next, target, declaring, table) : null;
          dataStatements.push(
            CompiledQuery.raw(
              `UPDATE ${table} SET ${ident(column)} = COALESCE(${at ? `${at}, ` : ""}(SELECT ${"value #>> '{}'"} FROM core_settings WHERE key = ?), 'UTC') WHERE ${ident(column)} IS NULL`,
              [ORG_TIMEZONE_SETTING],
            ),
          );
        }
        // A located field added to records that already exist is the main location (ADR 0911):
        // every record is at a location from the start, as a new one is while there is one.
        if (declaring?.located?.field === local) {
          dataStatements.push(locationFill(table, column));
          fills.push({ object: target, field: name, table, column, added: true });
        }
      }
      next.fields.push({
        extensionId: ext,
        object: target,
        localName: local,
        name,
        tableName: table,
        columnName: column,
        type: spec.type,
        definition: storedDefinition(spec),
        status: "active",
        hiddenAt: null,
        createdAt: now,
        updatedAt: now,
      });
      changes.push({ kind: "add_field", object: target, field: name });
    }
  }
  // A located declaration new on a field that already held records: its empty ones are the main
  // location (ADR 0911). One statement per object; a field added in this plan is filled above.
  for (const [local, object] of Object.entries(manifest.objects)) {
    const field = object.located?.field;
    if (!field) continue;
    const name = `${ext}.${local}`;
    const was = current.objects.find((o) => o.name === name && o.status === "active");
    const column = current.fields.find(
      (f) => f.object === name && f.extensionId === ext && f.localName === field && f.columnName,
    );
    if (!was || !column?.columnName || was.definition.located?.field === field) continue;
    dataStatements.push(locationFill(column.tableName, column.columnName));
    fills.push({
      object: name,
      field,
      table: column.tableName,
      column: column.columnName,
      added: false,
    });
  }
  for (const field of next.fields) {
    if (field.extensionId !== ext || field.status !== "active") continue;
    if (!declaredFields.has(`${field.object}|${field.name}`)) {
      const objectHidden = next.objects.some(
        (o) => o.name === field.object && o.status === "hidden",
      );
      if (objectHidden) continue;
      field.status = "hidden";
      field.hiddenAt = now;
      field.updatedAt = now;
      changes.push({
        kind: "hide_field",
        object: field.object,
        field: field.name,
        detail: `Hidden; its data is kept and can be dropped after ${HIDDEN_RETENTION_DAYS} days`,
      });
    }
  }

  // Indexes (ADR 0100): the reconciler owns indexes named `<table>__<column>[__<column>…]` on
  // the extension's own tables. Declared ones are created (live rows only), others dropped.
  for (const object of next.objects) {
    if (object.extensionId !== ext || object.status !== "active") continue;
    const wanted = new Map<string, string>();
    for (const fields of object.definition.indexes ?? []) {
      const columns = fields.map((field) => {
        if (field === "createdAt") return "created_at";
        if (field === "updatedAt") return "updated_at";
        const state = next.fields.find(
          (f) => f.object === object.name && f.extensionId === ext && f.localName === field,
        );
        return state?.columnName ?? null;
      });
      if (columns.some((c) => c === null)) continue;
      const name = ident(`${object.tableName}__${columns.join("__")}`);
      wanted.set(
        name,
        `CREATE INDEX IF NOT EXISTS ${name} ON ${ident(object.tableName)} (${columns.join(", ")}) WHERE deleted_at IS NULL`,
      );
    }
    // A slug is unique among the object's live records (stage 28, ADR 0442): the database
    // refuses a second one, whatever wrote it. A deleted record's slug can be taken again.
    for (const field of next.fields) {
      if (
        field.object !== object.name ||
        field.extensionId !== ext ||
        field.status !== "active" ||
        field.type !== "slug" ||
        !field.columnName ||
        field.tableName !== object.tableName
      ) {
        continue;
      }
      const column = ident(field.columnName);
      const name = ident(`${object.tableName}__${column}__unique`);
      wanted.set(
        name,
        `CREATE UNIQUE INDEX IF NOT EXISTS ${name} ON ${ident(object.tableName)} (${column}) WHERE deleted_at IS NULL AND ${column} IS NOT NULL`,
      );
    }
    // Declared uniqueness (stage 31, ADR 0502): no two live records with the same values while
    // in the rule's states. A partial unique index, so the database refuses the second record
    // (or a move back into a counted state), whoever writes it and however many at once. Its
    // name carries a hash of the rule, so a changed rule is a new index.
    for (const index of uniqueIndexes(next, object, ext)) {
      wanted.set(
        index.name,
        `CREATE UNIQUE INDEX IF NOT EXISTS ${index.name} ON ${ident(object.tableName)} (${index.columns.join(", ")}) WHERE ${index.where}`,
      );
    }
    // A promo code's folded word (ADR 0940): one live record per word, looked up by this index.
    for (const index of codeWordIndexes(next, object, ext)) wanted.set(index.name, index.ddl);
    // A shift's person (ADR 0621): its holder's triggers find its shifts by it.
    const staffed = staffedTables(next, object, pg);
    if (staffed) {
      const name = ident(`${object.tableName}__${staffed.who}`);
      wanted.set(
        name,
        `CREATE INDEX IF NOT EXISTS ${name} ON ${ident(object.tableName)} (${ident(staffed.who)}) WHERE deleted_at IS NULL`,
      );
      // Its kind, when the claim reads minutes from it (ADR 0760): the kind's triggers find its
      // shifts by it.
      const kind = staffed.margins?.kind;
      const byKind = kind ? ident(`${object.tableName}__${kind}`) : null;
      if (kind && byKind && byKind !== name) {
        wanted.set(
          byKind,
          `CREATE INDEX IF NOT EXISTS ${byKind} ON ${ident(object.tableName)} (${ident(kind)}) WHERE deleted_at IS NULL`,
        );
      }
      // The record its times follow (ADR 0751): that record's triggers find its shifts by it, in
      // the Trash too (a shift restored keeps its record's times).
      const link = staffed.times?.link;
      const byLink = link ? ident(`${object.tableName}__times_${link}`) : null;
      if (link && byLink) {
        wanted.set(
          byLink,
          `CREATE INDEX IF NOT EXISTS ${byLink} ON ${ident(object.tableName)} (${ident(link)})`,
        );
      }
    }
    // What a claim on a thing is found by (ADR 0765): its thing, and its margins' records.
    const occupies = occupiesTables(next, object, pg);
    for (const column of occupies ? occupiesIndexColumns(occupies) : []) {
      const name = ident(fitName(`${object.tableName}__occupies_${column}`));
      wanted.set(
        name,
        `CREATE INDEX IF NOT EXISTS ${name} ON ${ident(object.tableName)} (${ident(column)}) WHERE deleted_at IS NULL`,
      );
    }
    // What the agree triggers on a room find its classes by (ADR 0911).
    const agree = agreeTables(next, object, pg);
    for (const column of agree ? agreeIndexColumns(agree) : []) {
      const name = ident(fitName(`${object.tableName}__agree_${column}`));
      wanted.set(
        name,
        `CREATE INDEX IF NOT EXISTS ${name} ON ${ident(object.tableName)} (${ident(column)}) WHERE deleted_at IS NULL`,
      );
    }
    // On Postgres a name past 63 bytes is the fitted one (indexName), in the DDL and the compare.
    for (const [name, ddl] of [...wanted]) {
      const fitted = indexName(name);
      if (fitted === name) continue;
      wanted.delete(name);
      wanted.set(fitted, ddl.replace(` ${name} ON `, ` ${fitted} ON `));
    }
    const existing = (current.indexes ?? []).filter(
      (index) => index.table === object.tableName && index.name.startsWith(`${object.tableName}__`),
    );
    for (const index of existing) {
      if (wanted.has(index.name)) continue;
      tableDdl.push(`DROP INDEX IF EXISTS ${ident(index.name)}`);
      changes.push({ kind: "drop_index", object: object.name, detail: index.name });
    }
    for (const [name, ddl] of wanted) {
      if (existing.some((index) => index.name === name)) continue;
      tableDdl.push(ddl);
      changes.push({ kind: "add_index", object: object.name, detail: name });
    }
  }
  // An object hidden keeps its table, but not the index its agree triggers read by (ADR 0911):
  // the triggers go with the declaration.
  for (const object of next.objects) {
    if (object.extensionId !== ext || object.status !== "hidden") continue;
    for (const index of current.indexes ?? []) {
      if (index.table !== object.tableName) continue;
      if (!index.name.startsWith(`${object.tableName}__agree_`)) continue;
      tableDdl.push(`DROP INDEX IF EXISTS ${ident(index.name)}`);
      changes.push({ kind: "drop_index", object: object.name, detail: index.name });
    }
  }

  // The time claim (ADR 0621): the triggers keeping each shift's claim are dropped before the
  // table changes and built again after them, and every claim is derived again from the records.
  // The claim on a thing (ADR 0765) the same way.
  const staffed = staffedPlan(current, next, ext, pg);
  const occupies = occupiesPlan(current, next, ext, now, pg);
  // The agree rules (ADR 0911) the same way: dropped before, built after, the table changes.
  const agree = agreePlan(current, next, ext, pg);
  // The hold on what an acceptance of a record covers (ADR 0753) the same way.
  const hold = holdPlan(current, next, ext, pg);
  const plan = finishPlan(
    db,
    ext,
    current,
    next,
    [
      ...staffed.drops,
      ...occupies.drops,
      ...agree.drops,
      ...hold.drops,
      ...tableDdl,
      ...staffed.creates,
      ...occupies.creates,
      ...agree.creates,
      ...hold.creates,
    ],
    [
      ...dataStatements,
      ...staffed.statements,
      ...occupies.statements,
      ...seedWrites,
      ...capacityBackfill(next, ext, now, pg),
      ...allowanceBackfill(next, ext, orgZone, now),
      ...titleBackfill(next, ext),
      ...exceptionCleanup(next, ext),
      ...signalCleanup(current, next, ext),
    ],
    changes,
    issues,
  );
  if (fills.length) plan.locationFills = fills;
  return plan;
}

/**
 * The recorded journey signals (stage 53, ADR 0802) of signals this extension no longer
 * declares: when each Person last did something it stopped naming is not kept. Nor are the
 * tallies (stage 82, ADR 1020) of a signal no longer counted.
 */
function signalCleanup(current: SchemaState, next: SchemaState, ext: string): CompiledQuery[] {
  const ids = (state: SchemaState, counted: boolean) =>
    new Set(
      state.objects
        .filter((o) => o.extensionId === ext)
        .flatMap((o) =>
          (o.definition.signals ?? []).flatMap((s) => (!counted || s.counted ? [s.id] : [])),
        ),
    );
  const drop = (table: string, counted: boolean) => {
    const kept = ids(next, counted);
    const gone = [...ids(current, counted)].filter((id) => !kept.has(id));
    return gone.length
      ? [
          CompiledQuery.raw(`DELETE FROM ${table} WHERE signal IN ${jsonIds()}`, [
            JSON.stringify(gone),
          ]),
        ]
      : [];
  };
  return [...drop("core_person_signal", false), ...drop("core_person_tally", true)];
}

function finishPlan(
  db: Kysely<CoreDatabase>,
  ext: string,
  current: SchemaState,
  next: SchemaState,
  tableDdl: string[],
  dataStatements: CompiledQuery[],
  changes: SchemaChange[],
  issues: ReconcileIssue[],
): ReconcilePlan {
  const views = buildViews(next);
  for (const { object, field, error } of views.errors) {
    const f = next.fields.find((x) => x.object === object && x.name === field);
    if (f?.extensionId !== ext) continue;
    issues.push({
      code: "formula",
      path: `${object}.${field}`,
      message: `${object}.${field}: ${error.message}`,
    });
  }
  for (const field of next.fields) {
    const type = views.formulaTypes.get(`${field.object}|${field.name}`);
    if (type) field.definition = { ...field.definition, resultType: type };
  }
  // Views are dropped before table DDL (SQLite checks views when tables are renamed) and
  // re-created after. Stale views of renamed objects are dropped too.
  const staleViews = current.objects
    .filter(
      (o) => !next.objects.some((n) => n.tableName === o.tableName && n.localName === o.localName),
    )
    .map((o) => `DROP VIEW IF EXISTS ${objectView(o.extensionId, o.localName)}`);
  const ddl = [...new Set([...staleViews, ...views.drops]), ...tableDdl, ...views.creates];

  const touched = new Set([
    ext,
    ...next.fields
      .filter((f) => changes.some((c) => c.object === f.object))
      .map((f) => f.extensionId),
  ]);
  const stateWrites: CompiledQuery[] = [];
  for (const extension of touched) {
    stateWrites.push(
      db.deleteFrom("core_extension_fields").where("extension_id", "=", extension).compile(),
      db.deleteFrom("core_extension_objects").where("extension_id", "=", extension).compile(),
    );
    for (const object of next.objects.filter((o) => o.extensionId === extension)) {
      stateWrites.push(
        db
          .insertInto("core_extension_objects")
          .values({
            name: object.name,
            extension_id: object.extensionId,
            local_name: object.localName,
            table_name: object.tableName,
            status: object.status,
            hidden_at: object.hiddenAt,
            definition: JSON.stringify(object.definition),
            created_at: object.createdAt,
            updated_at: object.updatedAt,
          })
          .compile(),
      );
    }
    const rows = next.fields.filter((f) => f.extensionId === extension);
    for (const field of rows) {
      stateWrites.push(
        db
          .insertInto("core_extension_fields")
          .values({
            extension_id: field.extensionId,
            object: field.object,
            local_name: field.localName,
            name: field.name,
            table_name: field.tableName,
            column_name: field.columnName,
            type: field.type,
            definition: JSON.stringify(field.definition),
            status: field.status,
            hidden_at: field.hiddenAt,
            created_at: field.createdAt,
            updated_at: field.updatedAt,
          })
          .compile(),
      );
    }
  }
  return {
    extension: ext,
    ddl,
    // A view made again loses its grants: the query reader's are given back (Postgres's alone).
    statements: [
      ...ddl.map(raw),
      ...[raw(queryReaderGrantsHere())],
      ...dataStatements,
      ...stateWrites,
    ],
    changes,
    issues,
    next,
  };
}

/**
 * Plans dropping extension `ext`'s hidden fields and objects that have been hidden for at least
 * `minAgeDays` (default 30). This destroys data; it is a separate, `destructive` call.
 */
export async function planDropHidden(
  db: Kysely<CoreDatabase>,
  ext: string,
  options: {
    now: string;
    minAgeDays?: number;
    only?: string[];
    /**
     * `<object>.<local field name>` never dropped: the fields of the extension's declared parts, hidden
     * while a part is off and kept for when it is on again (stage 78 step 5).
     */
    keep?: ReadonlySet<string>;
  },
): Promise<ReconcilePlan> {
  const current = await loadSchemaState(db);
  const next = clone(current);
  const cutoff = new Date(
    Date.parse(options.now) - (options.minAgeDays ?? HIDDEN_RETENTION_DAYS) * 86_400_000,
  ).toISOString();
  const due = (hiddenAt: string | null) => hiddenAt !== null && hiddenAt <= cutoff;
  const wanted = (name: string) => !options.only || options.only.includes(name);
  const tableDdl: string[] = [];
  const changes: SchemaChange[] = [];
  const droppedObjects = next.objects.filter(
    (o) => o.extensionId === ext && o.status === "hidden" && due(o.hiddenAt) && wanted(o.name),
  );
  for (const object of droppedObjects) {
    tableDdl.push(`DROP TABLE IF EXISTS ${ident(object.tableName)}`);
    changes.push({ kind: "drop_object", object: object.name });
  }
  next.objects = next.objects.filter((o) => !droppedObjects.includes(o));
  const droppedTables = new Set(droppedObjects.map((o) => o.tableName));
  const droppedFields = next.fields.filter(
    (f) =>
      f.extensionId === ext &&
      (droppedTables.has(f.tableName) ||
        (f.status === "hidden" &&
          due(f.hiddenAt) &&
          wanted(`${f.object}.${f.name}`) &&
          !options.keep?.has(`${f.object}.${f.localName}`))),
  );
  for (const field of droppedFields) {
    if (droppedTables.has(field.tableName)) continue;
    if (field.columnName) {
      tableDdl.push(`ALTER TABLE ${ident(field.tableName)} DROP COLUMN ${ident(field.columnName)}`);
    }
    changes.push({ kind: "drop_field", object: field.object, field: field.name });
  }
  next.fields = next.fields.filter((f) => !droppedFields.includes(f));
  // A side table left without columns is dropped with its last field.
  for (const table of new Set(droppedFields.map((f) => f.tableName))) {
    if (droppedTables.has(table)) continue;
    const isObjectTable = next.objects.some((o) => o.tableName === table);
    if (!isObjectTable && !next.fields.some((f) => f.tableName === table)) {
      tableDdl.push(`DROP TABLE IF EXISTS ${ident(table)}`);
    }
  }
  // Counters and claims of a dropped object go with its table (ADR 0431).
  // A stock object's counters and claims too (ADR 0680); its ledger stays, append-only.
  const capacityDrops = droppedObjects
    .filter((o) => o.definition.capacity || o.definition.stock)
    .flatMap((o) => [
      ...dropCapacityStatements(o.name),
      // And whether its records were low (ADR 0681).
      ...(o.definition.stock
        ? [CompiledQuery.raw("DELETE FROM core_stock_low WHERE object_type = ?", [o.name])]
        : []),
    ]);
  // A dropped claimant gives back the places its records held and took (ADR 0501), and a
  // dropped series or generated object takes its recurring bookkeeping with it (ADR 0500).
  const claimantDrops = droppedObjects
    .filter((o) => o.definition.claims)
    .flatMap((o) => releaseAllClaimsStatements(o.name, options.now));
  const recurringDrops = droppedObjects.flatMap((o) => dropRecurringStatements(o.name));
  // A dropped holder's terms, periods and uses go with its table; a dropped spender's open uses
  // are given back first (ADR 0493).
  const allowanceDrops = droppedObjects.flatMap((o) => {
    const declared = o.definition.allowance;
    if (!declared) return [];
    return dropAllowanceStatements(o.name, "holds" in declared ? "holder" : "spender", options.now);
  });
  // What orders granted of a dropped object goes with its table (ADR 0435): the orders stay.
  const granted = new Set(
    current.objects.flatMap((o) => {
      const to = o.definition.sellable?.grants?.object;
      return to ? [to.includes(".") ? to : `${o.extensionId}.${to}`] : [];
    }),
  );
  const subscriptionGranted = new Set(
    current.objects.flatMap((o) => {
      const to = o.definition.sellable?.recurring?.grants?.object;
      return to ? [to.includes(".") ? to : `${o.extensionId}.${to}`] : [];
    }),
  );
  // When each Person last had its journey signals (stage 53, ADR 0802) goes with its table.
  // And its signals' tallies (stage 82, ADR 1020).
  const signalDrops = droppedObjects.flatMap((o) => {
    const counted = (o.definition.signals ?? []).filter((s) => s.counted).map((s) => s.id);
    return [
      CompiledQuery.raw("DELETE FROM core_person_signal WHERE object_type = ?", [o.name]),
      ...(counted.length
        ? [
            CompiledQuery.raw(`DELETE FROM core_person_tally WHERE signal IN ${jsonIds()}`, [
              JSON.stringify(counted),
            ]),
          ]
        : []),
    ];
  });
  const grantDrops = droppedObjects.flatMap((o) => [
    ...(granted.has(o.name)
      ? [CompiledQuery.raw("DELETE FROM core_order_grant WHERE object_type = ?", [o.name])]
      : []),
    // What subscriptions granted of it (ADR 0510): the subscriptions stay.
    ...(subscriptionGranted.has(o.name)
      ? [CompiledQuery.raw("DELETE FROM core_subscription_grant WHERE object_type = ?", [o.name])]
      : []),
  ]);
  // A dropped object's or file field's files (ADR 0834, amended 2026-12-16): the rows here, their
  // R2 objects by trigger.
  const fileDrops = [
    ...droppedObjects.map((o) =>
      CompiledQuery.raw("DELETE FROM core_record_file WHERE object_type = ?", [o.name]),
    ),
    ...droppedFields
      .filter((f) => !droppedTables.has(f.tableName) && f.type === "file")
      .map((f) =>
        CompiledQuery.raw("DELETE FROM core_record_file WHERE object_type = ? AND field = ?", [
          f.object,
          f.name,
        ]),
      ),
  ];
  // A dropped object's or restricted field's values in the restricted store (ADR 0811).
  const restrictedDrops = [
    ...droppedObjects.map((o) =>
      CompiledQuery.raw("DELETE FROM core_restricted_value WHERE object_type = ?", [o.name]),
    ),
    ...droppedFields
      .filter((f) => !droppedTables.has(f.tableName) && isRestrictedField(f.definition))
      .map((f) =>
        CompiledQuery.raw("DELETE FROM core_restricted_value WHERE object_type = ? AND field = ?", [
          f.object,
          f.name,
        ]),
      ),
  ];
  return finishPlan(
    db,
    ext,
    current,
    next,
    tableDdl,
    [
      ...capacityDrops,
      ...claimantDrops,
      ...recurringDrops,
      ...allowanceDrops,
      ...signalDrops,
      ...grantDrops,
      ...restrictedDrops,
      ...fileDrops,
    ],
    changes,
    [],
  );
}

/**
 * A counter for every record of the extension's objects with a capacity that has none (ADR 0431):
 * records made before their object declared one, and seed records. Pools first, so a record's
 * counter can name its pool's. Records with counters are left alone.
 */
/**
 * Field exceptions (ADR 0620) of fields a series no longer copies: a field taken out of `copy` is
 * no longer the series' to write, so an exception on it means nothing and `recurring.follow`
 * would refuse to clear it. Deleted at each reconcile of the series' extension.
 */
function exceptionCleanup(state: SchemaState, ext: string): CompiledQuery[] {
  return state.objects.flatMap((object) => {
    const declared = object.definition.recurring;
    if (object.extensionId !== ext || object.status !== "active" || !declared) return [];
    const generated = `${ext}.${declared.generates}`;
    const copied = Object.keys(declared.copy ?? {});
    return [
      CompiledQuery.raw(
        `DELETE FROM core_recurrence_exception WHERE object_type = ?${copied.length ? ` AND field NOT IN (${copied.map(() => "?").join(", ")})` : ""}`,
        [generated, ...copied],
      ),
    ];
  });
}

/** Where a base record's name is read, for a title taken from it. */
const BASE_TITLES: Record<string, { view: string; column: string }> = {
  person: { view: "rec_person", column: "display_name" },
  organisation: { view: "rec_organisation", column: "name" },
};

/**
 * `titleDefault` (ADR 0246, amended 2026-11-30): live records left untitled are named after
 * their first filled relation, as a new one is when it is made. This covers records made before
 * the object declared it (an enrolment named by its code until U14) and any written without one.
 * Only an empty title is filled; nothing anyone wrote is changed.
 */
function titleBackfill(state: SchemaState, ext: string): CompiledQuery[] {
  const statements: CompiledQuery[] = [];
  const columnOf = (object: ObjectState, local: string) =>
    state.fields.find(
      (f) =>
        f.object === object.name &&
        f.localName === local &&
        f.tableName === object.tableName &&
        f.status === "active",
    );
  for (const object of state.objects) {
    const { titleDefault, titleField } = object.definition;
    if (object.extensionId !== ext || object.status !== "active") continue;
    if (!titleDefault?.from.length || !titleField) continue;
    const title = columnOf(object, titleField)?.columnName;
    if (!title) continue;
    const sources: string[] = [];
    for (const local of titleDefault.from) {
      const relation = columnOf(object, local);
      const to = relation?.definition.to;
      if (!relation?.columnName || !to || relation.definition.many) continue;
      const base = BASE_TITLES[to];
      if (base) {
        sources.push(
          `(SELECT r.${ident(base.column)} FROM ${ident(base.view)} r WHERE r.id = t.${ident(relation.columnName)})`,
        );
        continue;
      }
      const target = state.objects.find((o) => o.name === to && o.status === "active");
      const targetTitle =
        target?.definition.titleField && columnOf(target, target.definition.titleField)?.columnName;
      if (!target || !targetTitle) continue;
      sources.push(
        `(SELECT NULLIF(r.${ident(targetTitle)}, '') FROM ${ident(target.tableName)} r WHERE r.id = t.${ident(relation.columnName)} AND r.deleted_at IS NULL)`,
      );
    }
    if (!sources.length) continue;
    const named = sources.length === 1 ? sources[0] : `coalesce(${sources.join(", ")})`;
    const suffix = titleDefault.suffix ? ` || ${sqlString(titleDefault.suffix)}` : "";
    statements.push(
      CompiledQuery.raw(
        `UPDATE ${ident(object.tableName)} AS t SET ${ident(title)} = ${named}${suffix} WHERE coalesce(t.${ident(title)}, '') = '' AND t.deleted_at IS NULL AND ${named} IS NOT NULL`,
      ),
    );
  }
  return statements;
}

function capacityBackfill(
  state: SchemaState,
  ext: string,
  now: string,
  pg: boolean,
): CompiledQuery[] {
  // Stock objects' records each get a counter with nothing on hand (ADR 0680).
  const stocked = state.objects
    .filter((o) => o.extensionId === ext && o.status === "active" && o.definition.stock)
    .map((o) => backfillStockCounters({ object: o.name, table: ident(o.tableName), now, pg }));
  const objects = state.objects.filter(
    (o) => o.extensionId === ext && o.status === "active" && o.definition.capacity,
  );
  const ordered = [
    ...objects.filter((o) => !o.definition.capacity?.pool),
    ...objects.filter((o) => o.definition.capacity?.pool),
  ];
  const statements: CompiledQuery[] = [...stocked];
  for (const object of ordered) {
    const capacity = object.definition.capacity;
    if (!capacity) continue;
    const column = (local: string) =>
      state.fields.find(
        (f) =>
          f.object === object.name &&
          f.extensionId === ext &&
          f.localName === local &&
          f.tableName === object.tableName,
      );
    const places = column(capacity.places);
    if (!places?.columnName) continue;
    const pool = capacity.pool ? column(capacity.pool) : undefined;
    statements.push(
      backfillCounters({
        object: object.name,
        table: ident(object.tableName),
        placesColumn: ident(places.columnName),
        pool:
          pool?.columnName && pool.definition.to
            ? { column: ident(pool.columnName), object: pool.definition.to }
            : undefined,
        now,
        pg,
      }),
    );
  }
  return statements;
}

/**
 * Every holder's terms, derived again from its stored record (ADR 0494), for each of the
 * extension's objects that holds an allowance: records made before their object declared it, seed
 * records, and every record when the declaration changes (another uses field, other live states).
 * Each keeps the zone it was given; one with none gets the organisation's.
 */
function allowanceBackfill(
  state: SchemaState,
  ext: string,
  orgZone: string,
  now: string,
): CompiledQuery[] {
  const statements: CompiledQuery[] = [];
  for (const object of state.objects) {
    const declared = object.definition.allowance;
    if (object.extensionId !== ext || object.status !== "active") continue;
    if (!declared || !("holds" in declared)) continue;
    const h = declared.holds;
    const field = (local: string | undefined) =>
      local === undefined
        ? undefined
        : state.fields.find(
            (f) =>
              f.object === object.name &&
              f.extensionId === ext &&
              f.localName === local &&
              f.tableName === object.tableName &&
              f.status === "active",
          );
    const column = (local: string) => {
      const found = field(local);
      return found?.columnName ? ident(found.columnName) : undefined;
    };
    const person = column(h.person);
    const uses = column(h.uses);
    const per = typeof h.per === "string" ? { fixed: h.per } : { column: column(h.per.field) };
    const stateColumn = object.definition.states
      ? column(object.definition.states.field)
      : undefined;
    if (!person || !uses || (!per.fixed && !per.column)) continue;
    const bound = (local: string | undefined) => {
      const found = field(local);
      return found?.columnName
        ? { column: ident(found.columnName), date: found.type === "date" }
        : undefined;
    };
    statements.push(
      ...termsSyncStatements(
        {
          object: object.name,
          table: ident(object.tableName),
          person,
          uses,
          per: per.fixed ? { fixed: per.fixed } : { column: per.column as string },
          from: bound(h.from),
          until: bound(h.until),
          zone: h.zone ? column(h.zone) : undefined,
          live: h.live && stateColumn ? { column: stateColumn, states: h.live } : undefined,
          emptyIsUnlimited: h.emptyIsUnlimited === true,
        },
        "all",
        orgZone,
        now,
      ),
    );
  }
  return statements;
}

/** A shift as a reconcile message names it: its title and its start (UTC). */
async function shiftLabel(
  db: Kysely<CoreDatabase>,
  objectName: string,
  id: string,
  starts: number,
): Promise<string> {
  const object = getObject(objectName);
  const column = object?.fields.find((f) => f.name === object.titleField)?.column;
  const source = object ? visibleSource(orgReader(db), object) : undefined;
  let title: string | null = null;
  if (column && source) {
    // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
    const row = (await (db as unknown as Kysely<any>)
      .selectFrom(source)
      .select(`${column} as title`)
      .where("id", "=", id)
      .executeTakeFirst()) as { title?: unknown } | undefined;
    title = typeof row?.title === "string" && row.title ? row.title : null;
  }
  const when = new Date(starts * 1000).toISOString().slice(0, 16).replace("T", " ");
  return `${title ?? object?.label ?? "a shift"} (${when} UTC)`;
}

/**
 * The tables and columns a staffed object's claim is derived from (staffing/sql.ts), from a schema
 * state, or null when the object declares no `staffed` or a field it names has no column.
 */
function staffedTables(state: SchemaState, object: ObjectState, pg: boolean): StaffedTables | null {
  const declared = object.definition.staffed;
  const states = object.definition.states;
  if (!declared || !states) return null;
  const field = (o: ObjectState, local: string) =>
    state.fields.find(
      (f) =>
        f.object === o.name &&
        f.extensionId === o.extensionId &&
        f.localName === local &&
        f.tableName === o.tableName &&
        f.status === "active",
    );
  const who = field(object, declared.who.field);
  const starts = field(object, declared.starts)?.columnName;
  const ends = field(object, declared.ends)?.columnName;
  const stateColumn = field(object, states.field)?.columnName;
  if (!who?.columnName || !starts || !ends || !stateColumn) return null;
  let account: StaffedTables["account"];
  if (declared.who.account) {
    const holder = state.objects.find((o) => o.name === who.definition.to && o.status === "active");
    const column = holder ? field(holder, declared.who.account)?.columnName : undefined;
    if (!holder || !column) return null;
    account = { table: holder.tableName, column };
  }
  const kindField = field(object, declared.kind);
  const kind = kindField?.columnName;
  // The minutes kept free around a shift (ADR 0760): number fields of its kind, this extension's.
  let margins: StaffedTables["margins"];
  if (declared.claimBefore || declared.claimAfter) {
    const target = state.objects.find(
      (o) => o.name === kindField?.definition.to && o.status === "active",
    );
    const minutes = (path: { field: string } | undefined) => {
      const local = path?.field.split(".")[1];
      return (target && local ? field(target, local)?.columnName : undefined) ?? undefined;
    };
    const before = minutes(declared.claimBefore);
    const after = minutes(declared.claimAfter);
    if (!kind || !target || (declared.claimBefore && !before) || (declared.claimAfter && !after)) {
      return null;
    }
    margins = { kind, table: target.tableName, before, after };
  }
  // The record whose time a shift is (ADR 0751): the same fields on its object, copied from it.
  let times: StaffedTables["times"];
  if (declared.timesFrom) {
    const linkField = field(object, declared.timesFrom);
    const parent = state.objects.find(
      (o) => o.name === linkField?.definition.to && o.status === "active",
    );
    const names = [declared.starts, declared.ends, declared.zone, declared.kind].filter(
      (n): n is string => typeof n === "string",
    );
    const columns = names.map((n) => {
      const mine = field(object, n)?.columnName;
      const theirs = parent ? field(parent, n)?.columnName : undefined;
      return mine && theirs ? ([mine, theirs] as const) : null;
    });
    if (!linkField?.columnName || !parent || columns.some((c) => c === null)) return null;
    times = {
      link: linkField.columnName,
      table: parent.tableName,
      columns: columns as (readonly [string, string])[],
    };
  }
  return {
    object: object.name,
    table: object.tableName,
    who: who.columnName,
    ...(account ? { account } : {}),
    starts,
    ends,
    state: stateColumn,
    live: [...declared.live],
    ...(kind ? { kind } : {}),
    ...(margins ? { margins } : {}),
    ...(declared.account === "required" && account ? { required: true } : {}),
    ...(times ? { times } : {}),
    ...{ pg },
  };
}

/** Whether every column `t` reads exists already (a field added in this plan has no records). */
function staffedColumnsExist(current: SchemaState, t: StaffedTables): boolean {
  const has = (table: string, column: string) =>
    current.fields.some((f) => f.tableName === table && f.columnName === column);
  return (
    [t.who, t.starts, t.ends, t.state].every((c) => has(t.table, c)) &&
    (!t.account || has(t.account.table, t.account.column)) &&
    (!t.margins ||
      (has(t.table, t.margins.kind) &&
        [t.margins.before, t.margins.after].every((c) => !c || has(t.margins?.table ?? "", c)))) &&
    (!t.times ||
      (has(t.table, t.times.link) &&
        t.times.columns.every(([m, r]) => has(t.table, m) && has(t.times?.table ?? "", r))))
  );
}

/**
 * What a reconcile of `ext` does to the time claim (ADR 0621): drop the triggers of every object
 * that declared `staffed` (by the names they had), build them again for every active object that
 * declares it, derive its claims again, and drop the claims of objects that no longer do.
 */
function staffedPlan(current: SchemaState, next: SchemaState, ext: string, pg: boolean) {
  const drops: string[] = [];
  const creates: string[] = [];
  const statements: CompiledQuery[] = [];
  const was = current.objects.filter((o) => o.extensionId === ext && o.definition.staffed);
  for (const object of was) {
    const t = staffedTables(current, object, pg);
    if (t) drops.push(...dropStaffedTriggers(t));
  }
  const now = new Set<string>();
  for (const object of next.objects) {
    if (object.extensionId !== ext || object.status !== "active") continue;
    const t = staffedTables(next, object, pg);
    if (!t) continue;
    now.add(object.name);
    creates.push(...createStaffedTriggers(t));
    // Times that follow (ADR 0751): copied onto shifts written before the declaration, first.
    statements.push(...syncTimes(t), ...resyncClaims(t));
  }
  for (const object of was) {
    if (!now.has(object.name)) statements.push(dropClaims(object.name));
  }
  return { drops, creates, statements };
}

/**
 * The tables and columns an occupying object's claims are derived from (occupies/sql.ts), from a
 * schema state, or null when the object declares no `occupies` or a field it names has no column.
 */
function occupiesTables(
  state: SchemaState,
  object: ObjectState,
  pg: boolean,
): OccupiesTables | null {
  const declared = object.definition.occupies;
  const states = object.definition.states;
  if (!declared || !states) return null;
  const field = (o: ObjectState, local: string) =>
    state.fields.find(
      (f) =>
        f.object === o.name &&
        f.extensionId === o.extensionId &&
        f.localName === local &&
        f.tableName === o.tableName &&
        f.status === "active",
    );
  const active = (name: string | undefined) =>
    state.objects.find((o) => o.name === name && o.status === "active");
  const thing = field(object, declared.thing);
  const holder = active(thing?.definition.to);
  const starts = field(object, declared.starts)?.columnName;
  const ends = field(object, declared.ends)?.columnName;
  const stateColumn = field(object, states.field)?.columnName;
  if (!thing?.columnName || !holder || !starts || !ends || !stateColumn) return null;
  const only = declared.only ? field(holder, declared.only)?.columnName : undefined;
  if (declared.only && !only) return null;
  const margin = (m: { field: string } | undefined): OccupiesTables["before"] | null => {
    if (!m) return undefined;
    const [first, second] = m.field.split(".") as [string, string | undefined];
    const own = field(object, first);
    if (!own?.columnName) return null;
    if (second === undefined) return { column: own.columnName };
    const source = active(own.definition.to);
    const column = source ? field(source, second)?.columnName : undefined;
    if (!source || !column) return null;
    return { column, via: { column: own.columnName, table: source.tableName } };
  };
  const before = margin(declared.before);
  const after = margin(declared.after);
  if (before === null || after === null) return null;
  return {
    object: object.name,
    table: object.tableName,
    thing: thing.columnName,
    many: thing.definition.many === true,
    holder: { object: holder.name, table: holder.tableName, ...(only ? { only } : {}) },
    starts,
    ends,
    state: stateColumn,
    live: [...declared.live],
    ...(before ? { before } : {}),
    ...(after ? { after } : {}),
    ...{ pg },
  };
}

/** Whether every column `t` reads exists already (a field added in this plan has no records). */
function occupiesColumnsExist(current: SchemaState, t: OccupiesTables): boolean {
  const has = (table: string, column: string) =>
    current.fields.some((f) => f.tableName === table && f.columnName === column);
  const margins = [t.before, t.after].flatMap((m) =>
    !m
      ? []
      : m.via
        ? [
            [t.table, m.via.column],
            [m.via.table, m.column],
          ]
        : [[t.table, m.column]],
  ) as [string, string][];
  return (
    [t.thing, t.starts, t.ends, t.state].every((c) => has(t.table, c)) &&
    (!t.holder.only || has(t.holder.table, t.holder.only)) &&
    margins.every(([table, column]) => has(table, column))
  );
}

/**
 * What a reconcile of `ext` does to the claims on things (ADR 0765), as staffedPlan does to the
 * time claim: drop the triggers of every object that declared `occupies`, build them again for
 * every active object that declares it, derive its claims again, and drop the claims of objects
 * that no longer do.
 */
function occupiesPlan(
  current: SchemaState,
  next: SchemaState,
  ext: string,
  at: string,
  pg: boolean,
) {
  const drops: string[] = [];
  const creates: string[] = [];
  const statements: CompiledQuery[] = [];
  const was = current.objects.filter((o) => o.extensionId === ext && o.definition.occupies);
  for (const object of was) {
    const t = occupiesTables(current, object, pg);
    if (t) drops.push(...dropOccupiesTriggers(t));
  }
  const now = new Set<string>();
  for (const object of next.objects) {
    if (object.extensionId !== ext || object.status !== "active") continue;
    const t = occupiesTables(next, object, pg);
    if (!t) continue;
    now.add(object.name);
    creates.push(...createOccupiesTriggers(t));
    statements.push(...resyncThingClaims(t, Math.floor(Date.parse(at) / 1000)));
  }
  for (const object of was) {
    if (!now.has(object.name)) statements.push(dropThingClaims(object.name));
  }
  return { drops, creates, statements };
}

/**
 * The main location into a located column's empty rows (ADR 0911): one statement for the whole
 * table, with no bound values. It runs inside the reconcile's batch, so the column and its fill
 * land together, and runs again without change (only empty rows are written).
 */
function locationFill(table: string, column: string): CompiledQuery {
  return raw(
    `UPDATE ${ident(table)} SET ${ident(column)} = (SELECT id FROM core_location WHERE main = true) WHERE ${ident(column)} IS NULL`,
  );
}

/**
 * The zone of the location a row of `table` is at, as SQL over that table's row, for a declaring
 * object that is located through columns that hold records already; null otherwise. A located
 * field added in the same plan is the main location, whose zone is the organisation's, so the
 * organisation's zone (the fall-back) is the same.
 */
function locatedZoneExpr(
  current: SchemaState,
  next: SchemaState,
  object: string,
  declaring: ObjectManifest,
  table: string,
): string | null {
  const located = declaring.located;
  const at = located?.field ?? located?.path;
  if (!at) return null;
  const [first, second] = at.split(".") as [string, string | undefined];
  const existing = (o: string, local: string) =>
    current.fields.find(
      (f) => f.object === o && f.localName === local && f.status === "active" && f.columnName,
    );
  const own = existing(object, first);
  if (!own?.columnName) return null;
  const row = `${ident(table)}.${ident(own.columnName)}`;
  if (second === undefined) {
    return `(SELECT l.timezone FROM core_location l WHERE l.id = ${row})`;
  }
  const via = next.objects.find((o) => o.name === own.definition.to && o.status === "active");
  const target = via ? existing(via.name, second) : undefined;
  if (!via || !target?.columnName) return null;
  return `(SELECT l.timezone FROM core_location l WHERE l.id = (SELECT v.${ident(target.columnName)} FROM ${ident(target.tableName)} v WHERE v.id = ${row}))`;
}

/**
 * The tables and columns an object's agree rules read (locations/sql.ts), from a schema state, or
 * null when it declares none or a field a rule names has no column.
 */
function agreeTables(state: SchemaState, object: ObjectState, pg: boolean): AgreeTables | null {
  const declared = object.definition.agree;
  if (!declared?.length) return null;
  const field = (o: ObjectState, local: string) =>
    state.fields.find(
      (f) =>
        f.object === o.name &&
        f.extensionId === o.extensionId &&
        f.localName === local &&
        f.tableName === o.tableName &&
        f.status === "active",
    );
  const side = (path: string): AgreeSide | null => {
    const [first, second] = path.split(".") as [string, string | undefined];
    const own = field(object, first);
    if (!own?.columnName) return null;
    if (second === undefined) return { column: own.columnName };
    const via = state.objects.find((o) => o.name === own.definition.to && o.status === "active");
    const column = via ? field(via, second)?.columnName : undefined;
    if (!via || !column) return null;
    return { column, via: { column: own.columnName, table: via.tableName } };
  };
  const rules: { a: AgreeSide; b: AgreeSide }[] = [];
  for (const rule of declared) {
    const a = side(rule.a);
    const b = side(rule.b);
    if (!a || !b) return null;
    rules.push({ a, b });
  }
  return { table: object.tableName, rules, ...{ pg } };
}

/**
 * Whether a column holds data before a reconcile, for the agree check (ADR 0911): a column that
 * exists (`exists`, or `filled` when the plan fills its empty rows with the main location), or one
 * this plan adds (`main` when the plan fills it, `absent` otherwise).
 */
function presence(current: SchemaState, fills: readonly LocationFill[]): Presence {
  const filled = (table: string, column: string) =>
    fills.some((f) => f.table === table && f.column === column);
  return (table, column) => {
    const exists = current.fields.some(
      (f) => f.tableName === table && f.columnName === column && f.status === "active",
    );
    if (exists) return filled(table, column) ? "filled" : "exists";
    return filled(table, column) ? "main" : "absent";
  };
}

/** Whether an agree rule's check must read the records: new, changed, or over filled columns. */
function agreeChanged(was: AgreeTables | null, now: AgreeTables, present: Presence): boolean {
  if (JSON.stringify(was) !== JSON.stringify(now)) return true;
  const columns = now.rules.flatMap((r) =>
    [r.a, r.b].flatMap((side) =>
      side.via
        ? [
            [now.table, side.via.column],
            [side.via.table, side.column],
          ]
        : [[now.table, side.column]],
    ),
  ) as [string, string][];
  return columns.some(([table, column]) => present(table, column) !== "exists");
}

/**
 * What a plan's fills mean on a host that already has more than one location (ADR 0911): the
 * records are filed under the main location, which may not be where they belong. One change per
 * filled field, naming the object and how many records, for the plan's readers (the approval of
 * an extension, `extension.install`'s answer) and the admins' notice when it is installed. With one
 * location there is nothing to say.
 */
async function locationFillNotices(
  db: Kysely<CoreDatabase>,
  plan: ReconcilePlan,
): Promise<SchemaChange[]> {
  const fills = plan.locationFills ?? [];
  if (!fills.length) return [];
  const locations = await db
    .selectFrom("core_location")
    .select(["name", "main"])
    .orderBy("main", "desc")
    .limit(2)
    .execute();
  if (locations.length < 2) return [];
  const main = locations[0]?.name ?? "the main location";
  const out: SchemaChange[] = [];
  for (const fill of fills) {
    // A new object has no records; an installed one is read through the seam, org-wide.
    const installed = getObject(fill.object);
    if (!installed) continue;
    const counted = await db
      .selectFrom(visibleTable(orgReader(db), installed, "r"))
      .select(sql<number>`count(*)`.as("n"))
      .$if(!fill.added, (q) => q.where(sql.ref(`r.${fill.column}`), "is", null))
      .executeTakeFirst();
    const n = Number(counted?.n ?? 0);
    if (!n) continue;
    const label = getObject(fill.object)?.plural ?? fill.object;
    out.push({
      kind: "fill_main_location",
      object: fill.object,
      field: fill.field,
      detail: `${n} existing ${label.toLowerCase()} filed under the main location, ${main}, though this host has more than one location: move any that belong elsewhere with location.relocate (a record with everything that uses it)`,
    });
  }
  return out;
}

/**
 * What a reconcile of `ext` does to the agree rules (ADR 0911): drop the triggers of every object
 * that declared `agree` (by the names they had), and build them again for every active object
 * that declares it.
 */
function agreePlan(current: SchemaState, next: SchemaState, ext: string, pg: boolean) {
  const drops: string[] = [];
  const creates: string[] = [];
  for (const object of current.objects.filter((o) => o.extensionId === ext)) {
    const t = agreeTables(current, object, pg);
    if (t) drops.push(...dropAgreeTriggers(t));
  }
  for (const object of next.objects) {
    if (object.extensionId !== ext || object.status !== "active") continue;
    const t = agreeTables(next, object, pg);
    if (t) creates.push(...createAgreeTriggers(t));
  }
  return { drops, creates };
}

/**
 * The tables and columns an object's record point holds once accepted (ADR 0753), from a schema
 * state, or null when it declares none or a field it names has no column.
 */
function holdTables(state: SchemaState, object: ObjectState, pg: boolean): HoldTables | null {
  const declared = object.definition.agreements?.record;
  if (!declared) return null;
  const field = (o: ObjectState, local: string) =>
    state.fields.find(
      (f) =>
        f.object === o.name &&
        f.extensionId === o.extensionId &&
        f.localName === local &&
        f.tableName === o.tableName &&
        f.status === "active",
    )?.columnName;
  const columns = declared.holds.fields.map((f) => field(object, f));
  if (columns.some((c) => !c)) return null;
  const lists: HoldTables["lists"][number][] = [];
  for (const name of declared.holds.lists ?? []) {
    const list = declared.shows.lists?.find((l) => l.name === name);
    const child = list
      ? state.objects.find((o) => o.name === list.object && o.status === "active")
      : undefined;
    if (!list || !child) return null;
    const via = field(child, list.via);
    const held = list.fields.map((f) => field(child, f));
    if (!via || held.some((c) => !c)) return null;
    lists.push({ table: child.tableName, via, columns: held as string[] });
  }
  return {
    object: object.name,
    table: object.tableName,
    columns: columns as string[],
    lists,
    ...{ pg },
  };
}

/** What a reconcile of `ext` does to the holds: dropped before the tables change, built after. */
function holdPlan(current: SchemaState, next: SchemaState, ext: string, pg: boolean) {
  const drops: string[] = [];
  const creates: string[] = [];
  for (const object of current.objects.filter((o) => o.extensionId === ext)) {
    const t = holdTables(current, object, pg);
    if (t) drops.push(...dropHoldTriggers(t));
  }
  for (const object of next.objects) {
    if (object.extensionId !== ext || object.status !== "active") continue;
    const t = holdTables(next, object, pg);
    if (t) creates.push(...createHoldTriggers(t));
  }
  return { drops, creates };
}

/** Applies a plan atomically (one batch). Refuses plans with issues. */
export async function applyPlan(
  batch: (statements: CompiledQuery[]) => Promise<void>,
  plan: ReconcilePlan,
): Promise<void> {
  if (plan.issues.length) {
    throw new Error(
      `Refusing to apply a plan with issues: ${plan.issues.map((i) => i.message).join("; ")}`,
    );
  }
  await batch(plan.statements);
}

/** A SQL string literal (a declared state value in an index's WHERE clause). */
function sqlString(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

/** Eight hex digits naming a rule's index (FNV-1a): a changed rule is a new index. */
function shortHash(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}
