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

export const RECORD_HELD = "core_record_held";

/** The tables and columns one record point holds. */
export interface HoldTables {
  /** The record's registry name (core_record_acceptance.object). */
  object: string;
  table: string;
  columns: readonly string[];
  lists: readonly { table: string; via: string; columns: readonly string[] }[];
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
  return holdTriggerNames(t).map((name) => `DROP TRIGGER IF EXISTS ${ident(name)}`);
}

/** CREATE TRIGGER statements holding what an acceptance of a record covers. */
export function createHoldTriggers(t: HoldTables): string[] {
  const [own, ...rest] = holdTriggerNames(t).map(ident);
  const accepted = (id: string) =>
    `EXISTS (SELECT 1 FROM core_record_acceptance a WHERE a.object = ${literal(t.object)} AND a.record_id = ${id})`;
  const refuse = `SELECT RAISE(ABORT, '${RECORD_HELD}');`;
  const changed = (columns: readonly string[]) =>
    columns.map((c) => `NEW.${ident(c)} IS NOT OLD.${ident(c)}`).join(" OR ");
  const out: string[] = [];
  if (t.columns.length) {
    out.push(
      `CREATE TRIGGER ${own} BEFORE UPDATE OF ${t.columns.map(ident).join(", ")} ON ${ident(t.table)} ` +
        `WHEN (${changed(t.columns)}) AND ${accepted("OLD.id")} BEGIN ${refuse} END`,
    );
  }
  t.lists.forEach((list, i) => {
    const upd = rest[i * 2] as string;
    const ins = rest[i * 2 + 1] as string;
    const via = ident(list.via);
    const watched = [...new Set([list.via, ...list.columns])];
    out.push(
      `CREATE TRIGGER ${upd} BEFORE UPDATE OF ${watched.map(ident).join(", ")} ON ${ident(list.table)} ` +
        `WHEN ((${changed(list.columns)}) AND ${accepted(`OLD.${via}`)}) ` +
        `OR (NEW.${via} IS NOT OLD.${via} AND (${accepted(`OLD.${via}`)} OR ${accepted(`NEW.${via}`)})) ` +
        `BEGIN ${refuse} END`,
      `CREATE TRIGGER ${ins} BEFORE INSERT ON ${ident(list.table)} ` +
        `WHEN NEW.${via} IS NOT NULL AND ${accepted(`NEW.${via}`)} BEGIN ${refuse} END`,
    );
  });
  return out;
}
