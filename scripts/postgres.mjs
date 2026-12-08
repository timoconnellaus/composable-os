#!/usr/bin/env node
// The local Postgres for development and tests (stage 67, ADR 1101): one container, postgres:17,
// on host port 54329 (not 5432, so it never meets a Postgres already on the machine). A second
// run starts the same container again, or leaves it running; its data stays in the container.
//
//   node scripts/postgres.mjs          start it (or keep it) and wait until it takes connections
//   node scripts/postgres.mjs --url    print the connection string and nothing else
//   node scripts/postgres.mjs --stop   stop it (the data is kept)
//
// The tests read COS_POSTGRES_URL, and use the same default as here when it is unset. CI starts
// the same image as a service container instead (.github/workflows/ci.yml, the unit job).
import { spawnSync } from "node:child_process";

export const CONTAINER = "cos-postgres";
export const IMAGE = "postgres:17";
export const PORT = 54329;
export const URL = `postgres://postgres:postgres@127.0.0.1:${PORT}/cos`;

function docker(args, { quiet = false } = {}) {
  const result = spawnSync("docker", args, { encoding: "utf8" });
  if (result.error) {
    throw new Error(
      `docker is not available (${result.error.message}); install Docker to run Postgres`,
    );
  }
  if (result.status !== 0 && !quiet) {
    throw new Error(`docker ${args.join(" ")} failed:\n${result.stderr || result.stdout}`);
  }
  return result;
}

function state() {
  const inspect = docker(["inspect", "--format", "{{.State.Running}}", CONTAINER], { quiet: true });
  if (inspect.status !== 0) return "absent";
  return inspect.stdout.trim() === "true" ? "running" : "stopped";
}

function start() {
  const now = state();
  if (now === "absent") {
    docker([
      "run",
      "--detach",
      "--name",
      CONTAINER,
      "--publish",
      `127.0.0.1:${PORT}:5432`,
      "--env",
      "POSTGRES_PASSWORD=postgres",
      "--env",
      "POSTGRES_DB=cos",
      IMAGE,
    ]);
  } else if (now === "stopped") {
    docker(["start", CONTAINER]);
  }
  // The image restarts the server once after its first initialisation, so wait for a query to
  // answer over TCP rather than for the first "ready" line.
  const deadline = Date.now() + 60_000;
  for (;;) {
    const ready = docker(
      [
        "exec",
        CONTAINER,
        "psql",
        "-h",
        "127.0.0.1",
        "-U",
        "postgres",
        "-d",
        "cos",
        "-tAc",
        "SELECT 1",
      ],
      { quiet: true },
    );
    if (ready.status === 0 && ready.stdout.trim() === "1") break;
    if (Date.now() > deadline) throw new Error(`${CONTAINER} did not take connections within 60 s`);
    spawnSync("sleep", ["0.5"]);
  }
  console.log(`${CONTAINER} (${IMAGE}) is running: ${URL}`);
}

const args = process.argv.slice(2);
if (args.includes("--url")) {
  console.log(URL);
} else if (args.includes("--stop")) {
  if (state() === "running") docker(["stop", CONTAINER]);
  console.log(`${CONTAINER} is stopped`);
} else {
  start();
}
