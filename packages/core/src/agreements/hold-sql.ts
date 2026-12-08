// The hold on what an acceptance of a record covers (stage 39 step 4, ADR 0753): triggers the schema
// reconciler builds on the tables of an object that declares a record point, so once the record
// has an acceptance (any channel, the office's included) every writer is refused a change of what
// it covers: `record.update`, a tool, an import and the host alike, whatever the statement.
//
// - On the record's own table: an update that changes a held column.
// - On each held list's table (a variation's lines): an update that changes a held column of a
//   record naming an accepted record, or moves a record to or from one; and an insert of a record
//   naming an accepted record (nothing is added to what was approved). Other columns (a line's
//   state, voiding it) stay free.
import { fitName, ident } from "../extensions/naming.ts";
import { createTrigger, differs, dropTrigger } from "../extensions/triggers.ts";

export const RECORD_HELD = "core_record_held";

/** The tables and columns one record point holds. */
export interface HoldTables {
  /** The record's registry name (core_record_acceptance.object). */
  object: string;
  table: string;
  columns: readonly string[];
  lists: readonly { table: string; via: string; columns: readonly string[] }[];
  /** Written for Postgres (stage 67 step 7): PL/pgSQL triggers. SQLite when absent. */
  pg?: boolean | undefined;
}

const literal = (value: string) => `'${value.replace(/'/g, "''")}'`;

/** The names of the triggers an object's hold is made of. */
export function holdTriggerNames(t: HoldTables): string[] {
  return [
    `${t.table}__held_upd`,
    ...t.lists.flatMap((l) => [
      `${l.table}__held_by_${t.table}_upd`,
      `${l.table}__held_by_${t.table}_ins`,
    ]),
  ].map(fitName);
}

/** DROP TRIGGER statements for an object's hold (safe when they do not exist). */
export function dropHoldTriggers(t: HoldTables): string[] {
  return holdTriggerNames(t).map((name) => dropTrigger(name, t.pg === true));
}

/** CREATE TRIGGER statements holding what an acceptance of a record covers. */
export function createHoldTriggers(t: HoldTables): string[] {
  const pg = t.pg === true;
  const [own, ...rest] = holdTriggerNames(t);
  const accepted = (id: string) =>
    `EXISTS (SELECT 1 FROM core_record_acceptance a WHERE a.object = ${literal(t.object)} AND a.record_id = ${id})`;
  const refuse = [{ raise: RECORD_HELD }];
  const changed = (columns: readonly string[]) =>
    columns.map((c) => differs(`NEW.${ident(c)}`, `OLD.${ident(c)}`, pg)).join(" OR ");
  const out: string[][] = [];
  if (t.columns.length && own) {
    out.push(
      createTrigger(
        {
          name: own,
          timing: "BEFORE",
          event: "UPDATE",
          of: t.columns.map(ident),
          table: t.table,
          when: `(${changed(t.columns)}) AND ${accepted("OLD.id")}`,
          steps: refuse,
        },
        pg,
      ),
    );
  }
  t.lists.forEach((list, i) => {
    const upd = rest[i * 2] as string;
    const ins = rest[i * 2 + 1] as string;
    const via = ident(list.via);
    const watched = [...new Set([list.via, ...list.columns])];
    out.push(
      createTrigger(
        {
          name: upd,
          timing: "BEFORE",
          event: "UPDATE",
          of: watched.map(ident),
          table: list.table,
          when:
            `((${changed(list.columns)}) AND ${accepted(`OLD.${via}`)}) ` +
            `OR (${differs(`NEW.${via}`, `OLD.${via}`, pg)} AND (${accepted(`OLD.${via}`)} OR ${accepted(`NEW.${via}`)}))`,
          steps: refuse,
        },
        pg,
      ),
      createTrigger(
        {
          name: ins,
          timing: "BEFORE",
          event: "INSERT",
          table: list.table,
          when: `NEW.${via} IS NOT NULL AND ${accepted(`NEW.${via}`)}`,
          steps: refuse,
        },
        pg,
      ),
    );
  });
  return out.flat();
}
