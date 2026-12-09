// Masking a multi-line secret in the fleet staging check's log. GitHub masks only the first line of
// an `::add-mask::` value, so every line after it would be printed to the log as it is.
//
// The script is run as the workflow runs it (`node scripts/fleet-staging-check.mjs check`): it
// masks the account's token and id first, then stops before reaching anything outside. The
// Cloudflare API points at a closed local port (so the workers.dev subdomain lookup fails, and
// is skipped as the script already skips it), and the work folder is refused because it would be
// inside the checkout. So its stdout is exactly what masking wrote.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { sanitize } from "./fleet-staging-check.mjs";

const SCRIPT = fileURLToPath(new URL("./fleet-staging-check.mjs", import.meta.url));
const ROOT = resolve(dirname(SCRIPT), "..");

const ACCOUNT_ID = "acct0123456789abcdef0123456789ab";
// The check database's connection string (stage 67 step 13), made up: masked first, whole and by
// its parts (the password as written and decoded, the host), before the token and the account.
const DATABASE_URL = "postgresql://owner:p%40ss-0123456789abcdef@db-host-0123456789.example/check";
const DATABASE_PARTS = [
  DATABASE_URL,
  "p%40ss-0123456789abcdef",
  "p@ss-0123456789abcdef",
  "db-host-0123456789.example",
];
const DATABASE_MASKS = DATABASE_PARTS.map((part) => `::add-mask::${part}\n`).join("");

/** Runs `check` with the given token; returns its stdout and stderr. */
function runCheck(token, { actions = true } = {}) {
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (k.startsWith("GITHUB_")) delete env[k];
  Object.assign(env, {
    CLOUDFLARE_API_TOKEN: token,
    CLOUDFLARE_ACCOUNT_ID: ACCOUNT_ID,
    FLEET_DATABASE_URL: DATABASE_URL,
    COS_CLOUDFLARE_API: "http://127.0.0.1:9",
    // Inside the checkout: the work folder is refused, after masking and before any work.
    RUNNER_TEMP: ROOT,
  });
  if (actions) env.GITHUB_ACTIONS = "true";
  const r = spawnSync(process.execPath, [SCRIPT, "check", "--run", "424242"], {
    cwd: ROOT,
    env,
    encoding: "utf8",
    timeout: 60_000,
  });
  assert.match(
    r.stderr,
    /outside the checkout/,
    `the run stops at the work folder, after masking: ${r.stderr}`,
  );
  for (const part of DATABASE_PARTS.slice(1)) assert.ok(!r.stderr.includes(part), "stderr");
  return r;
}

const MULTI = [
  "-----BEGIN PRIVATE KEY-----",
  "MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQC7",
  "  second-line-of-the-secret-QWERTYUIOPASDFGHJKL  ",
  "",
  "third-line-ZXCVBNMLKJHGFDSA",
  "-----END PRIVATE KEY-----",
].join("\n");

test("1. a multi-line secret is masked line by line, and stdout holds only ::add-mask:: lines", () => {
  const { stdout } = runCheck(MULTI);
  const lines = stdout.split("\n");
  assert.equal(lines.pop(), "", "stdout ends with a line break");
  for (const line of lines)
    assert.match(
      line,
      /^::add-mask::\S/,
      `only mask commands on stdout, not ${JSON.stringify(line)}`,
    );
  assert.deepEqual(lines, [
    ...DATABASE_PARTS.map((part) => `::add-mask::${part}`),
    "::add-mask::-----BEGIN PRIVATE KEY-----",
    "::add-mask::MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQC7",
    "::add-mask::second-line-of-the-secret-QWERTYUIOPASDFGHJKL",
    "::add-mask::third-line-ZXCVBNMLKJHGFDSA",
    "::add-mask::-----END PRIVATE KEY-----",
    `::add-mask::${ACCOUNT_ID}`,
  ]);
});

test("1b. a secret with CRLF line breaks: no line break or carriage return inside any mask", () => {
  const { stdout } = runCheck("first-line-AAAAAAAA\r\nsecond-line-BBBBBBBB\r\n");
  assert.ok(!stdout.includes("\r"), `no carriage return on stdout: ${JSON.stringify(stdout)}`);
  assert.equal(
    stdout,
    `${DATABASE_MASKS}::add-mask::first-line-AAAAAAAA\n::add-mask::second-line-BBBBBBBB\n::add-mask::${ACCOUNT_ID}\n`,
  );
});

test("2. a single-line secret is masked as before: one ::add-mask:: line with the value", () => {
  const token = "single-line-token-0123456789abcdefABCDEF";
  const { stdout } = runCheck(token);
  assert.equal(stdout, `${DATABASE_MASKS}::add-mask::${token}\n::add-mask::${ACCOUNT_ID}\n`);
});

test("3. outside GitHub Actions, masking writes nothing", () => {
  assert.equal(runCheck(MULTI, { actions: false }).stdout, "");
  assert.equal(runCheck("single-line-token-0123456789", { actions: false }).stdout, "");
});

test("4. what the staging check writes has each line of a multi-line secret cut out", () => {
  const out = sanitize(
    "deploy said: second-line-of-the-secret-QWERTYUIOPASDFGHJKL then third-line-ZXCVBNMLKJHGFDSA",
    [MULTI],
  );
  assert.ok(!out.includes("second-line-of-the-secret"), out);
  assert.ok(!out.includes("third-line-ZXCVBNML"), out);
  assert.ok(out.startsWith("deploy said: "), out);
});

test("4b. a whole secret, multi-line or single, is still cut; a too-short one is not", () => {
  assert.equal(sanitize(`a ${MULTI} b`, [MULTI]).includes("MIIEvQIBADAN"), false);
  assert.equal(sanitize("token=abcd1234 ok", ["abcd1234"]), "token=*** ok");
  assert.equal(sanitize("the cat sat", ["at"]), "the cat sat");
  assert.equal(sanitize("nothing here", []), "nothing here");
});

test("5. the staging check masks through fleet-operate's helper, not its own ::add-mask:: writer", () => {
  const source = readFileSync(SCRIPT, "utf8");
  const code = source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .filter((l) => !/^\s*\/\//.test(l))
    .join("\n");
  assert.ok(
    !code.includes("add-mask"),
    "fleet-staging-check.mjs writes no ::add-mask:: itself; it uses the shared helper",
  );
  assert.match(
    code,
    /import\s*\{[^}]*\b(githubMask|maskCommands|maskValues)\b[^}]*\}\s*from\s*["']\.\/fleet-operate\.mjs["']/,
    "it imports the masking helper from ./fleet-operate.mjs",
  );
});
