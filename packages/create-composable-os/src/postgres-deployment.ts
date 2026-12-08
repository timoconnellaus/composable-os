// A deployment on Postgres, as `cos` meets it (stage 67 step 12): the connection string, read as a
// secret input, and the deployment found by its name whether it is on D1 or on Postgres.
//
// - **The connection string is a secret input, never a flag:** COS_DATABASE_URL, or asked hidden
//   at a terminal. A flag would land in shell history and the process list, so `--database-url`
//   (or a connection string anywhere on the command line) is refused before anything is read.
//   Every secret part of it goes to the redactor at once; it is never printed, never put in the
//   deployment state and never logged. Hyperdrive keeps the password; `cos` holds the string
//   only for the run.
// - **A deployment's kind is what it is.** One on D1 is found by its D1 database's name, as
//   before; one on Postgres by its Hyperdrive configuration, which has that same name
//   (`hyperdriveName`), and its state is read from the database itself. A new install goes on
//   Postgres with `--postgres` or when COS_DATABASE_URL (a fleet: COS_FLEET_DATABASE_URL) is set; otherwise on D1, until the switch.
// - **One connection per database for a run,** ended when the command ends (`closeDatabases`).
import {
  type CloudflareClient,
  ConnectionStringError,
  connectionStringSecrets,
  DATABASE_URL_ENV,
  type DeploymentDatabase,
  type DeploymentState,
  type HyperdriveOrigin,
  locateDeployment,
  parseConnectionString,
  type ReleaseBundle,
} from "@composable-os/release";
import type { Redactor } from "./io.ts";
import type { Deps, Flags } from "./main.ts";

/**
 * A refusal about the database, said to the person running `cos` (as main.ts's CliError, kept
 * apart so this module does not load main.ts: main.ts loads it).
 */
export class CliError extends Error {}

/**
 * A fleet's connection string (stage 67 steps 11 and 12): one name for every fleet command (`cos
 * fleet install`, `cos fleet upgrade`, `cos client …`), apart from a single install's
 * COS_DATABASE_URL, since an operator may hold both at once and they are different databases.
 */
export const FLEET_DATABASE_URL_ENV = "COS_FLEET_DATABASE_URL";
/** The staging fleet's, read by `cos fleet upgrade --env live` to check staging runs the release. */
export const STAGING_DATABASE_URL_ENV = "COS_FLEET_STAGING_DATABASE_URL";

export const DATABASE_URL_FLAG_REFUSED = `A Postgres connection string is never given on the command line (it would be kept in shell history and shown in the process list): nothing was read or changed. Set ${DATABASE_URL_ENV} to it, or run cos at a terminal to be asked for it.`;

/** Refuses `--database-url` and a connection string anywhere on the command line, without it. */
export function refuseConnectionStringArgs(argv: readonly string[]): void {
  const given = argv.some(
    (arg) =>
      arg === "--database-url" ||
      arg.startsWith("--database-url=") ||
      /postgres(?:ql)?:\/\//i.test(arg),
  );
  if (given) throw new CliError(DATABASE_URL_FLAG_REFUSED);
}

/**
 * Whether a new install is asked to go on Postgres: `--postgres`, or its connection string's
 * variable set (COS_DATABASE_URL for one client, COS_FLEET_DATABASE_URL for a fleet).
 */
export function postgresWanted(
  flags: Flags,
  deps: Pick<Deps, "env">,
  envName: string = DATABASE_URL_ENV,
): boolean {
  const value = (deps.env as Record<string, string | undefined>)[envName];
  return Boolean(flags.postgres) || Boolean(value?.trim());
}

/** What one run of `cos` holds: the connection strings it was given and the databases it opened. */
interface Held {
  urls: Map<string, string>;
  open: Map<string, DeploymentDatabase>;
}
// By the run's redactor: every Deps of one run (`cos deploy`'s scoped ones too) shares it.
const held = new WeakMap<Redactor, Held>();
function heldBy(deps: Pick<Deps, "redactor">): Held {
  let h = held.get(deps.redactor);
  if (!h) {
    h = { urls: new Map(), open: new Map() };
    held.set(deps.redactor, h);
  }
  return h;
}

/**
 * The connection string, from `envName` (COS_DATABASE_URL by default) or asked hidden at a
 * terminal; refused, naming the variable, where nothing may be asked (`--yes`, no terminal). Its
 * secret parts are given to the redactor before anything else is done with it.
 */
export async function databaseUrl(
  deps: Pick<Deps, "env" | "io" | "redactor">,
  flags: Flags,
  why: string,
  envName: string = DATABASE_URL_ENV,
): Promise<string> {
  const h = heldBy(deps);
  const kept = h.urls.get(envName);
  if (kept) return kept;
  const fromEnv = (deps.env as Record<string, string | undefined>)[envName];
  if (fromEnv?.trim()) for (const s of connectionStringSecrets(fromEnv)) deps.redactor.add(s);
  let url = fromEnv?.trim() ?? "";
  if (!url) {
    if (!deps.io.interactive || flags.yes) {
      throw new CliError(
        `${why}: its Postgres connection string is needed. Set ${envName} to it (never a flag).`,
      );
    }
    deps.io.out(`${why}: its Postgres connection string is needed (or set ${envName}).`);
    const answer = await deps.io.ask(
      "Postgres connection string (postgres://user:password@host/database), not shown",
      { secret: true },
    );
    for (const s of connectionStringSecrets(answer)) deps.redactor.add(s);
    url = answer.trim();
  }
  if (!url) throw new CliError(`${why}: no Postgres connection string was given.`);
  h.urls.set(envName, url);
  return url;
}

/** The connection string's parts for Hyperdrive; a refusal names what is wrong, never the string. */
export function originOf(url: string): HyperdriveOrigin {
  try {
    return parseConnectionString(url);
  } catch (error) {
    if (error instanceof ConnectionStringError) throw new CliError(error.message);
    throw error;
  }
}

/**
 * The deployment database of a connection string: `deps.openPostgres` (tests), else
 * `@composable-os/release/postgres-database`, loaded only now so the D1 path never loads pg. One
 * per string and kind for the run.
 */
export async function openDeploymentDatabase(
  url: string,
  options: { fleet: boolean },
  deps: Pick<Deps, "openPostgres" | "redactor">,
): Promise<DeploymentDatabase> {
  const h = heldBy(deps);
  const key = `${options.fleet ? "fleet" : "one"} ${url}`;
  const open = h.open.get(key);
  if (open) return open;
  const database = deps.openPostgres
    ? await deps.openPostgres(url, options)
    : (await import("@composable-os/release/postgres-database")).openPostgresDeployment(
        url,
        options,
      );
  h.open.set(key, database);
  return database;
}

/** Ends every database this run opened (`runCli` and `cos fleet` call it as they finish). */
export async function closeDatabases(deps: Pick<Deps, "redactor">): Promise<void> {
  const h = held.get(deps.redactor);
  if (!h) return;
  const open = [...h.open.values()];
  h.open.clear();
  for (const database of open) await database.close().catch(() => {});
}

export type FoundDeployment =
  | { kind: "d1"; databaseId: string; state: DeploymentState | null }
  | {
      kind: "postgres";
      /** No D1 database: empty. */
      databaseId: "";
      hyperdrive: { id: string; name: string };
      state: DeploymentState | null;
      database: DeploymentDatabase;
      url: string;
    };

/**
 * The deployment named `name`: its D1 database (as `locateDeployment`), else its Hyperdrive
 * configuration of the same name, whose state is read from the database (the connection string
 * is asked for then). Null when neither exists. Where Postgres was not asked for, an account the
 * token cannot list Hyperdrive in is read as having none, so a D1 install is as it was.
 */
export async function findDeployment(
  api: CloudflareClient,
  accountId: string,
  name: string,
  deps: Pick<Deps, "env" | "io" | "redactor" | "openPostgres">,
  flags: Flags,
  options: { fleet: boolean; urlEnv?: string },
): Promise<FoundDeployment | null> {
  const d1 = await locateDeployment(api, accountId, name);
  if (d1) return { kind: "d1", ...d1 };
  let configs: Awaited<ReturnType<CloudflareClient["listHyperdrive"]>>;
  try {
    configs = await api.listHyperdrive(accountId);
  } catch (error) {
    if (!postgresWanted(flags, deps, options.urlEnv)) return null;
    throw error;
  }
  const config = configs.find((c) => c.name === name);
  if (!config) return null;
  const url = await databaseUrl(
    deps,
    flags,
    `The ${name} deployment is on Postgres`,
    options.urlEnv ?? DATABASE_URL_ENV,
  );
  const database = await openDeploymentDatabase(url, { fleet: options.fleet }, deps);
  const state = await database.readState();
  if (state?.postgres && state.postgres.hyperdrive.id !== config.id) {
    throw new CliError(
      `The database the connection string names is not the ${name} deployment's (its state names another Hyperdrive configuration): nothing was changed.`,
    );
  }
  return {
    kind: "postgres",
    databaseId: "",
    hyperdrive: { id: config.id, name },
    state,
    database,
    url,
  };
}

/** A deployment's state by its name, on D1 or Postgres (`cos deploy`'s look-ups). */
export async function locateState(
  api: CloudflareClient,
  accountId: string,
  name: string,
  deps: Pick<Deps, "env" | "io" | "redactor" | "openPostgres">,
  flags: Flags,
): Promise<{ state: DeploymentState | null } | null> {
  const found = await findDeployment(api, accountId, name, deps, flags, { fleet: false });
  return found ? { state: found.state } : null;
}

/** The Postgres migrations a release carries after its baseline, by name. */
export function releasePostgresMigrations(bundle: ReleaseBundle): string[] {
  return [...bundle.postgresFiles.keys()]
    .filter((name) => /^migrations\/[\w.-]+\.sql$/.test(name))
    .map((name) => name.slice("migrations/".length))
    .sort();
}

/**
 * The preflight's migrations on Postgres: those the release carries that the database has not
 * applied, and those the database has that the release does not know (it is newer). A
 * baseline's own record is neither.
 */
export function postgresMigrationPlan(
  bundle: ReleaseBundle,
  applied: string[],
): { pending: string[]; unknown: string[] } {
  const carried = releasePostgresMigrations(bundle);
  const done = new Set(applied);
  const known = new Set(carried);
  const baseline = (name: string) => name === "baseline" || /_postgres_baseline\.sql$/.test(name);
  return {
    pending: carried.filter((name) => !done.has(name)),
    unknown: applied.filter((name) => !known.has(name) && !baseline(name)),
  };
}

/** The question an upgrade on Postgres asks before anything changes. */
export const BACKUP_QUESTION =
  "Has a backup of the database been taken with its provider (a Neon branch or snapshot)? (yes/no)";

/** What a rollback on Postgres asks when the update it undoes applied migrations. */
export const RESTORED_QUESTION =
  "Has the database been restored from the backup taken before the update (with its provider)? (yes/no)";

/** What becomes of the database on uninstall: the provider's, untouched. */
export function untouchedDatabaseNote(schema: string): string {
  return `The Postgres database itself is your provider's and was not touched: the schema ${schema} and its records are still there. To remove them, drop the schema (DROP SCHEMA "${schema}" CASCADE) or delete the database, branch or Neon project with your provider.`;
}
