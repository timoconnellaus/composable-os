// The Workers test suites' database (stage 67: Postgres the only database): a suite's Worker gets a
// `HYPERDRIVE` binding to the local Postgres (node scripts/postgres.mjs, or CI's service
// container), and a first setup file puts a schema of the test file's own where `env.DB` is
// (postgres-env-db.ts). The two-client suites run a fleet on Postgres in the run's own database.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { postgresUrl } from "./postgres-url.ts";

/**
 * The suites' props key (a deployment's is a long random secret of the operator's, #515, S4): the
 * host's Workers hold it (client-proofs.ts).
 */
export const TEST_PROPS_KEY = "suites-props-key-0123456789abcdef-0123456789";

/** The setup file that puts the file's schema where `env.DB` is. */
export const POSTGRES_SETUP_FILE = fileURLToPath(
  new URL("./postgres-env-db.ts", import.meta.url).href,
);

/** The suites' global setup: the server answers, and the database is ready for the handle. */
export const POSTGRES_GLOBAL_SETUP = fileURLToPath(
  new URL("./postgres-global-setup.ts", import.meta.url).href,
);

/**
 * The global setup of a suite whose test files each get a database of their own (ADR 1190): the
 * run's template, built once (postgres-template-setup.ts), after POSTGRES_GLOBAL_SETUP.
 */
export const POSTGRES_TEMPLATE_SETUP = fileURLToPath(
  new URL("./postgres-template-setup.ts", import.meta.url).href,
);

/** The two-client suites' global setup: the run's own database, made and dropped. */
export const TWO_CLIENTS_GLOBAL_SETUP = fileURLToPath(
  new URL("./two-clients-postgres-setup.ts", import.meta.url).href,
);

interface MiniflareLike {
  durableObjects?: Record<string, unknown>;
  workers?: unknown[];
  [key: string]: unknown;
}

/** The suite's Miniflare options with the `HYPERDRIVE` binding to the local Postgres. */
export function withPostgres<T extends MiniflareLike>(miniflare: T): T {
  const hyperdrives = (miniflare as { hyperdrives?: Record<string, string> }).hyperdrives;
  return { ...miniflare, hyperdrives: { ...hyperdrives, HYPERDRIVE: postgresUrl() } };
}

/**
 * The two-client suites on Postgres (stage 67 step 10): the run's own database on the server
 * (`COS_TWO_CLIENT_DATABASE`, chosen once per run), made and dropped by
 * two-clients-postgres-setup.ts. A many-client host's schemas have fixed names (`registry`,
 * `c_<client id>`) that the Workers under test read; a database of the run's own keeps two runs
 * on one shared server apart without a name a deployment could be given.
 */
export function twoClientPostgresUrl(): string {
  const random = Math.floor(Math.random() * 0x1_0000_0000).toString(16);
  process.env.COS_TWO_CLIENT_DATABASE ??= `cos_two_${process.pid}_${random}`;
  const url = new URL(postgresUrl());
  url.pathname = `/${process.env.COS_TWO_CLIENT_DATABASE}`;
  return url.toString();
}

/**
 * A two-client suite's Miniflare options as a fleet on Postgres has them: `COS_REGISTRY =
 * "postgres"` and a `HYPERDRIVE` binding to the run's database (`twoClientPostgresUrl`).
 */
export function twoClientRegistry<T extends MiniflareLike>(miniflare: T): T {
  const bindings = (miniflare as { bindings?: Record<string, unknown> }).bindings;
  const hyperdrives = (miniflare as { hyperdrives?: Record<string, string> }).hyperdrives;
  return {
    ...miniflare,
    bindings: { ...bindings, COS_REGISTRY: "postgres" },
    hyperdrives: { ...hyperdrives, HYPERDRIVE: twoClientPostgresUrl() },
  };
}

/** The suite's setup files, after the one that gives each test file its own schema. */
export function postgresSetupFiles(setupFiles: string[]): string[] {
  return [POSTGRES_SETUP_FILE, ...setupFiles];
}

/** A Durable Object class for the suites that need a namespace and nothing in it (bindings). */
const PROBE_WORKER = "cos-probe-objects";

/**
 * `miniflare` with `PROBE`, a namespace of Durable Objects that each keep one value, in an
 * auxiliary Worker: for the tests of what a client may reach of a namespace (client-bindings.test.ts).
 */
export function addProbeObjects<T extends MiniflareLike>(miniflare: T): T {
  return {
    ...miniflare,
    durableObjects: {
      ...miniflare.durableObjects,
      PROBE: { className: "Probe", scriptName: PROBE_WORKER },
    },
    workers: [
      ...(miniflare.workers ?? []),
      {
        name: PROBE_WORKER,
        modules: true,
        script:
          'import { DurableObject } from "cloudflare:workers"; export class Probe extends DurableObject { async keep(value) { await this.ctx.storage.put("value", value); } async kept() { return (await this.ctx.storage.get("value")) ?? null; } } export default { fetch: () => new Response("") };',
        compatibilityDate: "2026-10-01",
        durableObjects: { PROBE: { className: "Probe" } },
      },
    ],
  };
}

/** JSONC → JSON: drops // and /* comments outside strings, and trailing commas. */
function parseJsonc(text: string): Record<string, unknown> {
  let out = "";
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      out += c;
      if (c === "\\") out += text[++i];
      else if (c === '"') inString = false;
    } else if (c === '"') {
      inString = true;
      out += c;
    } else if (c === "/" && text[i + 1] === "/") {
      while (i < text.length && text[i] !== "\n") i++;
      out += "\n";
    } else if (c === "/" && text[i + 1] === "*") {
      i += 2;
      while (i < text.length && !(text[i] === "*" && text[i + 1] === "/")) i++;
      i++;
    } else out += c;
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, "$1"));
}

/**
 * A Worker's Workers test config (wrangler.test.jsonc) as a many-client deployment had it, for the two-client
 * suites: without what is for local development only (the fake gatekeeper's loopback binding,
 * `GATEKEEPER_FAKE`, which a many-client host refuses, ADR 0616), written next to the original
 * (so its relative paths hold) as `wrangler.two-client.jsonc`, which git ignores. Its path.
 */
export function manyClientWranglerConfig(appDir: string): string {
  const config = parseJsonc(readFileSync(join(appDir, "wrangler.test.jsonc"), "utf8"));
  const services = config.services as { binding: string }[] | undefined;
  if (services) config.services = services.filter((s) => s.binding !== "GATEKEEPER_FAKE");
  const vars = (config.vars ?? {}) as Record<string, string>;
  delete vars.INTEGRATIONS_FAKE_PROVIDER;
  config.vars = vars;
  const path = join(appDir, "wrangler.two-client.jsonc");
  writeFileSync(path, `${JSON.stringify(config, null, 2)}\n`);
  return path;
}
