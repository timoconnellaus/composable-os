// What the Kysely table types in src/schema.ts say about each core table's columns (stage 67 step
// 3): each column's declared type as written (the select side of a ColumnType) and its doc comment,
// read with the TypeScript compiler so that aliases (Timestamp, JsonText, BoolColumn …) are seen by
// name, as a person reading the file sees them.
import ts from "typescript";

export interface KyselyColumn {
  /** The type as written in the interface (e.g. "Defaulted<Timestamp | null>"). */
  written: string;
  /** The select type with ColumnType, Generated and Defaulted unwrapped. */
  select: string;
  /** The doc comment on the property, if any. */
  doc: string;
}

export type KyselyTables = Map<string, Map<string, KyselyColumn>>;

const WRAPPERS = new Set(["ColumnType", "Generated", "Defaulted", "GeneratedAlways"]);

function selectType(node: ts.TypeNode, source: ts.SourceFile): string {
  if (
    ts.isTypeReferenceNode(node) &&
    WRAPPERS.has(node.typeName.getText(source)) &&
    node.typeArguments?.[0]
  ) {
    return selectType(node.typeArguments[0], source);
  }
  return node.getText(source).replace(/\s+/g, " ");
}

/** The tables of `CoreDatabase` in `schemaFile`, with their columns. */
export function readKyselyTables(schemaFile: string): KyselyTables {
  const program = ts.createProgram([schemaFile], {
    noEmit: true,
    strict: true,
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    allowImportingTsExtensions: true,
  });
  const checker = program.getTypeChecker();
  const source = program.getSourceFile(schemaFile);
  if (!source) throw new Error(`cannot read ${schemaFile}`);
  const interfaces = new Map<string, ts.InterfaceDeclaration | ts.TypeAliasDeclaration>();
  ts.forEachChild(source, (node) => {
    if (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node))
      interfaces.set(node.name.text, node);
  });
  const database = interfaces.get("CoreDatabase");
  if (!database || !ts.isInterfaceDeclaration(database))
    throw new Error("no CoreDatabase interface");
  const tables: KyselyTables = new Map();
  for (const member of database.members) {
    if (!ts.isPropertySignature(member) || !member.type) continue;
    const table = member.name.getText(source);
    const columns = new Map<string, KyselyColumn>();
    const type = checker.getTypeFromTypeNode(member.type);
    for (const property of checker.getPropertiesOfType(type)) {
      const declaration = property.declarations?.[0];
      if (!declaration || !ts.isPropertySignature(declaration) || !declaration.type) {
        // A property from a mapped or computed type: the checker's text is all there is.
        const t = checker.getTypeOfSymbol(property);
        const text = checker.typeToString(t);
        columns.set(property.name, { written: text, select: text, doc: "" });
        continue;
      }
      const file = declaration.getSourceFile();
      columns.set(property.name, {
        written: declaration.type.getText(file).replace(/\s+/g, " "),
        select: selectType(declaration.type, file),
        doc: ts
          .displayPartsToString(property.getDocumentationComment(checker))
          .replace(/\s+/g, " "),
      });
    }
    tables.set(table, columns);
  }
  return tables;
}
