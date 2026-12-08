// The time claim's SQL (stage 45 step 2, ADR 0621): what the schema reconciler builds on a staffed
// object's own table, and on the table that holds a shift's account, so every statement that writes
// a shift writes its claim in core_staff_time in that same statement (migration 0811), whichever
// code path or statement shape wrote it.
//
// A shift's claim is derived from its stored row alone: the account (the row's user field, or the
// `user` field of the record its relation names, in or out of the Trash), the object, the record,
// and its start and end as whole unix seconds. A record in the Trash, in a state that is not live,
// with no account, or with no valid time (an end not after its start) claims nothing.
//
// The triggers re-derive the claim of every row a statement touches: AFTER INSERT (a REPLACE and an
// upsert are inserts first), AFTER UPDATE OF every column the claim reads plus the id (an id update
// moves the claim), AFTER DELETE. On the account's table, a profile inserted, deleted, given another
// account or another id re-derives its shifts. A row a REPLACE deletes with recursive triggers off
// fires nothing: its claim is left behind, and can only refuse more (core_staff_time's own
// triggers refuse an overlap for every statement shape).
//
// Claim margins (stage 49 step 1, ADR 0760): a shift may keep minutes free before and after it,
// read from its kind (a service's buffer). The claim is the shift's own time widened by them, and
// keeps how much (margin_before, margin_after, migration 1091). Triggers on the kind's table follow
// a change of its minutes for the shifts that have not ended (by the database's clock: history is
// never refused). A shift that requires an account (`staffed.account: "required"`) and names a
// profile holding none is refused while it has not ended, on its table and on the profile's.
//
// Times that follow (stage 39 step 2, ADR 0751): a shift whose time is another record's (a crew
// place on a visit, `staffed.timesFrom`) has its start, end, zone and kind copied from that record
// by triggers: on the record's table, an insert (a REPLACE too) or a change of those columns
// copies them onto every shift naming it, in the same statement, so the shifts' own triggers
// derive their claims and core_staff_time refuses the whole statement if one person would be on
// two shifts at once; on the shift's table, an insert or a write of its link or its own times
// copies them from the record again (a path that wrote them some other way is put right).
import type { Dialect } from "@composable-os/db";
import { CompiledQuery } from "kysely";
import { fitName, ident } from "../extensions/naming.ts";
import {
  createTrigger,
  differs,
  dropTrigger,
  nowSeconds,
  type TriggerStep,
  unixSeconds,
} from "../extensions/triggers.ts";

/**
 * A pack's date-and-time column or expression (ISO text on D1, `timestamptz` on Postgres; the
 * cast reads either) as whole unix seconds, as SQL text, for the staffing reads that hold a
 * handle rather than a StaffedTables (`unixSeconds` in extensions/triggers.ts is the triggers').
 * Until the switch (stage 67 step 14) the SQLite arm stays beside it; the switch keeps Postgres's.
 */
export function epochSeconds(expr: string, dialect: Dialect): string {
  return dialect === "postgres"
    ? `CAST(floor(extract(epoch FROM CAST(${expr} AS timestamptz))) AS bigint)`
    : `CAST(strftime('%s', ${expr}) AS INTEGER)`;
}

/** The columns and tables one staffed object's claim is derived from. */
export interface StaffedTables {
  /** The object's registry name (core_staff_time.object_type). */
  object: string;
  /** Its x_* table. */
  table: string;
  /** The person's column: a user field, or a relation to the account's holder. */
  who: string;
  /** The holder's table and its user column, when the person is a relation. */
  account?: { table: string; column: string } | undefined;
  starts: string;
  ends: string;
  /** The states column and the live states. */
  state: string;
  live: readonly string[];
  /** The kind's column (a class type): a locked pay period keeps it too (ADR 0627). */
  kind?: string | undefined;
  /**
   * The minutes kept free before and after (ADR 0760): the kind's table and its number columns,
   * read through the shift's kind column. Absent: the claim is the shift's own time.
   */
  margins?:
    | { kind: string; table: string; before?: string | undefined; after?: string | undefined }
    | undefined;
  /** A live shift with a person must have an account (ADR 0760): only with `account`. */
  required?: boolean | undefined;
  /**
   * The record whose time this shift is (ADR 0751): the shift's relation column naming it, that
   * record's table, and the columns copied, each as [the shift's, the record's].
   */
  times?:
    | { link: string; table: string; columns: readonly (readonly [string, string])[] }
    | undefined;
  /**
   * Written for Postgres (stage 67 step 7): the times are `timestamptz`, the triggers PL/pgSQL.
   * SQLite when absent, until the switch.
   */
  pg?: boolean | undefined;
}

const seconds = (column: string, pg = false) => unixSeconds(`r.${ident(column)}`, pg);

/** Whether the shift `r` has not ended (or has no end the database can read). */
const notEnded = (t: Pick<StaffedTables, "ends" | "pg">) =>
  `(${seconds(t.ends, t.pg)} IS NULL OR ${seconds(t.ends, t.pg)} > ${nowSeconds(t.pg === true)})`;

/**
 * A kind's minutes (over its row `m`) as seconds: a whole number from 0 to 1,440, as pay reads
 * its own minutes (anything else counts as none).
 */
export const marginSeconds = (column: string | undefined, pg = false) =>
  !column
    ? "0"
    : pg
      ? `(greatest(0, least(1440, CAST(trunc(COALESCE(m.${ident(column)}, 0)) AS bigint))) * 60)`
      : `(MAX(0, MIN(1440, CAST(COALESCE(m.${ident(column)}, 0) AS INTEGER))) * 60)`;

/**
 * The margins a shift's claim takes, by the database's clock (the review of PR #360): only while
 * they lie ahead. The buffer before counts until the shift starts, the buffer after until it has
 * passed; behind them the claim is the shift's own time. So deriving the claim again never widens
 * history: marking a session that has ended, a reconcile after a buffer grew, or a buffer before
 * grown while a session is under way just after one that ended.
 */
const aheadBefore = (t: Pick<StaffedTables, "starts" | "pg">, margin: string) =>
  margin === "0"
    ? "0"
    : `(CASE WHEN ${seconds(t.starts, t.pg)} > ${nowSeconds(t.pg === true)} THEN ${margin} ELSE 0 END)`;
const aheadAfter = (t: Pick<StaffedTables, "ends" | "pg">, margin: string) =>
  margin === "0"
    ? "0"
    : `(CASE WHEN ${seconds(t.ends, t.pg)} + ${margin} > ${nowSeconds(t.pg === true)} THEN ${margin} ELSE 0 END)`;

/** The columns a claim is written with, in this order. */
const CLAIM_COLUMNS =
  "object_type, record_id, account_id, starts, ends, margin_before, margin_after";

/** A string as an SQL literal (an object name, a state, an account id). */
export const literal = (value: string) => `'${value.replaceAll("'", "''")}'`;

/** The account a row's claim is for, as SQL over the row `r` (and its holder `p`). */
function accountExpr(t: StaffedTables): string {
  return t.account ? `p.${ident(t.account.column)}` : `r.${ident(t.who)}`;
}

/**
 * The claims the rows of `t` meeting `where` (over the row `r`) give, as a SELECT. `account`
 * replaces the account expression (a literal: the claims the rows would give another account).
 */
export function selectClaims(t: StaffedTables, where: string, account = accountExpr(t)): string {
  const join =
    t.account && account === accountExpr(t)
      ? ` LEFT JOIN ${ident(t.account.table)} p ON p.id = r.${ident(t.who)}`
      : "";
  const margins = t.margins
    ? ` LEFT JOIN ${ident(t.margins.table)} m ON m.id = r.${ident(t.margins.kind)}`
    : "";
  const before = aheadBefore(t, marginSeconds(t.margins?.before, t.pg));
  const after = aheadAfter(t, marginSeconds(t.margins?.after, t.pg));
  const s = (column: string) => seconds(column, t.pg);
  return (
    `SELECT ${literal(t.object)} AS object_type, r.id AS record_id, ${account} AS account_id, ` +
    `${s(t.starts)} - ${before} AS starts, ${s(t.ends)} + ${after} AS ends, ` +
    `${before} AS margin_before, ${after} AS margin_after ` +
    `FROM ${ident(t.table)} r${join}${margins} ` +
    `WHERE (${where}) AND r.deleted_at IS NULL ` +
    `AND r.${ident(t.state)} IN (${t.live.map(literal).join(", ")}) ` +
    `AND ${account} IS NOT NULL AND ${account} != '' ` +
    `AND ${s(t.starts)} IS NOT NULL AND ${s(t.ends)} IS NOT NULL ` +
    `AND ${s(t.ends)} > ${s(t.starts)}`
  );
}

/**
 * The claims of the rows of `t` meeting `where`, written (INSERT … SELECT) in order of start, so
 * each insert's overlap check reads only the claims that end after it starts: a profile's 2,000
 * past classes given to another account read a few rows each, not every one already written.
 */
export function deriveClaims(t: StaffedTables, where: string): string {
  return `INSERT INTO core_staff_time (${CLAIM_COLUMNS}) ${selectClaims(t, where)} ORDER BY starts`;
}

/** The trigger names one staffed object owns: on its table, its account's and its kind's. */
function staffedTriggerNamesUnfitted(
  t: Pick<StaffedTables, "table" | "account" | "margins" | "required" | "times">,
): string[] {
  return [
    `${t.table}__staffed_ins`,
    `${t.table}__staffed_upd`,
    `${t.table}__staffed_del`,
    ...(t.account
      ? [
          `${t.account.table}__staffs_${t.table}_ins`,
          `${t.account.table}__staffs_${t.table}_upd`,
          `${t.account.table}__staffs_${t.table}_del`,
        ]
      : []),
    ...payLockTriggerNames(t),
    ...marginTriggerNames(t),
    ...requiredTriggerNames(t),
    ...timesTriggerNames(t),
  ];
}

/** staffedTriggerNames with each name fitted to an identifier (naming.ts `fitName`). */
function staffedTriggerNames(
  t: Pick<StaffedTables, "table" | "account" | "margins" | "required" | "times">,
): string[] {
  return staffedTriggerNamesUnfitted(t).map(fitName);
}

/** The triggers copying a shift's times from its record (ADR 0751): on its table and the record's. */
function timesTriggerNamesUnfitted(t: Pick<StaffedTables, "table" | "times">): string[] {
  if (!t.times) return [];
  const on = `${t.times.table}__times_${t.table}`;
  return [`${t.table}__times_ins`, `${t.table}__times_upd`, `${on}_ins`, `${on}_upd`];
}

/** timesTriggerNames with each name fitted to an identifier (naming.ts `fitName`). */
function timesTriggerNames(t: Pick<StaffedTables, "table" | "times">): string[] {
  return timesTriggerNamesUnfitted(t).map(fitName);
}

/** The triggers following a kind's minutes (ADR 0760), on the kind's table. */
function marginTriggerNamesUnfitted(t: Pick<StaffedTables, "table" | "margins">): string[] {
  if (!t.margins) return [];
  const on = `${t.margins.table}__margins_${t.table}`;
  return [`${on}_ins`, `${on}_upd`, `${on}_del`];
}

/** marginTriggerNames with each name fitted to an identifier (naming.ts `fitName`). */
function marginTriggerNames(t: Pick<StaffedTables, "table" | "margins">): string[] {
  return marginTriggerNamesUnfitted(t).map(fitName);
}

/** The triggers keeping a required account (ADR 0760), on the account holder's table. */
function requiredTriggerNamesUnfitted(
  t: Pick<StaffedTables, "table" | "account" | "required">,
): string[] {
  if (!t.required || !t.account) return [];
  const on = `${t.account.table}__requires_${t.table}`;
  return [`${on}_ins`, `${on}_upd`, `${on}_del`];
}

/** requiredTriggerNames with each name fitted to an identifier (naming.ts `fitName`). */
function requiredTriggerNames(t: Pick<StaffedTables, "table" | "account" | "required">): string[] {
  return requiredTriggerNamesUnfitted(t).map(fitName);
}

/** The pay lock's trigger names (ADR 0627): on the object's table, and on its account's table. */
function payLockTriggerNamesUnfitted(t: Pick<StaffedTables, "table" | "account">): string[] {
  return [
    `${t.table}__paylock_ins`,
    `${t.table}__paylock_upd`,
    `${t.table}__paylock_del`,
    `${t.table}__paylock_mark`,
    ...(t.account
      ? [
          `${t.account.table}__paylock_${t.table}_ins`,
          `${t.account.table}__paylock_${t.table}_upd`,
          `${t.account.table}__paylock_${t.table}_del`,
        ]
      : []),
  ];
}

/** payLockTriggerNames with each name fitted to an identifier (naming.ts `fitName`). */
function payLockTriggerNames(t: Pick<StaffedTables, "table" | "account">): string[] {
  return payLockTriggerNamesUnfitted(t).map(fitName);
}

/** Whether the datetime `expr` falls in a locked pay period (by its start, half-open). */
const inLockedPeriod = (expr: string, pg: boolean) =>
  `EXISTS (SELECT 1 FROM core_pay_period pp WHERE pp.state IN ('locking', 'locked') ` +
  `AND pp.ends > ${unixSeconds(expr, pg)} ` +
  `AND pp.starts <= ${unixSeconds(expr, pg)})`;

/**
 * The pay lock (stage 45 step 6, ADR 0627): a shift whose start is inside a locked pay period
 * keeps its person, its times, its kind and whether it is live (in a live state and out of the
 * Trash), for every writer, so a locked period's lines always agree with the roster. D1 runs with
 * recursive triggers off: a REPLACE (an insert) or an UPDATE OR REPLACE (an id change) that would
 * delete a locked shift's row without a delete trigger is refused before it runs. On the account's
 * table (a coach profile), the account of a profile on a locked shift does not change, and a
 * profile that is not in the Trash is not deleted (one in the Trash may be purged).
 */
function createPayLockTriggers(t: StaffedTables): string[] {
  const pg = t.pg === true;
  const [ins, upd, del, mark, holderIns, holderUpd, holderDel] = payLockTriggerNames(t);
  const table = ident(t.table);
  const col = (alias: string, c: string) => `${alias}.${ident(c)}`;
  const states = t.live.map(literal).join(", ");
  const live = (alias: string) =>
    `(${alias}.deleted_at IS NULL AND ${col(alias, t.state)} IN (${states}))`;
  const lockedRow = (alias: string) =>
    `${live(alias)} AND ${inLockedPeriod(col(alias, t.starts), pg)}`;
  const raise = "core_pay_period_locked";
  const not = (a: string, b: string) => differs(a, b, pg);
  const changed = [
    not("OLD.id", "NEW.id"),
    not(col("OLD", t.who), col("NEW", t.who)),
    not(col("OLD", t.starts), col("NEW", t.starts)),
    not(col("OLD", t.ends), col("NEW", t.ends)),
    ...(t.kind ? [not(col("OLD", t.kind), col("NEW", t.kind))] : []),
    not("(OLD.deleted_at IS NULL)", "(NEW.deleted_at IS NULL)"),
    not(`(${col("OLD", t.state)} IN (${states}))`, `(${col("NEW", t.state)} IN (${states}))`),
  ].join(" OR ");
  const replaced = (id: string) =>
    `EXISTS (SELECT 1 FROM ${table} r WHERE r.id = ${id} AND ${lockedRow("r")})`;
  const out = [
    createTrigger(
      {
        name: ins as string,
        timing: "BEFORE",
        event: "INSERT",
        table: t.table,
        steps: [{ raise, where: `(${lockedRow("NEW")}) OR ${replaced("NEW.id")}` }],
      },
      pg,
    ),
    createTrigger(
      {
        name: upd as string,
        timing: "BEFORE",
        event: "UPDATE",
        table: t.table,
        steps: [
          {
            raise,
            where: `((${live("OLD")} OR ${live("NEW")}) AND (${changed}) AND (${inLockedPeriod(col("OLD", t.starts), pg)} OR ${inLockedPeriod(col("NEW", t.starts), pg)})) OR (${not("OLD.id", "NEW.id")} AND ${replaced("NEW.id")})`,
          },
        ],
      },
      pg,
    ),
    createTrigger(
      {
        name: del as string,
        timing: "BEFORE",
        event: "DELETE",
        table: t.table,
        steps: [{ raise, where: lockedRow("OLD") }],
      },
      pg,
    ),
    // A not-worked mark follows its shift: its start (and id) kept current when the shift moves,
    // so the mark's own lock and a lock's fingerprint read where the shift is now.
    createTrigger(
      {
        name: mark as string,
        timing: "AFTER",
        event: "UPDATE",
        of: ["id", ident(t.starts)],
        table: t.table,
        steps: [
          `UPDATE core_staff_not_worked SET record_id = NEW.id, starts = coalesce(${unixSeconds(col("NEW", t.starts), pg)}, starts) WHERE object_type = ${literal(t.object)} AND record_id = OLD.id`,
        ],
      },
      pg,
    ),
  ];
  if (t.account && holderIns && holderUpd && holderDel) {
    const holder = ident(t.account.table);
    const account = ident(t.account.column);
    const lockedOf = (where: string) =>
      `EXISTS (SELECT 1 FROM ${holder} h JOIN ${table} r ON ${col("r", t.who)} = h.id WHERE (${where}) AND ${lockedRow("r")})`;
    out.push(
      createTrigger(
        {
          name: holderIns,
          timing: "BEFORE",
          event: "INSERT",
          table: t.account.table,
          steps: [
            {
              raise,
              where: lockedOf(
                `(h.id = NEW.id AND ${not(`h.${account}`, `NEW.${account}`)}) OR (h.id != NEW.id AND NEW.${account} IS NOT NULL AND h.${account} = NEW.${account})`,
              ),
            },
          ],
        },
        pg,
      ),
      createTrigger(
        {
          name: holderUpd,
          timing: "BEFORE",
          event: "UPDATE",
          table: t.account.table,
          when: `${not("OLD.id", "NEW.id")} OR ${not(`OLD.${account}`, `NEW.${account}`)}`,
          steps: [
            {
              raise,
              where: lockedOf(
                `h.id = OLD.id OR h.id = NEW.id OR (NEW.${account} IS NOT NULL AND h.${account} = NEW.${account})`,
              ),
            },
          ],
        },
        pg,
      ),
      createTrigger(
        {
          name: holderDel,
          timing: "BEFORE",
          event: "DELETE",
          table: t.account.table,
          steps: [{ raise, where: `OLD.deleted_at IS NULL AND ${lockedOf("h.id = OLD.id")}` }],
        },
        pg,
      ),
    );
  }
  return out.flat();
}

/** DROP statements for an object's triggers (safe when they do not exist). */
export function dropStaffedTriggers(
  t: Pick<StaffedTables, "table" | "account" | "margins" | "required" | "times" | "pg">,
): string[] {
  return staffedTriggerNames(t).map((name) => dropTrigger(name, t.pg === true));
}

/** CREATE TRIGGER statements keeping an object's claims (run after its columns exist). */
export function createStaffedTriggers(t: StaffedTables): string[] {
  const pg = t.pg === true;
  const object = literal(t.object);
  const [ins, upd, del, holderIns, holderUpd, holderDel] = staffedTriggerNames({
    table: t.table,
    account: t.account,
  }).filter((n) => !n.includes("__paylock_"));
  const clear = (keys: string) =>
    `DELETE FROM core_staff_time WHERE object_type = ${object} AND record_id IN (${keys})`;
  // Every column the claim reads, and the id (an id update moves the claim); the kind too when
  // the margins are read through it.
  const columns = [
    ...new Set([
      "id",
      "deleted_at",
      t.who,
      t.starts,
      t.ends,
      t.state,
      ...(t.margins ? [t.margins.kind] : []),
    ]),
  ].map(ident);
  const s = (column: string) => seconds(column, pg);
  const liveRow =
    `r.id = NEW.id AND r.deleted_at IS NULL ` +
    `AND r.${ident(t.state)} IN (${t.live.map(literal).join(", ")})`;
  // A live shift whose end is at or before its start is refused, whoever writes it (it would
  // claim nothing, and so could sit inside another of its person's shifts).
  const backwards: TriggerStep[] = [
    {
      raise: "core_staff_time_backwards",
      from: `${ident(t.table)} r`,
      where:
        `${liveRow} AND ${s(t.starts)} IS NOT NULL AND ${s(t.ends)} IS NOT NULL ` +
        `AND ${s(t.ends)} <= ${s(t.starts)}`,
    },
    // A time written that the database cannot read (`T99:00`, by a path that checks no pattern)
    // would claim nothing the same way (stage 49 step 2 review): refused too. (A Postgres
    // `timestamptz` holds no such time.)
    {
      raise: "core_staff_time_unreadable",
      from: `${ident(t.table)} r`,
      where:
        `${liveRow} AND ((r.${ident(t.starts)} IS NOT NULL AND ${s(t.starts)} IS NULL) ` +
        `OR (r.${ident(t.ends)} IS NOT NULL AND ${s(t.ends)} IS NULL))`,
    },
  ];
  // A live shift that has not ended, naming a profile that holds no account, when the account is
  // required (ADR 0760): it would escape the claim. A shift with nobody on it is not refused.
  const noAccount: TriggerStep[] =
    t.required && t.account
      ? [
          {
            raise: "core_staff_time_no_account",
            from: `${ident(t.table)} r LEFT JOIN ${ident(t.account.table)} p ON p.id = r.${ident(t.who)}`,
            where:
              `${liveRow} ` +
              `AND r.${ident(t.who)} IS NOT NULL AND r.${ident(t.who)} != '' ` +
              `AND (p.${ident(t.account.column)} IS NULL OR p.${ident(t.account.column)} = '') ` +
              `AND ${notEnded(t)}`,
          },
        ]
      : [];
  const out = [
    createTrigger(
      {
        name: ins as string,
        timing: "AFTER",
        event: "INSERT",
        table: t.table,
        steps: [...backwards, ...noAccount, clear("NEW.id"), deriveClaims(t, "r.id = NEW.id")],
      },
      pg,
    ),
    createTrigger(
      {
        name: upd as string,
        timing: "AFTER",
        event: "UPDATE",
        of: columns,
        table: t.table,
        steps: [
          ...backwards,
          ...noAccount,
          clear("OLD.id, NEW.id"),
          deriveClaims(t, "r.id = NEW.id"),
        ],
      },
      pg,
    ),
    createTrigger(
      {
        name: del as string,
        timing: "AFTER",
        event: "DELETE",
        table: t.table,
        steps: [clear("OLD.id")],
      },
      pg,
    ),
  ];
  if (t.account && holderIns && holderUpd && holderDel) {
    const who = `r.${ident(t.who)}`;
    const shiftsOf = (ids: string) =>
      `SELECT r.id FROM ${ident(t.table)} r WHERE ${who} IN (${ids}) AND r.deleted_at IS NULL`;
    const rederive = (ids: string) => [clear(shiftsOf(ids)), deriveClaims(t, `${who} IN (${ids})`)];
    out.push(
      createTrigger(
        {
          name: holderIns,
          timing: "AFTER",
          event: "INSERT",
          table: t.account.table,
          steps: rederive("NEW.id"),
        },
        pg,
      ),
      createTrigger(
        {
          name: holderUpd,
          timing: "AFTER",
          event: "UPDATE",
          of: ["id", ident(t.account.column)],
          table: t.account.table,
          steps: rederive("OLD.id, NEW.id"),
        },
        pg,
      ),
      createTrigger(
        {
          name: holderDel,
          timing: "AFTER",
          event: "DELETE",
          table: t.account.table,
          steps: rederive("OLD.id"),
        },
        pg,
      ),
    );
  }
  return [
    ...out.flat(),
    ...createPayLockTriggers(t),
    ...createMarginTriggers(t),
    ...createRequiredTriggers(t),
    ...createTimesTriggers(t),
  ];
}

/**
 * Times that follow (ADR 0751). On the record's table (a visit): inserted (a REPLACE too) or given
 * other times, a zone or a kind, its values are copied onto every shift naming it, in or out of the
 * Trash, in that statement; each shift's own triggers then derive its claim, and core_staff_time's
 * refuse the whole statement when one would overlap another of its person's. On the shift's table:
 * inserted, pointed at another record, or its own copies written by some other path, they are
 * copied from its record again. Only rows that differ are written, so the two never loop (and D1
 * runs with recursive triggers off; Postgres fires the copy's own triggers, which find nothing
 * left to write).
 */
function createTimesTriggers(t: StaffedTables): string[] {
  if (!t.times) return [];
  const pg = t.pg === true;
  const [ins, upd, parentIns, parentUpd] = timesTriggerNames(t) as [string, string, string, string];
  const shift = ident(t.table);
  const record = ident(t.times.table);
  const link = ident(t.times.link);
  const columns = t.times.columns.map(([mine, theirs]) => [ident(mine), ident(theirs)] as const);
  const set = (from: string) => columns.map(([m, r]) => `${m} = ${from}.${r}`).join(", ");
  const differ = (row: string, from: string) =>
    columns.map(([m, r]) => differs(`${row}${m}`, `${from}.${r}`, pg)).join(" OR ");
  const toShifts = `UPDATE ${shift} SET ${set("NEW")} WHERE ${link} = NEW.id AND (${differ("", "NEW")})`;
  // A shift naming no record (a raw insert, or a link to one deleted for good) has no times to
  // take: refused, rather than left with whatever times it was given (the review of PR #419).
  const fromRecord: TriggerStep[] = [
    {
      raise: "core_staff_times_no_record",
      where: `NEW.${link} IS NULL OR NOT EXISTS (SELECT 1 FROM ${record} p WHERE p.id = NEW.${link})`,
    },
    `UPDATE ${shift} SET ${columns.map(([m, r]) => `${m} = (SELECT p.${r} FROM ${record} p WHERE p.id = NEW.${link})`).join(", ")} ` +
      `WHERE id = NEW.id AND EXISTS (SELECT 1 FROM ${record} p WHERE p.id = NEW.${link} AND (${differ("NEW.", "p")}))`,
  ];
  const watched = [...new Set([t.times.link, ...t.times.columns.map(([m]) => m)])].map(ident);
  const theirs = [...new Set(["id", ...t.times.columns.map(([, r]) => r)])].map(ident);
  return [
    createTrigger(
      { name: ins, timing: "AFTER", event: "INSERT", table: t.table, steps: fromRecord },
      pg,
    ),
    createTrigger(
      {
        name: upd,
        timing: "AFTER",
        event: "UPDATE",
        of: watched,
        table: t.table,
        steps: fromRecord,
      },
      pg,
    ),
    createTrigger(
      {
        name: parentIns,
        timing: "AFTER",
        event: "INSERT",
        table: t.times.table,
        steps: [toShifts],
      },
      pg,
    ),
    createTrigger(
      {
        name: parentUpd,
        timing: "AFTER",
        event: "UPDATE",
        of: theirs,
        table: t.times.table,
        steps: [toShifts],
      },
      pg,
    ),
  ].flat();
}

/**
 * The shifts of `t` whose times differ from their record's, given its times again (ADR 0751): an
 * object that newly declares `timesFrom` over records written before. Run once the triggers exist,
 * so each claim follows (and core_staff_time refuses a copy that would double-book someone).
 */
export function syncTimes(t: StaffedTables): CompiledQuery[] {
  if (!t.times) return [];
  const shift = ident(t.table);
  const record = ident(t.times.table);
  const link = `${shift}.${ident(t.times.link)}`;
  const columns = t.times.columns.map(([mine, theirs]) => [ident(mine), ident(theirs)] as const);
  return [
    CompiledQuery.raw(
      `UPDATE ${shift} SET ${columns.map(([m, r]) => `${m} = (SELECT p.${r} FROM ${record} p WHERE p.id = ${link})`).join(", ")} ` +
        `WHERE EXISTS (SELECT 1 FROM ${record} p WHERE p.id = ${link} AND (${columns.map(([m, r]) => differs(`${shift}.${m}`, `p.${r}`, t.pg === true)).join(" OR ")}))`,
    ),
  ];
}

/**
 * On the kind's table (ADR 0760): a kind inserted (a REPLACE too), deleted, or given other minutes
 * or another id derives again the claims of its shifts that have not ended, so a service's new
 * buffer holds from now on; one that would reach another shift is refused by core_staff_time's
 * triggers. Shifts that have ended keep the claim they had: history is never refused.
 */
function createMarginTriggers(t: StaffedTables): string[] {
  if (!t.margins) return [];
  const pg = t.pg === true;
  const [ins, upd, del] = marginTriggerNames(t) as [string, string, string];
  const object = literal(t.object);
  const of = (ids: string) =>
    `r.${ident(t.margins?.kind as string)} IN (${ids}) AND ${notEnded(t)}`;
  const rederive = (ids: string) => [
    `DELETE FROM core_staff_time WHERE object_type = ${object} AND record_id IN (SELECT r.id FROM ${ident(t.table)} r WHERE ${of(ids)} AND r.deleted_at IS NULL)`,
    deriveClaims(t, of(ids)),
  ];
  const watched = [
    ...new Set(["id", t.margins.before, t.margins.after].filter((c): c is string => !!c)),
  ].map(ident);
  const kind = t.margins.table;
  return [
    createTrigger(
      { name: ins, timing: "AFTER", event: "INSERT", table: kind, steps: rederive("NEW.id") },
      pg,
    ),
    createTrigger(
      {
        name: upd,
        timing: "AFTER",
        event: "UPDATE",
        of: watched,
        table: kind,
        steps: rederive("OLD.id, NEW.id"),
      },
      pg,
    ),
    createTrigger(
      { name: del, timing: "AFTER", event: "DELETE", table: kind, steps: rederive("OLD.id") },
      pg,
    ),
  ].flat();
}

/**
 * On the account holder's table, when the account is required (ADR 0760): a profile that a live
 * shift not yet ended names never ends up holding no account (inserted or replaced without one,
 * its account cleared), and is never given another id or deleted for good from under it.
 */
function createRequiredTriggers(t: StaffedTables): string[] {
  if (!t.required || !t.account) return [];
  const pg = t.pg === true;
  const [ins, upd, del] = requiredTriggerNames(t) as [string, string, string];
  const account = ident(t.account.column);
  const named = (id: string) =>
    `EXISTS (SELECT 1 FROM ${ident(t.table)} r WHERE r.${ident(t.who)} = ${id} ` +
    `AND r.deleted_at IS NULL AND r.${ident(t.state)} IN (${t.live.map(literal).join(", ")}) ` +
    `AND ${notEnded(t)})`;
  const none = `(NEW.${account} IS NULL OR NEW.${account} = '')`;
  const raise = "core_staff_time_no_account";
  const holder = t.account.table;
  return [
    createTrigger(
      {
        name: ins,
        timing: "AFTER",
        event: "INSERT",
        table: holder,
        steps: [{ raise, where: `${none} AND ${named("NEW.id")}` }],
      },
      pg,
    ),
    createTrigger(
      {
        name: upd,
        timing: "AFTER",
        event: "UPDATE",
        of: ["id", account],
        table: holder,
        steps: [
          {
            raise,
            where: `(${none} AND ${named("NEW.id")}) OR (${differs("OLD.id", "NEW.id", pg)} AND ${named("OLD.id")})`,
          },
        ],
      },
      pg,
    ),
    createTrigger(
      {
        name: del,
        timing: "AFTER",
        event: "DELETE",
        table: holder,
        steps: [{ raise, where: named("OLD.id") }],
      },
      pg,
    ),
  ].flat();
}

/** A claim's latest end among its account's earlier claims (a window over a CTE of claims). */
const PREVIOUS_END =
  "MAX(ends) OVER (PARTITION BY account_id ORDER BY starts, object_type, record_id " +
  "ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING)";

/**
 * Every claim of an object derived again from its rows (installing, an upgrade, a changed
 * declaration), in order of start. This also heals a claim a raw REPLACE left behind (its row is
 * gone, so it is not derived again). Shifts that overlap an earlier one of the same account, or
 * another object's claim, are left without a claim: the reconcile refused the plan if any of them
 * has not ended (clashQuery), so these are past shifts that clashed before the claim existed,
 * reported by the reconcile and never written over.
 */
export function resyncClaims(t: StaffedTables): CompiledQuery[] {
  return [
    CompiledQuery.raw("DELETE FROM core_staff_time WHERE object_type = ?", [t.object]),
    CompiledQuery.raw(
      `WITH d AS MATERIALIZED (${selectClaims(t, "1 = 1")}), ` +
        `w AS (SELECT d.*, ${PREVIOUS_END} AS prev_end FROM d) ` +
        `INSERT INTO core_staff_time (${CLAIM_COLUMNS}) ` +
        `SELECT ${CLAIM_COLUMNS} FROM w ` +
        "WHERE (prev_end IS NULL OR prev_end <= starts) AND NOT EXISTS (" +
        "SELECT 1 FROM core_staff_time c WHERE c.account_id = w.account_id " +
        `AND c.object_type != ${literal(t.object)} AND c.ends > w.starts AND c.starts < w.ends) ` +
        "ORDER BY starts",
    ),
  ];
}

/** An object's claims dropped (its declaration removed, or the object hidden or renamed). */
export function dropClaims(object: string): CompiledQuery {
  return CompiledQuery.raw("DELETE FROM core_staff_time WHERE object_type = ?", [object]);
}

/** A shift that would clash with an earlier one once `t`'s claims are derived. */
export interface ClashRow {
  object_type: string;
  record_id: string;
  starts: number;
  ends: number;
  other_object: string;
  other: string;
  other_starts: number;
  other_ends: number;
  /** How many shifts clash in all. */
  total: number;
}

/**
 * The shifts that would clash once `t`'s claims are derived (ADR 0621): with an earlier one of
 * their account among its own rows, or with another object's claim already held. One pass per
 * account in order of start (a running latest end), never a pair of every two shifts; each clash
 * is named with the earliest shift it overlaps. Clashes involving a shift that has not ended (by
 * `now`, unix seconds) come first. Read before the triggers are built.
 */
export function clashQuery(t: StaffedTables, now: number, limit = 5): string {
  const object = literal(t.object);
  return (
    `WITH d AS MATERIALIZED (${selectClaims(t, "1 = 1")}), ` +
    "o AS MATERIALIZED (SELECT object_type, record_id, account_id, starts, ends FROM d " +
    "UNION ALL SELECT object_type, record_id, account_id, starts, ends FROM core_staff_time " +
    `WHERE object_type != ${object} AND account_id IN (SELECT account_id FROM d)), ` +
    `w AS (SELECT o.*, ${PREVIOUS_END} AS prev_end FROM o), ` +
    "f AS (SELECT * FROM w WHERE prev_end > starts), " +
    "p AS (SELECT f.object_type, f.record_id, f.starts, f.ends, b.object_type AS other_object, " +
    "b.record_id AS other, b.starts AS other_starts, b.ends AS other_ends, " +
    "ROW_NUMBER() OVER (PARTITION BY f.object_type, f.record_id ORDER BY b.starts, b.record_id) AS n " +
    "FROM f JOIN o b ON b.account_id = f.account_id AND b.ends > f.starts AND b.starts < f.ends " +
    "AND NOT (b.object_type = f.object_type AND b.record_id = f.record_id) " +
    "AND (b.starts < f.starts OR (b.starts = f.starts AND (b.object_type, b.record_id) < (f.object_type, f.record_id)))) " +
    "SELECT object_type, record_id, starts, ends, other_object, other, other_starts, other_ends, " +
    `count(*) OVER () AS total FROM p WHERE n = 1 AND (object_type = ${object} OR other_object = ${object}) ` +
    `ORDER BY ${t.pg ? "greatest" : "max"}(ends, other_ends) > ${Math.floor(now)} DESC, starts LIMIT ${limit}`
  );
}
