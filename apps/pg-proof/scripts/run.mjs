#!/usr/bin/env node
// Calls the deployed proof (scripts/deploy.mjs) through every check, in order, and writes what it
// answered to --out as JSON. PROOF_URL (or PROOF_URL_FILE) and PROOF_KEY must be set; the address
// is never printed.
//
//   node scripts/run.mjs --out results.json [--skip-setup] [--skip-teardown] [--only timing,page]
import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    out: { type: "string" },
    only: { type: "string" },
    "skip-setup": { type: "boolean", default: false },
    "skip-teardown": { type: "boolean", default: false },
    requests: { type: "string", default: "10" },
  },
});
const base = (
  process.env.PROOF_URL ??
  (process.env.PROOF_URL_FILE ? readFileSync(process.env.PROOF_URL_FILE, "utf8") : "")
)
  .trim()
  .replace(/\/$/, "");
const key = process.env.PROOF_KEY;
if (!/^https:\/\/[a-z0-9.-]+$/.test(base) || !key) {
  console.error("PROOF_URL (or PROOF_URL_FILE) and PROOF_KEY must be set");
  process.exit(2);
}

// A new secret takes a few seconds to reach everywhere the Worker runs: the first calls wait.
let reached = false;
async function call(method, path) {
  const deadline = Date.now() + 90_000;
  for (;;) {
    const started = Date.now();
    const response = await fetch(`${base}${path}`, { method, headers: { "x-proof-key": key } });
    const body = await response.json().catch(() => null);
    if (response.ok || (reached && response.status === 500)) {
      reached = true;
      return {
        status: response.status,
        roundTripFromHere: Date.now() - started,
        placement: response.headers.get("cf-placement"),
        ...body,
      };
    }
    if (reached || Date.now() > deadline)
      throw new Error(`${path}: ${response.status} ${JSON.stringify(body)}`);
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
}

const requests = Number(values.requests);
const steps = [
  ["where", "GET", "/where"],
  ["prepare", "POST", "/prepare"],
  ["setup", "POST", "/setup"],
  ["units", "GET", "/units"],
  ["timing", "GET", "/timing?n=20"],
  ["isolation", "GET", "/isolation"],
  ["pinned", "GET", "/pinned"],
  ["connect", "GET", "/connect?n=10"],
  ["connectPerRequest", "GET", "/connect?n=1", requests],
  ["page", "GET", "/page?n=5"],
  ["pagePerRequest", "GET", "/page?n=1", requests],
  ["oneSync", "GET", "/one-sync"],
  ["escaped", "GET", "/escaped"],
  ["where", "GET", "/where"],
  ["teardown", "POST", "/teardown"],
];
const only = values.only?.split(",");
const out = {};
for (const [name, method, path, times = 1] of steps) {
  if (only && !only.includes(name) && name !== "where") continue;
  if (values["skip-setup"] && (name === "prepare" || name === "setup")) continue;
  if (values["skip-teardown"] && name === "teardown") continue;
  const answers = [];
  for (let i = 0; i < times; i += 1) answers.push(await call(method, path));
  out[name] = times === 1 ? answers[0] : answers;
  console.log(`${name}: ${JSON.stringify(out[name]).slice(0, 600)}`);
}
if (values.out) writeFileSync(values.out, `${JSON.stringify(out, null, 2)}\n`);
