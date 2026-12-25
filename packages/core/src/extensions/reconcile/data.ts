// What the schema reconciler (`../reconciler.ts`) reads from the data before it applies a plan:
// records that would break a new rule, and the notices a plan carries about them.

import type { CoreDatabase } from "@composable-os/db";
import { foldCode } from "@composable-os/sdk";
import { CompiledQuery, type Kysely, sql } from "kysely";
import { getObject } from "../../fields/index.ts";
import { agreeClashQuery } from "../../locations/sql.ts";
import { type ThingClashRow, clashQuery as thingClashQuery } from "../../occupies/sql.ts";
import { type ClashRow, clashQuery } from "../../staffing/sql.ts";
import { orgReader, visibleSource, visibleTable } from "../../visibility/index.ts";
import { ident } from "../naming.ts";
import type { SchemaState } from "../schema.ts";
import { codeWordIndexes, uniqueIndexes } from "./indexes.ts";
import { agreeChanged, agreeTables, presence } from "./located.ts";
import { occupiesColumnsExist, occupiesTables } from "./occupies.ts";
import { staffedColumnsExist, staffedTables } from "./staffed.ts";
import type { LocationFill, ReconcileIssue, ReconcilePlan, SchemaChange } from "./types.ts";

/** The most records whose folded text needs more than SQLite's fold a reconcile may report. */
export const FOLD_REPORT_IDS = 5;

/**
 * The stored text of every folded rule whose index is about to be built (a rule gaining `fold`),
 * folded in place in one UPDATE per column, in the Trash too: trimmed and upper case, a value of
 * spaces alone emptied. SQLite's `trim` and `upper` fold exactly as the host does
 * (`foldUniqueText`) for printable ASCII; a value with any other character (a letter outside A-Z,
 * a tab, an invisible character) is not folded by SQL, and the plan is refused with how many there
 * are and how to fold them first, in pages, so no reconcile ever leaves a value unfolded. One
 * statement per column whatever the size of the table.
 */
export async function uniqueFoldData(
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
export async function codeWordData(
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

/**
 * Refusals that depend on the records already there (stage 31): a uniqueness rule the live
 * records already break (ADR 0502), and a claims declaration changed while records are in a
 * state it names, before or after (ADR 0501: their claims would be missing or never given back).
 * Each names the records to put right first.
 */
export async function dataIssues(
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
      // The field that must be empty may be new: every record's is then, and all are counted.
      const emptyColumn = columnOf(rule.whenEmpty);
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
      if (emptyColumn) query = query.where(emptyColumn, "is", null);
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
    // Places added to or taken from an object with a record something is counted as, or counted as
    // something (ADR 1930): the tie would stand on a record that can no longer hold it.
    if (Boolean(before.definition.stock?.places) !== Boolean(object.definition.stock?.places)) {
      const tied =
        await sql`SELECT 1 FROM core_capacity WHERE sold_from IS NOT NULL AND (object_type = ${object.name} OR pool_object_type = ${object.name}) LIMIT 1`.execute(
          db,
        );
      if (tied.rows.length) {
        issues.push({
          code: "stock_change",
          path: `objects.${object.localName}.stock.places`,
          message: `${object.name} has stock counted with another record's (stock.countAs): end that first, then change where it is kept.`,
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

/** A shift as a reconcile message names it: its title and its start (UTC). */
export async function shiftLabel(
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
 * What a plan's fills mean on a host that already has more than one location (ADR 0911): the
 * records are filed under the main location, which may not be where they belong. One change per
 * filled field, naming the object and how many records, for the plan's readers (the approval of
 * an extension, `extension.install`'s answer) and the admins' notice when it is installed. With one
 * location there is nothing to say.
 */
export async function locationFillNotices(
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
