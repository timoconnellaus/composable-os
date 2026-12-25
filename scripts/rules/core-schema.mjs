// A core column is written in three places by hand: its migration, the type map
// (packages/db/postgres/types.tsv, which packages/db/test/baseline.test.ts holds to the database)
// and the Kysely types, in SQLite's shapes (schema.ts) and in Postgres's (schema-postgres.ts). This
// holds the last two to the map, so a migration that leaves one out fails here.
import ts from "typescript";

export const why =
  "A migration that adds or removes a column changes packages/db/postgres/types.tsv, packages/db/src/schema.ts and packages/db/src/schema-postgres.ts with it.";

const MAP = "packages/db/postgres/types.tsv";
const TYPES = ["packages/db/src/schema.ts", "packages/db/src/schema-postgres.ts"];

/** The type map's columns, by table. */
export function mappedColumns(tsv) {
  const tables = new Map();
  for (const line of tsv.split("\n")) {
    if (!line || line.startsWith("#") || line.startsWith("table\t")) continue;
    const [table, column] = line.split("\t");
    if (!tables.has(table)) tables.set(table, new Set());
    tables.get(table).add(column);
  }
  return tables;
}

/** The tables of a file's database interface (`…Database`), each with its columns and its line. */
export function typedColumns(file, source) {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const interfaces = new Map();
  for (const node of tree.statements)
    if (ts.isInterfaceDeclaration(node)) interfaces.set(node.name.text, node);
  const membersOf = (node) => {
    const names = new Set();
    for (const clause of node.heritageClauses ?? [])
      for (const type of clause.types) {
        const base = interfaces.get(type.expression.getText());
        if (base) for (const name of membersOf(base)) names.add(name);
      }
    for (const member of node.members) if (member.name) names.add(member.name.text);
    return names;
  };
  const tables = new Map();
  for (const [name, node] of interfaces) {
    if (!name.endsWith("Database")) continue;
    for (const member of node.members) {
      const type = member.type;
      if (!member.name || !type) continue;
      const own = ts.isTypeLiteralNode(type) ? type : interfaces.get(type.getText());
      if (!own) continue;
      const line = tree.getLineAndCharacterOfPosition(own.getStart()).line + 1;
      tables.set(member.name.text, {
        line,
        columns: ts.isTypeLiteralNode(own)
          ? new Set(own.members.map((m) => m.name?.text).filter(Boolean))
          : membersOf(own),
      });
    }
  }
  return tables;
}

/** Where a file's types and the map differ. A view, or a table outside the map, is its own. */
export function differences(file, mapped, typed) {
  const found = [];
  for (const [table, columns] of mapped) {
    const own = typed.get(table);
    if (!own) {
      found.push({ file, line: 1, say: `has no type for the table ${table}` });
      continue;
    }
    for (const column of columns)
      if (!own.columns.has(column))
        found.push({ file, line: own.line, say: `${table} has no ${column}, which ${MAP} has` });
    for (const column of own.columns)
      if (!columns.has(column))
        found.push({ file, line: own.line, say: `${table} has ${column}, which ${MAP} has not` });
  }
  return found;
}

export function find({ read }) {
  const mapped = mappedColumns(read(MAP));
  return TYPES.flatMap((file) => differences(file, mapped, typedColumns(file, read(file))));
}
