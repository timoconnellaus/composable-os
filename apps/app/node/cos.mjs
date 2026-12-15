#!/usr/bin/env node
// The host image's entry (stage 70 step 2, ADR 1310 decision 24): one image, run as a process by its
// first argument. Like node/main.mjs it is an entry, one of the modules that read the process
// environment (scripts/check-module-env.mjs).
//
//   cos web | worker | connections | all     the host in that role (node/main.mjs with COS_ROLE)
//   cos operator <command> [args]            the operator process, once (src/node/operator.ts):
//                                            prepare, preflight, migrate, clients, release, op and
//                                            registry (stdin)
//   cos operator serve <socket>              the same commands on a Unix socket, for the many
//                                            calls of one client command (stage 70 step 5)
//   cos boundary-check                       run by `docker exec` in the worker's container: the
//                                            request on stdin to the worker's boundary check
//                                            (src/node/boundary.ts, stage 69 step 7), its report
//                                            on stdout; exits 1 when the worker refused it
//
// The operator reads DATABASE_URL (the fleet's administrative role), COS_HOST_ENVIRONMENT and
// COS_POSTGRES_DIR (where the image keeps packages/db/postgres), prints its answer as one line
// `COS-RESULT <json>`, and exits 1 when what it was asked failed, 2 when it was asked wrongly.
import { readFileSync } from "node:fs";
import { request } from "node:http";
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
    // The fleet's bucket, read as the host reads it (settings.ts): files and exports.
    bucket: server.bucketSettings(process.env),
  };
  if (!settings.databaseUrl) {
    console.error("cos operator: DATABASE_URL is not set");
    process.exit(2);
  }
  if (command === "serve") {
    if (!args[0]) {
      console.error("usage: cos operator serve <socket>");
      process.exit(2);
    }
    await server.serveOperator(settings, args[0]);
    process.exit(0);
  }
  const input = command === "op" || command === "registry" ? readFileSync(0, "utf8") : "";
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
} else if (what === "boundary-check") {
  // The worker's socket (src/node/boundary.ts BOUNDARY_SOCKET), inside this container; another
  // only in its test (COS_BOUNDARY_SOCKET).
  const socketPath = process.env.COS_BOUNDARY_SOCKET || "/tmp/cos-boundary-check.sock";
  const body = readFileSync(0);
  const answer = await new Promise((resolve, reject) => {
    const req = request(
      {
        socketPath,
        method: "POST",
        path: "/",
        headers: { "content-type": "application/json", "content-length": body.length },
      },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () =>
          resolve({ status: res.statusCode, text: Buffer.concat(chunks).toString("utf8") }),
        );
        res.on("error", reject);
      },
    );
    req.on("error", reject);
    req.end(body);
  }).catch((error) => {
    console.error(
      `cos boundary-check: the worker did not answer on ${socketPath}: ${error.message}`,
    );
    process.exit(2);
  });
  if (answer.status !== 200) {
    console.error(`cos boundary-check: the worker answered ${answer.status}: ${answer.text}`);
    process.exit(1);
  }
  process.stdout.write(answer.text);
  process.exit(0);
} else {
  console.error(
    "usage: cos web | worker | connections | all | operator <command> | boundary-check",
  );
  process.exit(2);
}
