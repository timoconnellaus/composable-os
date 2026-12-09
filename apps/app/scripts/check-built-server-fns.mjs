// Every server function of a production build, called over HTTP with no session, as a signed-out
// browser calls it: one in a `*.public.ts` file answers 200, every other one the 401 every
// unauthorized request gets. The build is `vite build`, run by `vite preview` (the built Worker
// in workerd), so the check is of the code a release ships, not of the dev server. Its database is
// a schema of its own on the local Postgres, made fresh here and bound only in this build
// (COS_BUILT_CHECK, vite.config.ts).
//
// Release v0.1.0-beta.16 refused the sign-in page's own functions (`session.public.ts`) 401 to a
// signed-out browser: the request middleware judged a function by `serverFnMeta.filename`, which
// TanStack Start never gives a request middleware. The page renders them in-process, so a 200
// sign-in page hid it; the first admin's setup link, which calls `getSession` over HTTP once the
// page has read its token, showed it. The rule is judged now where the file is known (start.ts).
//
//   node scripts/check-built-server-fns.mjs [--skip-build] [--port 5393]
import { spawn, spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const APP = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const portArg = args.indexOf("--port");
const PORT = Number(portArg >= 0 ? args[portArg + 1] : (process.env.BUILT_CHECK_PORT ?? 5393));
const ORIGIN = `http://localhost:${PORT}`;
const PUBLIC_FILE = /\.public\.tsx?$/;

/** Each server function the build holds: its id, its name and its file, as TanStack Start names them. */
export function builtServerFns(serverDir) {
  const fns = new Map();
  const assets = join(serverDir, "assets");
  for (const file of readdirSync(assets).filter((f) => f.endsWith(".js"))) {
    const text = readFileSync(join(assets, file), "utf8");
    for (const m of text.matchAll(
      /id:\s*"([a-f0-9]{64})",\s*name:\s*"([^"]+)",\s*filename:\s*"([^"]+)"/g,
    )) {
      fns.set(m[1], { id: m[1], name: m[2], filename: m[3] });
    }
  }
  return [...fns.values()].sort((a, b) => a.filename.localeCompare(b.filename));
}

/** One call with no cookie, by the function's method (GET first; a 405 says it is POST). */
async function call(id) {
  const url = `${ORIGIN}/_serverFn/${id}`;
  const headers = { "x-tsr-serverFn": "true", origin: ORIGIN };
  let response = await fetch(url, { headers, redirect: "manual" });
  if (response.status === 405) response = await fetch(url, { method: "POST", headers });
  return { status: response.status, body: (await response.text()).slice(0, 200) };
}

async function waitForHealth(child, timeoutMs = 120_000) {
  const until = Date.now() + timeoutMs;
  for (;;) {
    if (child.exitCode !== null) throw new Error(`vite preview exited ${child.exitCode}`);
    try {
      const health = await fetch(`${ORIGIN}/api/health`);
      if (health.status === 200) return;
    } catch {
      // Not listening yet.
    }
    if (Date.now() > until) throw new Error(`vite preview did not answer ${ORIGIN}/api/health`);
    await new Promise((r) => setTimeout(r, 1000));
  }
}

/** This check's schema on the local Postgres, made fresh from the baseline (e2e/dev-server.mjs). */
async function builtCheckSchema() {
  const { ensureContainer, prepareDevPostgres } = await import("../../../scripts/dev-postgres.mjs");
  const { devPostgresUrl, devSchemaName } = await import("../dev-database.ts");
  ensureContainer();
  const schema = devSchemaName(resolve(APP, "../.."), "e2e", PORT);
  await prepareDevPostgres({ url: devPostgresUrl(process.env), schema, fresh: true });
  return schema;
}

async function main() {
  if (!args.includes("--skip-build")) {
    const schema = await builtCheckSchema();
    const build = spawnSync("pnpm", ["exec", "vite", "build"], {
      cwd: APP,
      stdio: "inherit",
      env: { ...process.env, COS_BUILT_CHECK: "1", COS_DEV_SCHEMA: schema },
    });
    if (build.status !== 0) process.exit(build.status ?? 1);
  }
  const fns = builtServerFns(join(APP, "dist", "server"));
  const names = fns.map((f) => `${f.filename}#${f.name}`);
  for (const want of [
    "src/server/session.public.ts#getSession",
    "src/server/session.public.ts#getSignInMethods",
    "src/server/system.ts#getSystemHealth",
    "src/server/call-operation.ts#callOperation",
  ]) {
    if (!names.includes(want)) throw new Error(`the build holds no ${want} (found ${names})`);
  }
  const preview = spawn(
    "pnpm",
    ["exec", "vite", "preview", "--port", String(PORT), "--strictPort"],
    {
      cwd: APP,
      stdio: ["ignore", "inherit", "inherit"],
      detached: true,
    },
  );
  const problems = [];
  try {
    await waitForHealth(preview);
    for (const fn of fns) {
      const answer = await call(fn.id);
      const isPublic = PUBLIC_FILE.test(fn.filename);
      const ok = isPublic
        ? answer.status === 200
        : answer.status === 401 && answer.body === '{"error":"unauthorized"}';
      const line = `${fn.filename} ${fn.name}: ${answer.status}${ok ? "" : ` ${answer.body}`}`;
      console.log(`${ok ? "ok  " : "FAIL"} ${line} (want ${isPublic ? "200" : "401"})`);
      if (!ok) problems.push(line);
    }
  } finally {
    // The preview's whole process group: pnpm, vite and workerd.
    try {
      process.kill(-preview.pid, "SIGTERM");
    } catch {
      // Already gone.
    }
  }
  if (problems.length) {
    console.error(`\n${problems.length} server function(s) answered a signed-out caller wrongly.`);
    process.exit(1);
  }
  console.log(`\nAll ${fns.length} server functions answered a signed-out caller as they should.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
