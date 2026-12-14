// The Postgres files of packages/db/postgres as statements (stage 67): how a file is split, and the
// baseline a client's schema is made from. The files themselves are read where they are bundled (a
// test reads them with Vite's `?raw`; a Worker that makes schemas is given them), so this module
// reads no file: it is given the text.

/**
 * A file of Postgres statements, split at each `;` that ends a line outside a dollar-quoted body
 * (a function's `$$ … $$`). Comment-only lines are dropped. For the baseline and its hand-ported
 * triggers, which are written one statement per line ending (packages/db/postgres/README.md).
 */
export function splitPostgresStatements(text: string): string[] {
  const out: string[] = [];
  let current: string[] = [];
  let inBody = false;
  for (const line of text.split("\n")) {
    if (!inBody && (line.trim() === "" || line.trimStart().startsWith("--"))) continue;
    current.push(line);
    if ((line.match(/\$\$/g)?.length ?? 0) % 2 === 1) inBody = !inBody;
    if (!inBody && line.trimEnd().endsWith(";")) {
      out.push(current.join("\n").trim().replace(/;$/, ""));
      current = [];
    }
  }
  if (current.join("").trim())
    throw new Error(`a statement does not end with ;: ${current.join("\n").slice(0, 200)}`);
  return out;
}

/** What a client's schema is made from: the baseline's statements in order, and its schema version. */
export interface PostgresBaseline {
  /** Every statement, in the order it applies (README.md, "The order a schema is built in"). */
  statements: readonly string[];
  /** The schema version the baseline equals (`core_meta.schema_version` of a schema made from it). */
  version: number;
}

/** The schema version `baseline.sql`'s generated header says it equals ("(schema version 1870)"). */
export function baselineVersion(baselineSql: string): number {
  const found = /\(schema version (\d+)\)/.exec(baselineSql.slice(0, 2000));
  if (!found?.[1]) throw new Error("baseline.sql does not say which schema version it equals");
  return Number(found[1]);
}

/**
 * The baseline from its files by name (as in packages/db/postgres): the tables, the seed rows,
 * search, the views, then each area's triggers in name order.
 */
export function baselineFrom(files: Readonly<Record<string, string>>): PostgresBaseline {
  const read = (name: string): string => {
    const text = files[name];
    if (text === undefined) throw new Error(`packages/db/postgres/${name} is missing`);
    return text;
  };
  const triggers = Object.keys(files)
    .filter((name) => name.startsWith("triggers/") && name.endsWith(".sql"))
    .sort();
  const baseline = read("baseline.sql");
  return {
    version: baselineVersion(baseline),
    statements: [
      ...splitPostgresStatements(baseline),
      ...splitPostgresStatements(read("seeds.sql")),
      ...splitPostgresStatements(read("search.sql")),
      ...splitPostgresStatements(read("views.sql")),
      ...triggers.flatMap((name) => splitPostgresStatements(read(name))),
    ],
  };
}

/**
 * The migrations after the baseline, from the files by their name in packages/db/postgres
 * (`migrations/NNNN_name.sql`), in name order: each its file name and its statements, as
 * `migrateClientSchema` takes them. Their numbers may be below the baseline's (a block of
 * docs/parallel-work.md claimed before it was cut); each is still after it.
 */
export function migrationsFrom(
  files: Readonly<Record<string, string>>,
): { name: string; queries: string[] }[] {
  return Object.keys(files)
    .filter((name) => /^migrations\/\d{4}_[\w.-]+\.sql$/.test(name))
    .sort()
    .map((name) => ({
      name: name.slice("migrations/".length),
      queries: splitPostgresStatements(files[name] ?? ""),
    }));
}
