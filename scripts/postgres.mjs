#!/usr/bin/env node
// The local Postgres for development and tests (stage 67, ADR 1101): one container, Postgres 17
// with pgvector (the image the fleet's box runs, stage 71; search by meaning, migration 1760),
// on host port 54329 (not 5432, so it never meets a Postgres already on the machine). A second
// run starts the same container again, or leaves it running; its data stays in the container.
//
//   node scripts/postgres.mjs          start it (or keep it) and wait until it takes connections
//   node scripts/postgres.mjs --url    print the connection string and nothing else
//   node scripts/postgres.mjs --stop   stop it (the data is kept)
//   node scripts/postgres.mjs --throwaway
//                                      start it for one test run and nothing after (CI's unit
//                                      shards): THROWAWAY's settings, no data kept safe
//
// The tests read COS_POSTGRES_URL, and use the same default as here when it is unset. CI starts
// the same image with `--throwaway` (.github/workflows/ci.yml, the unit job).
import { spawnSync } from "node:child_process";

export const CONTAINER = "cos-postgres";
// A container made from plain postgres:17 before stage 71 keeps working: migration 1760 then makes
// no vector table and the pgvector tests are skipped. `--stop`, `docker rm cos-postgres` and a
// new run give it pgvector.
export const IMAGE = "pgvector/pgvector:pg17";
export const PORT = 54329;
export const URL = `postgres://postgres:postgres@127.0.0.1:${PORT}/cos`;

/**
 * A throwaway server's settings, for a test run that copies a database of about 13,000 objects for
 * each test file (ADR 1190; until then each file built them), several files at once (core's
 * Postgres suite, stage 67). Docker gives a container 64
 * MB of /dev/shm, which Postgres's parallel queries outgrow under that load ("could not resize
 * shared memory segment ... No space left on device"): the backend dies, the server restarts in
 * recovery mode and every file then running fails (CI run 48075291265). Durability is turned off:
 * nothing is flushed or written twice, as nothing outlives the run. More connections for the
 * suites' pools; no JIT, which only costs on catalogue-heavy statements. A session waiting on a
 * lock longer than deadlock_timeout (1 s) is logged ("still waiting for"), so a run that hangs on
 * one says which.
 */
export const THROWAWAY = {
  docker: ["--shm-size=1g"],
  settings: {
    shared_buffers: "1GB",
    fsync: "off",
    synchronous_commit: "off",
    full_page_writes: "off",
    wal_level: "minimal",
    max_wal_senders: "0",
    max_wal_size: "8GB",
    checkpoint_timeout: "30min",
    max_connections: "300",
    jit: "off",
    log_lock_waits: "on",
  },
};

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

function start({ throwaway = false } = {}) {
  const now = state();
  if (throwaway && now !== "absent") {
    throw new Error(
      `${CONTAINER} already exists: --throwaway starts a new one (--stop, docker rm)`,
    );
  }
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
      ...(throwaway ? THROWAWAY.docker : []),
      IMAGE,
      ...(throwaway
        ? Object.entries(THROWAWAY.settings).flatMap(([name, value]) => ["-c", `${name}=${value}`])
        : []),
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
  start({ throwaway: args.includes("--throwaway") });
}
