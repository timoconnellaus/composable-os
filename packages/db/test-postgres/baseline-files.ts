// The Postgres baseline's files (packages/db/postgres), read at build time, and the statements that
// build a fresh schema from them in order: the generated tables, the generated seed rows, search,
// the views, then each area's triggers (README.md beside them; `baselineFrom` in
// src/postgres-files.ts holds the order).
import { baselineFrom, type PostgresBaseline } from "../src/postgres-files.ts";

export const files = import.meta.glob<string>("../postgres/**/*.{sql,tsv}", {
  query: "?raw",
  import: "default",
  eager: true,
});

/** A file of packages/db/postgres by its path there. */
export const read = (name: string): string => {
  const text = files[`../postgres/${name}`];
  if (text === undefined) throw new Error(`packages/db/postgres/${name} is missing`);
  return text;
};

/** The trigger files, in name order. */
export const triggerFiles = Object.keys(files)
  .filter((path) => path.startsWith("../postgres/triggers/"))
  .map((path) => path.slice("../postgres/".length))
  .sort();

/** The client baseline's files by their name in packages/db/postgres (the registry's left out). */
const byName = Object.fromEntries(
  Object.entries(files)
    .map(([path, text]) => [path.slice("../postgres/".length), text] as const)
    .filter(([name]) => name !== "registry.sql"),
);

/** The baseline a client's schema is made from, and the schema version it equals. */
export const baseline = (): PostgresBaseline => baselineFrom(byName);

/** Every statement of the baseline, in the order it applies. */
export const baselineStatements = (): string[] => [...baseline().statements];
