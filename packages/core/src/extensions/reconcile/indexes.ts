// The names and definitions of the indexes the schema reconciler (`../reconciler.ts`) owns:
// its plain indexes' names, and the unique and code word indexes an object declares.
import { fitName, ident } from "../naming.ts";
import type { ObjectState, SchemaState } from "../schema.ts";
import { sqlString } from "./ddl.ts";

/** The longest name Postgres keeps (NAMEDATALEN - 1); a longer one is cut, silently. */
export const POSTGRES_NAME_MAX = 63;

/**
 * An index's name as the database keeps it: on Postgres a name past 63 bytes is fitted (cut and
 * ended with a hash, as `fitName` does), so the name the reconciler compares with the catalogue is
 * the one Postgres stores, and a reconcile run twice finds its indexes. Unchanged on SQLite.
 */
export function indexName(name: string): string {
  if (name.length <= POSTGRES_NAME_MAX) return name;
  let hash = 0x811c9dc5;
  for (let i = 0; i < name.length; i += 1) {
    hash ^= name.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return ident(`${name.slice(0, POSTGRES_NAME_MAX - 9)}_${hash.toString(16).padStart(8, "0")}`);
}

/** A declared uniqueness rule's partial index (ADR 0502): its name, columns and condition. */
export function uniqueIndexes(state: SchemaState, object: ObjectState, ext: string) {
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
    const emptyColumn = rule.whenEmpty === undefined ? null : columnOf(rule.whenEmpty);
    if (columns.some((c) => c === null) || (rule.states && !stateColumn)) return;
    if (rule.whenEmpty !== undefined && !emptyColumn) return;
    const named = (columns as string[]).map((c) => ident(c));
    const filled = named.map((c) => `${c} IS NOT NULL`);
    const states = rule.states
      ? [`${ident(stateColumn as string)} IN (${rule.states.map(sqlString).join(", ")})`]
      : [];
    const empty = emptyColumn ? [`${ident(emptyColumn)} IS NULL`] : [];
    const where = ["deleted_at IS NULL", ...filled, ...states, ...empty].join(" AND ");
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
export function codeWordIndexes(state: SchemaState, object: ObjectState, ext: string) {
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

/** Eight hex digits naming a rule's index (FNV-1a): a changed rule is a new index. */
export function shortHash(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}
