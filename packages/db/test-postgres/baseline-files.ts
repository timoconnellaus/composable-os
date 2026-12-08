// The Postgres baseline's files (packages/db/postgres), read at build time, and the statements that
// build a fresh schema from them in order: the generated tables, the generated seed rows, search,
// the views, then each area's triggers (README.md beside them).
import { splitPostgresStatements } from "../testing/postgres.ts";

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

/** Every statement of the baseline, in the order it applies. */
export const baselineStatements = (): string[] => [
  ...splitPostgresStatements(read("baseline.sql")),
  ...splitPostgresStatements(read("seeds.sql")),
  ...splitPostgresStatements(read("search.sql")),
  ...splitPostgresStatements(read("views.sql")),
  ...triggerFiles.flatMap((name) => splitPostgresStatements(read(name))),
];
