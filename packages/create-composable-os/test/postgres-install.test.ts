// `cos install`, `upgrade`, `rollback`, `status` and `uninstall` on Postgres (stage 67 step 12),
// against the fake Cloudflare and a deployment database in memory: a Hyperdrive configuration and
// no D1, the database ready before any Worker, the provider's backup before an upgrade, a rollback
// that restores no data, and the connection string nowhere but in Hyperdrive's origin.
import {
  buildFixtureRelease,
  FIXTURE_PRODUCT_DEFINITION as DEMO,
  FIXTURE_POSTGRES,
  type MemoryDeployment,
  memoryDeployment,
} from "@composable-os/release/testing";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Redactor } from "../src/io.ts";
import { type Env, runCli } from "../src/main.ts";
import { startWorld, type World } from "./world.ts";

const PASSWORD = "Zq9-distinctive-PASSWORD-77";
const DATABASE_URL = `postgres://cos_owner:${PASSWORD}@ep-quiet-sky-123456.ap-southeast-2.aws.neon.tech/neondb?sslmode=require`;

let world: World;
let db: MemoryDeployment;
/** Every line the CLI printed, across every run of a test (before the redactor, as well). */
let printed: string[];
/** Where `prepare` ran in the fake's calls: how many calls had been made by then. */
let preparedAt: number | null;

async function cli(
  argv: string[],
  options: { env?: Env; interactive?: boolean; answers?: string[] } = {},
) {
  const lines: string[] = [];
  const redactor = new Redactor();
  const answers = [...(options.answers ?? [])];
  const code = await runCli(argv, {
    io: {
      interactive: options.interactive ?? false,
      out: (l) => {
        printed.push(l);
        lines.push(redactor.clean(l));
      },
      err: (l) => {
        printed.push(l);
        lines.push(redactor.clean(l));
      },
      ask: async (question) => {
        printed.push(question);
        const answer = answers.shift();
        if (answer === undefined) throw new Error(`unexpected question: ${question}`);
        return answer;
      },
    },
    redactor,
    products: { all: { [DEMO.id]: DEMO }, default: DEMO.id },
    env: options.env ?? { ...world.env, COS_DATABASE_URL: DATABASE_URL },
    ghVerifier: null,
    smokeDelayMs: 0,
    openPostgres: (url) => {
      expect(url).toBe(DATABASE_URL);
      return db;
    },
  });
  return { code, output: lines.join("\n") };
}

const release = (version: string, migrations: Record<string, string> = {}) =>
  buildFixtureRelease({ version, postgres: { ...FIXTURE_POSTGRES, ...migrations } });

const live = (script: string, binding: string) => world.cf.liveBinding(script, binding);

/** Everything outside Hyperdrive that could hold the string: uploads, calls, state, output. */
function everywhereButHyperdrive(): string {
  const uploads = [...world.cf.scripts.values()].map((s) =>
    JSON.stringify({ versions: s.versions, bindings: s.bindings, secrets: [...s.secrets] }),
  );
  return [
    ...printed,
    ...uploads,
    JSON.stringify(world.cf.calls),
    JSON.stringify(db.state),
    JSON.stringify(db.runsKept),
    JSON.stringify([...world.cf.kv]),
  ].join("\n");
}

beforeEach(async () => {
  world = await startWorld();
  db = memoryDeployment();
  printed = [];
  preparedAt = null;
  const prepare = db.prepare.bind(db);
  db.prepare = async (bundle, log) => {
    preparedAt ??= world.cf.calls.length;
    await prepare(bundle, log);
  };
});
afterEach(() => {
  world.server.close();
});

describe("cos install on Postgres", () => {
  it("makes a Hyperdrive configuration and no D1, prepares the database before any Worker, and keeps the connection string out of everything", async () => {
    await world.github.publish(await release("1.0.0"));
    const { code, output } = await cli(["install", "--yes", "--postgres"]);
    expect(code, output).toBe(0);
    expect(output).toContain("Hyperdrive demo: created");
    expect(output).toContain("https://demo-app.acme.workers.dev");
    // No D1 at all; one Hyperdrive configuration, named as the database would be.
    expect(world.cf.d1.size).toBe(0);
    const configs = [...world.cf.hyperdrive.entries()];
    expect(configs.map(([, h]) => h.name)).toEqual(["demo"]);
    const [hyperdriveId, config] = configs[0] as [string, { origin: Record<string, unknown> }];
    // The password is kept where Hyperdrive keeps it, and only there.
    expect(config.origin).toMatchObject({
      host: "ep-quiet-sky-123456.ap-southeast-2.aws.neon.tech",
      database: "neondb",
      user: "cos_owner",
      password: PASSWORD,
    });
    // The app and the runner reach it through HYPERDRIVE, as one client in schema host.
    for (const worker of ["demo-app", "demo-runner"]) {
      expect(live(worker, "HYPERDRIVE"), worker).toMatchObject({
        type: "hyperdrive",
        id: hyperdriveId,
      });
      expect(live(worker, "COS_DATABASE")?.text, worker).toBe("postgres");
      expect(live(worker, "COS_SCHEMA")?.text, worker).toBe("host");
      expect(live(worker, "DB"), worker).toBeUndefined();
    }
    // Ready before traffic: prepare, migrate and the state before any Worker was uploaded.
    expect(db.calls.slice(0, 3)).toEqual(["prepare", "migrate", "writeState"]);
    expect(preparedAt).not.toBeNull();
    const uploadsBefore = world.cf.calls
      .slice(0, preparedAt ?? 0)
      .filter((c) => c.method !== "GET" && c.path.includes("/workers/scripts/"));
    expect(uploadsBefore).toEqual([]);
    expect(
      world.cf.calls.some((c) => c.method === "PUT" && c.path.includes("/workers/scripts/")),
    ).toBe(true);
    // The state is written through the database: Hyperdrive's id and name, no part of the string.
    expect(db.state).toMatchObject({
      version: "1.0.0",
      postgres: {
        hyperdrive: { id: hyperdriveId, name: "demo" },
        schema: "host",
        placement: { region: "aws:ap-southeast-2" },
      },
    });
    expect(db.closed).toBe(true);
    const everywhere = everywhereButHyperdrive();
    expect(everywhere).not.toContain(PASSWORD);
    expect(everywhere).not.toContain(DATABASE_URL);
    expect(everywhere).not.toContain("ep-quiet-sky-123456");
  });

  it("a re-run finds the install by its Hyperdrive configuration and repairs it, on Postgres", async () => {
    await world.github.publish(await release("1.0.0"));
    expect((await cli(["install", "--yes", "--postgres"])).code).toBe(0);
    // No --postgres this time: the deployment is on Postgres because it is.
    const again = await cli(["install", "--yes"]);
    expect(again.code, again.output).toBe(0);
    expect(again.output).toContain("Found an existing install (1.0.0)");
    expect(again.output).toContain("Hyperdrive demo: exists");
    expect(world.cf.hyperdrive.size).toBe(1);
    expect(world.cf.d1.size).toBe(0);
  });

  it("refuses a connection string on the command line, and asks for COS_DATABASE_URL where it cannot ask", async () => {
    await world.github.publish(await release("1.0.0"));
    const flag = await cli(["install", "--yes", "--database-url", DATABASE_URL]);
    expect(flag.code).toBe(1);
    expect(flag.output).toContain("COS_DATABASE_URL");
    expect(flag.output).not.toContain(PASSWORD);
    const inline = await cli(["install", "--yes", `--database-url=${DATABASE_URL}`]);
    expect(inline.code).toBe(1);
    expect(world.cf.calls).toEqual([]);
    const missing = await cli(["install", "--yes", "--postgres"], { env: world.env });
    expect(missing.code).toBe(1);
    expect(missing.output).toContain("Set COS_DATABASE_URL");
    expect(world.cf.hyperdrive.size).toBe(0);
    expect(world.cf.d1.size).toBe(0);
    expect(printed.join("\n")).not.toContain(PASSWORD);
  });

  it("asks for the connection string hidden at a terminal", async () => {
    await world.github.publish(await release("1.0.0"));
    const { code, output } = await cli(["install", "--postgres", "--hostname", "workers.dev"], {
      env: world.env,
      interactive: true,
      answers: [DATABASE_URL, "1", "none"],
    });
    expect(code, output).toBe(0);
    expect(world.cf.hyperdrive.size).toBe(1);
    expect(everywhereButHyperdrive()).not.toContain(PASSWORD);
  });
});

describe("cos upgrade, rollback, status and uninstall on Postgres", () => {
  beforeEach(async () => {
    await world.github.publish(await release("1.0.0"));
    const installed = await cli(["install", "--yes", "--postgres"]);
    expect(installed.code, installed.output).toBe(0);
    await world.github.publish(
      await release("1.1.0", {
        "migrations/1871_add_widgets.sql": "CREATE TABLE widgets (id text);",
      }),
    );
  });

  it("refuses without the backup confirmation and changes nothing; with it, upgrades", async () => {
    const calls = db.calls.length;
    const refused = await cli(["upgrade", "--yes"]);
    expect(refused.code).toBe(1);
    expect(refused.output).toContain("Take a backup of the database with its provider first");
    expect(refused.output).toContain("--backup-taken");
    expect(live("demo-app", "COS_RELEASE_VERSION")?.text).toBe("1.0.0");
    expect(db.calls.slice(calls).filter((c) => c !== "readState")).toEqual([]);
    expect(db.runsKept).toEqual([]);

    const { code, output } = await cli(["upgrade", "--yes", "--backup-taken"]);
    expect(code, output).toBe(0);
    expect(output).toContain("migrations: 1871_add_widgets.sql");
    expect(output).toContain("Updated to Demo 1.1.0");
    expect(live("demo-app", "COS_RELEASE_VERSION")?.text).toBe("1.1.0");
    expect(db.applied).toContain("1871_add_widgets.sql");
    expect(db.state?.version).toBe("1.1.0");
    expect(db.runsKept[0]).toMatchObject({ kind: "update", status: "succeeded", bookmark: null });
    expect(world.cf.d1.size).toBe(0);
    const everywhere = everywhereButHyperdrive();
    expect(everywhere).not.toContain(PASSWORD);
    expect(everywhere).not.toContain(DATABASE_URL);
  });

  it("asks whether the backup was taken at a terminal", async () => {
    const no = await cli(["upgrade"], { interactive: true, answers: ["yes", "no"] });
    expect(no.code).toBe(1);
    expect(printed.join("\n")).toContain(
      "Has a backup of the database been taken with its provider",
    );
    expect(live("demo-app", "COS_RELEASE_VERSION")?.text).toBe("1.0.0");
    const yes = await cli(["upgrade"], { interactive: true, answers: ["yes", "yes"] });
    expect(yes.code, yes.output).toBe(0);
    expect(live("demo-app", "COS_RELEASE_VERSION")?.text).toBe("1.1.0");
  });

  it("a failing migration leaves the Workers at the old version and says what became of the database", async () => {
    db.failNextMigrate = "relation widgets already exists";
    const { code, output } = await cli(["upgrade", "--yes", "--backup-taken"]);
    expect(code).toBe(1);
    expect(output).toContain("Update failed: relation widgets already exists");
    expect(output).toContain("The database is as it was");
    expect(output).not.toContain("bookmark");
    expect(live("demo-app", "COS_RELEASE_VERSION")?.text).toBe("1.0.0");
    expect(db.state?.version).toBe("1.0.0");
    expect(db.runsKept[0]).toMatchObject({ status: "rolled_back" });
  });

  it("rollback restores no data and needs --database-restored when the update applied migrations", async () => {
    expect((await cli(["upgrade", "--yes", "--backup-taken"])).code).toBe(0);
    const refused = await cli(["rollback", "--yes"]);
    expect(refused.code).toBe(1);
    expect(refused.output).toContain("restores no data");
    expect(refused.output).toContain("1871_add_widgets.sql");
    expect(refused.output).toContain("--database-restored");
    expect(live("demo-app", "COS_RELEASE_VERSION")?.text).toBe("1.1.0");

    const { code, output } = await cli(["rollback", "--yes", "--database-restored"]);
    expect(code, output).toBe(0);
    expect(output).toContain("Rolled back to Demo 1.0.0");
    expect(live("demo-app", "COS_RELEASE_VERSION")?.text).toBe("1.0.0");
    expect(db.state?.version).toBe("1.0.0");
    expect(db.runsKept.map((r) => `${r.kind}:${r.status}`)).toEqual(
      expect.arrayContaining(["update:rolled_back", "rollback:succeeded"]),
    );
  });

  it("status reads the state and the runs from the database", async () => {
    const { code, output } = await cli(["status"]);
    expect(code, output).toBe(0);
    expect(output).toContain("1.0.0 (stable channel)");
    expect(output).toContain("database: Postgres through Hyperdrive demo, schema host");
    expect(output).toContain("available: 1.1.0");
  });

  it("uninstall deletes the Workers and the Hyperdrive configuration and leaves the database", async () => {
    const { code, output } = await cli(["uninstall", "--yes"]);
    expect(code, output).toBe(0);
    expect(world.cf.scripts.size).toBe(0);
    expect(world.cf.hyperdrive.size).toBe(0);
    expect(output).toContain("deleted Hyperdrive demo");
    expect(output).toContain("was not touched");
    expect(output).toContain('DROP SCHEMA "host" CASCADE');
    expect(db.state).not.toBeNull();
  });
});
