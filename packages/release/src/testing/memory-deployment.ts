// A deployment database in memory (stage 67 step 12), for tests of the engine and `cos` on
// Postgres against the fake Cloudflare: what `postgresDeployment` keeps in the database, kept here,
// with every call recorded in order so a test can hold the engine to "ready before traffic".
import type { ReleaseBundle } from "../bundle.ts";
import type { DeploymentDatabase } from "../database.ts";
import type { DeploymentState } from "../deploy.ts";
import type { RunRecord } from "../operator.ts";
import type { InstalledExtension } from "../preflight.ts";

export interface MemoryDeployment extends DeploymentDatabase {
  /** Every call, by name, in order (`prepare`, `migrate`, `writeState`, …). */
  readonly calls: string[];
  /** Whether `prepare` has run (the schema made, or a fleet's registry). */
  prepared: boolean;
  state: DeploymentState | null;
  applied: string[];
  runsKept: RunRecord[];
  killSwitchOn: boolean;
  extensions: InstalledExtension[];
  /** Makes the next `migrate` fail (its transaction rolls back: nothing is recorded). */
  failNextMigrate?: string;
  closed: boolean;
}

/** Migrations a bundle carries after the Postgres baseline (`postgres/migrations/*.sql`). */
function bundleMigrations(bundle: ReleaseBundle): string[] {
  return [...bundle.postgresFiles.keys()]
    .filter((name) => name.startsWith("migrations/"))
    .map((name) => name.slice("migrations/".length))
    .sort();
}

export function memoryDeployment(): MemoryDeployment {
  const db: MemoryDeployment = {
    kind: "postgres",
    calls: [],
    prepared: false,
    state: null,
    applied: [],
    runsKept: [],
    killSwitchOn: false,
    extensions: [],
    closed: false,
    async prepare(bundle) {
      db.calls.push("prepare");
      if (!bundle.postgresFiles.has("baseline.sql")) {
        throw new Error("the release carries no Postgres baseline");
      }
      if (!db.prepared) db.applied.push("baseline");
      db.prepared = true;
    },
    async migrate(bundle) {
      db.calls.push("migrate");
      if (!db.prepared) throw new Error("migrate before prepare");
      if (db.failNextMigrate) {
        const message = db.failNextMigrate;
        db.failNextMigrate = undefined;
        throw new Error(message);
      }
      const pending = bundleMigrations(bundle).filter((m) => !db.applied.includes(m));
      db.applied.push(...pending);
      return pending;
    },
    async appliedMigrations() {
      db.calls.push("appliedMigrations");
      return [...db.applied];
    },
    async readState() {
      db.calls.push("readState");
      return db.state ? structuredClone(db.state) : null;
    },
    async writeState(state) {
      db.calls.push("writeState");
      db.state = structuredClone(state);
    },
    killSwitch() {
      return {
        read: async () => db.killSwitchOn,
        write: async (on) => {
          db.calls.push(`killSwitch:${on}`);
          db.killSwitchOn = on;
        },
      };
    },
    async installedExtensions() {
      return [...db.extensions];
    },
    async saveRun(run) {
      db.calls.push("saveRun");
      db.runsKept = [run, ...db.runsKept.filter((r) => r.id !== run.id)];
    },
    async runs(limit = 10) {
      return [...db.runsKept]
        .sort((a, b) => b.started_at.localeCompare(a.started_at))
        .slice(0, limit);
    },
    async close() {
      db.closed = true;
    },
  };
  return db;
}
