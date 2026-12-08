#!/usr/bin/env node
// Seeds the local D1 database (the one `pnpm dev` and the e2e tests use) with deterministic demo
// data from src/seed.ts. Run after migrations (`pnpm dev` applies them). With COS_DEV_DATABASE=postgres
// (stage 67 step 12, apps/app/dev-database.ts) it seeds local dev's Postgres instead: the schema
// `--schema` names, else COS_DEV_SCHEMA, else this checkout's dev schema (an e2e spec names its run's).
//
//   pnpm db:seed                                     # 10k records: 6k people, 2k orgs, 1k + 1k, 400 deals
//   pnpm db:seed -- --people 500 --organisations 100 --activities 200 --tasks 50 --deals 100
//   pnpm db:seed -- --remote                         # the deployed D1 database (careful)
//   COS_DEV_DATABASE=postgres pnpm db:seed -- --schema <name>
//
// Deals (with stage history) go into the shipped Deals extension's tables, which exist once the
// app has installed it: start the app once (`pnpm dev`, open any page), then seed. Seeding again
// is harmless (every insert is INSERT OR IGNORE). Deals are owned round-robin by the users who
// have signed up.
//
// Runs with Node's built-in TypeScript type stripping (Node >= 24).
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import pg from "pg";
import {
  DEV_SCHEMA_VARIABLE,
  devDatabase,
  devPostgresUrl,
  devSchemaName,
} from "../../../apps/app/dev-database.ts";
import { generateSeed } from "../src/seed.ts";

const { values } = parseArgs({
  options: {
    people: { type: "string" },
    organisations: { type: "string" },
    activities: { type: "string" },
    tasks: { type: "string" },
    deals: { type: "string" },
    seed: { type: "string" },
    remote: { type: "boolean", default: false },
    schema: { type: "string" },
  },
});
const num = (value: string | undefined) => (value === undefined ? undefined : Number(value));
const appDir = join(dirname(fileURLToPath(import.meta.url)), "../../../apps/app");
const target = values.remote ? "--remote" : "--local";
const onPostgres = !values.remote && devDatabase(process.env) === "postgres";
const schema = onPostgres
  ? values.schema || process.env[DEV_SCHEMA_VARIABLE] || devSchemaName(join(appDir, "../.."), "dev")
  : null;

/** On Postgres: `run` in the schema, `statements` in one transaction (none of them its own). */
async function onSchema<T>(run: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: devPostgresUrl(process.env) });
  client.on("error", () => {});
  await client.connect();
  try {
    await client.query("BEGIN");
    await client.query(`SET LOCAL search_path TO "${schema}", extensions`);
    const out = await run(client);
    await client.query("COMMIT");
    return out;
  } finally {
    await client.end().catch(() => {});
  }
}

function wrangler(args: string[], capture = false): string {
  return execFileSync("pnpm", ["exec", "wrangler", "d1", "execute", "DB", target, ...args], {
    cwd: appDir,
    stdio: capture ? ["ignore", "pipe", "inherit"] : "inherit",
    env: { ...process.env, CI: "true" },
    encoding: "utf8",
  });
}

async function query<T>(sql: string): Promise<T[]> {
  if (schema) return onSchema(async (client) => (await client.query(sql)).rows as T[]);
  const out = JSON.parse(wrangler(["--json", "--command", sql], true)) as { results: T[] }[];
  return out[0]?.results ?? [];
}

async function run(statements: string[]) {
  if (schema) {
    await onSchema(async (client) => {
      for (let i = 0; i < statements.length; i += 500) {
        await client.query(statements.slice(i, i + 500).join(";\n"));
      }
    });
    return;
  }
  const dir = mkdtempSync(join(tmpdir(), "crm-seed-"));
  const file = join(dir, "seed.sql");
  writeFileSync(file, `${statements.join(";\n")};\n`);
  try {
    wrangler(["--file", file]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const dealsInstalled =
  (
    await query<{ name: string }>(
      schema
        ? "SELECT table_name AS name FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = 'x_deals_deal'"
        : "SELECT name FROM sqlite_master WHERE name = 'x_deals_deal'",
    )
  ).length > 0;
const owners = dealsInstalled
  ? (
      await query<{ id: string }>(
        "SELECT id FROM core_user WHERE kind = 'human' ORDER BY created_at",
      )
    ).map((u) => u.id)
  : [];

const { statements, dealStatements, counts } = generateSeed({
  people: num(values.people),
  organisations: num(values.organisations),
  activities: num(values.activities),
  tasks: num(values.tasks),
  deals: num(values.deals) ?? 400,
  owners,
  seed: num(values.seed),
  dialect: schema ? "postgres" : "sqlite",
});

await run(statements);
if (dealStatements.length && dealsInstalled) {
  await run(dealStatements);
} else if (dealStatements.length) {
  counts.deals = 0;
  console.warn(
    "skipped deals: the Deals extension is not installed yet. Start the app once (pnpm dev, open " +
      "any page) and run pnpm db:seed again.",
  );
}
console.log(`seeded ${JSON.stringify(counts)}`);
