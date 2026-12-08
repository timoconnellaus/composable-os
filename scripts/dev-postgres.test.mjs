// Local dev and the e2e suite on Postgres (stage 67 step 12): the switch, the schema names, the dev
// config's bindings and the build's transactions. No database: the build itself is what
// packages/db's and core's Postgres suites already run (buildSchema).
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applyDevPostgres,
  devDatabase,
  devPostgresTarget,
  devPostgresUrl,
  devSchemaName,
  LOCAL_POSTGRES_URL,
} from "../apps/app/dev-database.ts";
import { baselineFrom } from "../packages/db/src/postgres-files.ts";
import { queryReaderStatements } from "../packages/db/src/query-reader.ts";
import {
  baselineFiles,
  buildTransactions,
  ensureContainer,
  STATEMENTS_PER_TRANSACTION,
} from "./dev-postgres.mjs";

test("the switch: unset or d1 is D1, postgres is Postgres, anything else fails", () => {
  assert.equal(devDatabase({}), "d1");
  assert.equal(devDatabase({ COS_DEV_DATABASE: "" }), "d1");
  assert.equal(devDatabase({ COS_DEV_DATABASE: "d1" }), "d1");
  assert.equal(devDatabase({ COS_DEV_DATABASE: " Postgres " }), "postgres");
  assert.throws(() => devDatabase({ COS_DEV_DATABASE: "pg" }), /COS_DEV_DATABASE/);
});

test("the server: COS_POSTGRES_URL, else the local container", () => {
  assert.equal(devPostgresUrl({}), LOCAL_POSTGRES_URL);
  assert.equal(devPostgresUrl({ COS_POSTGRES_URL: "postgres://x@h:1/d" }), "postgres://x@h:1/d");
});

test("schema names: one per checkout and purpose (and e2e port), plain and at most 63 characters", () => {
  const a = devSchemaName("/Users/me/orca/workspaces/composable-os/pg-step-12", "dev");
  const b = devSchemaName("/Users/me/repos/composable-os", "dev");
  const same = devSchemaName("/Users/me/repos/other/pg-step-12", "dev");
  assert.match(a, /^cos_dev_pg_step_12_[0-9a-f]{8}$/);
  assert.notEqual(a, b);
  // The same folder name elsewhere is another checkout.
  assert.notEqual(a, same);
  assert.equal(devSchemaName("/Users/me/repos/composable-os/", "dev"), b);
  const e2e = devSchemaName("/Users/me/repos/composable-os", "e2e", 5179);
  assert.match(e2e, /^cos_e2e_composable_os_[0-9a-f]{8}_5179$/);
  assert.notEqual(e2e, devSchemaName("/Users/me/repos/composable-os", "e2e", 5180));
  const long = devSchemaName(`/w/${"Very-Long Folder ".repeat(10)}`, "e2e", 65535);
  assert.ok(long.length <= 63, long);
  assert.match(long, /^[a-z_][a-z0-9_]*$/);
  assert.match(devSchemaName("/", "dev"), /^cos_dev_checkout_[0-9a-f]{8}$/);
});

test("the target: null on D1; on Postgres the dev schema, or COS_DEV_SCHEMA (the e2e run's)", () => {
  assert.equal(devPostgresTarget({}, "/r/x"), null);
  assert.deepEqual(devPostgresTarget({ COS_DEV_DATABASE: "postgres" }, "/r/x"), {
    url: LOCAL_POSTGRES_URL,
    schema: devSchemaName("/r/x", "dev"),
  });
  assert.equal(
    devPostgresTarget({ COS_DEV_DATABASE: "postgres", COS_DEV_SCHEMA: "cos_e2e_x" }, "/r/x")
      ?.schema,
    "cos_e2e_x",
  );
});

test("a Worker's dev config on Postgres: Hyperdrive, COS_DATABASE and COS_SCHEMA, no D1 DB", () => {
  const config = {
    vars: { APPROVAL_FLOOR: "" },
    d1_databases: [{ binding: "DB" }, { binding: "DRAFT_DB" }],
  };
  applyDevPostgres(config, { url: "postgres://u@h:1/d", schema: "cos_dev_x" });
  // Twice changes nothing more (the app's customiser may run again on a restart).
  applyDevPostgres(config, { url: "postgres://u@h:1/d", schema: "cos_dev_x" });
  assert.deepEqual(config, {
    vars: { APPROVAL_FLOOR: "", COS_DATABASE: "postgres", COS_SCHEMA: "cos_dev_x" },
    d1_databases: [{ binding: "DRAFT_DB" }],
    hyperdrive: [
      { binding: "HYPERDRIVE", id: "local-dev", localConnectionString: "postgres://u@h:1/d" },
    ],
  });
});

test("the build: the schema, then the baseline in transactions of 40, its reader, the version last", () => {
  const baseline = baselineFrom(baselineFiles());
  const transactions = buildTransactions("cos_dev_x", baseline);
  assert.equal(transactions[0], 'CREATE SCHEMA "cos_dev_x"');
  assert.equal(
    transactions.length - 1,
    Math.ceil(
      (baseline.statements.length + 3 + queryReaderStatements("cos_dev_x").length) /
        STATEMENTS_PER_TRANSACTION,
    ),
  );
  for (const sql of transactions.slice(1)) {
    assert.match(sql, /^BEGIN;\nSET LOCAL search_path TO "cos_dev_x", extensions;\n/);
    assert.match(sql, /;\nCOMMIT$/);
  }
  assert.ok(transactions[1]?.includes(baseline.statements[0] ?? "?"));
  assert.match(
    transactions.at(-1) ?? "",
    new RegExp(`'schema_version', '${baseline.version}'\\);\\nCOMMIT$`),
  );
  // The baseline recorded in core_migrations, as createClientSchema and the deploy engine record it.
  const all = transactions.join("\n");
  assert.match(all, /CREATE TABLE IF NOT EXISTS core_migrations/);
  assert.ok(all.includes(`VALUES ('${baseline.version}_baseline.sql')`));
  // Its query reader, which dashboards and the assistant's SQL run as (stage 67 step 8).
  for (const statement of queryReaderStatements("cos_dev_x")) assert.ok(all.includes(statement));
  assert.ok(all.indexOf("cos_query") < all.indexOf("'schema_version'"));
  assert.throws(() => buildTransactions('x"; DROP SCHEMA public; --', baseline), /schema name/);
  assert.throws(() => buildTransactions("pg_catalog", baseline), /schema name/);
});

test("no container is started when COS_POSTGRES_URL names the server (CI's service container)", () => {
  // Returns before running docker; with the variable unset it would start scripts/postgres.mjs.
  assert.equal(ensureContainer({ COS_POSTGRES_URL: "postgres://u@h:1/d" }), undefined);
});
