// The names a Postgres suite's run and its test files share (ADR 1190), read in Node by the
// template's global setup (postgres-template-setup.ts) and in workerd by each file's
// (file-database.ts). No imports: both sides load it.

/** Every database a run makes starts with this, then the run's time and a random part. */
export const RUN_DATABASE_PREFIX = "cos_t_";

/** The schema in the template, and so in every file's database: the file's own schema. */
export const FILE_SCHEMA = "t_file";

/** A run's databases: `cos_t_<time, base 36>_<random>`, its template that and `_tpl`. */
export function runDatabaseName(now = Date.now()): string {
  const random = Math.floor(Math.random() * 0x1_0000_0000).toString(36);
  return `${RUN_DATABASE_PREFIX}${now.toString(36)}_${random}`;
}

/** The template of the run named `run`. */
export const templateOf = (run: string) => `${run}_tpl`;

/** The run a database of a run's belongs to, and when it began (ms); null for any other name. */
export function runOf(database: string): { run: string; startedAt: number } | null {
  const m = /^(cos_t_([0-9a-z]+)_[0-9a-z]+)(_|$)/.exec(database);
  if (!m?.[1] || !m[2]) return null;
  return { run: m[1], startedAt: Number.parseInt(m[2], 36) };
}
