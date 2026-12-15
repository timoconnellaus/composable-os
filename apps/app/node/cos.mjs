#!/usr/bin/env node
// The host image's entry (stage 70 step 2, ADR 1310 decision 24): one image, run as a process by its
// first argument. Like node/main.mjs it is an entry, one of the modules that read the process
// environment (scripts/check-module-env.mjs).
//
//   cos web | worker | connections | all     the host in that role (node/main.mjs with COS_ROLE)
//   cos operator <command> [args]            the operator process, once (src/node/operator.ts):
//                                            prepare, preflight, migrate, clients, op (stdin)
//
// The operator reads DATABASE_URL (the fleet's administrative role), COS_HOST_ENVIRONMENT and
// COS_POSTGRES_DIR (where the image keeps packages/db/postgres), prints its answer as one line
// `COS-RESULT <json>`, and exits 1 when what it was asked failed, 2 when it was asked wrongly.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROLES = ["web", "worker", "connections", "all"];
const [what, ...rest] = process.argv.slice(2);

if (ROLES.includes(what ?? "")) {
  process.env.COS_ROLE = what;
  await import("./main.mjs");
} else if (what === "operator") {
  const server = await import(new URL("../dist/server/server.js", import.meta.url).href);
  const [command = "", ...args] = rest;
  const settings = {
    databaseUrl: process.env.DATABASE_URL ?? "",
    environment: process.env.COS_HOST_ENVIRONMENT ?? "",
    postgresDir:
      process.env.COS_POSTGRES_DIR ?? fileURLToPath(new URL("../../../postgres", import.meta.url)),
  };
  if (!settings.databaseUrl) {
    console.error("cos operator: DATABASE_URL is not set");
    process.exit(2);
  }
  const input = command === "op" ? readFileSync(0, "utf8") : "";
  try {
    const { ok, result } = await server.runOperator(settings, command, args, input);
    console.log(`${server.OPERATOR_RESULT_PREFIX}${JSON.stringify({ ok, result })}`);
    process.exit(ok ? 0 : 1);
  } catch (error) {
    const usage =
      typeof server.OperatorUsage === "function" && error instanceof server.OperatorUsage;
    console.error(`cos operator ${command}: ${error.message}`);
    console.log(
      `${server.OPERATOR_RESULT_PREFIX}${JSON.stringify({ ok: false, error: error.message })}`,
    );
    process.exit(usage ? 2 : 1);
  }
} else {
  console.error("usage: cos web | worker | connections | all | operator <command>");
  process.exit(2);
}
