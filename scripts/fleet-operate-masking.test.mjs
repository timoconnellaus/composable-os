// Masking a multi-line secret in the fleet workflow's log. GitHub masks only the first line of an
// `::add-mask::` value, so every line after it would be printed to the public log as it is. The
// script is run as the workflow runs it (`node scripts/fleet-operate.mjs run`), with no
// FLEET_ENVIRONMENT: it masks its secrets first, then refuses before reaching anything outside, so
// its stdout is exactly what masking (and the refusal) wrote.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { jwkSecrets, sanitize } from "./fleet-operate.mjs";

const SCRIPT = fileURLToPath(new URL("./fleet-operate.mjs", import.meta.url));

const FIELDS = {
  kty: "RSA",
  kid: "b".repeat(32),
  n: "modulus-part-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
  e: "AQAB",
  d: "private-exponent-BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB",
  p: "prime-p-CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC",
  q: "prime-q-DDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDD",
  dp: "exponent-dp-EEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEE",
  dq: "exponent-dq-FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF",
  qi: "coefficient-qi-GGGGGGGGGGGGGGGGGGGGGGGGGGGGGG",
  alg: "RS256",
};
const PRIVATE = ["d", "p", "q", "dp", "dq", "qi", "n"];
const PRETTY = JSON.stringify(FIELDS, null, 2);
const PRETTY_B64 = Buffer.from(PRETTY).toString("base64");
const COMPACT = JSON.stringify(FIELDS);

/** Runs the script as the workflow does; returns its stdout as lines (the last, empty, dropped). */
function run(extra, { actions = true } = {}) {
  const env = {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    OP_ENV: "staging",
    ...(actions ? { GITHUB_ACTIONS: "true" } : {}),
    ...extra,
  };
  const r = spawnSync(process.execPath, [SCRIPT, "run"], { env, encoding: "utf8" });
  assert.equal(r.status, 2, `the run should refuse before cos:\n${r.stdout}\n${r.stderr}`);
  return r.stdout.split("\n").slice(0, -1);
}

const MASK = "::add-mask::";
const masked = (lines) => lines.filter((l) => l.startsWith(MASK)).map((l) => l.slice(MASK.length));
// What the run writes besides masking, when it refuses for want of FLEET_ENVIRONMENT.
const isRefusal = (l) => /^(refused|Refused|Result): /.test(l);

/** The lines of a text worth checking for (as long as the script's minimum for a key's part). */
const linesOf = (text) =>
  text
    .split(/\r?\n|\r/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 8);

/** Masking wrote only `::add-mask::` lines, each non-empty, and nothing of `text` elsewhere. */
function assertOnlyMaskLines(lines, text) {
  for (const l of lines) {
    if (l.startsWith(MASK)) {
      const v = l.slice(MASK.length);
      assert.ok(v.trim().length > 0, "an ::add-mask:: line with no value");
      assert.ok(
        !v.includes("\r"),
        `an ::add-mask:: value holds a line break: ${JSON.stringify(v)}`,
      );
      continue;
    }
    assert.ok(isRefusal(l), `masking wrote a line that is not ::add-mask::: ${JSON.stringify(l)}`);
    for (const part of linesOf(text))
      assert.ok(!l.includes(part), `a line of the secret was printed: ${JSON.stringify(l)}`);
  }
}

test("1. a JWK that is base64 of pretty-printed JSON: stdout holds only ::add-mask:: lines and no line of the JSON", () => {
  const lines = run({ FLEET_STREAM_SIGNING_JWK: PRETTY_B64 });
  assertOnlyMaskLines(lines, PRETTY);
  assert.ok(masked(lines).length > 0, "nothing was masked");
});

test("2. the same base64 JWK: each private field and n is masked on its own, before any other line is written", () => {
  const lines = run({ FLEET_STREAM_SIGNING_JWK: PRETTY_B64 });
  const firstOther = lines.findIndex((l) => !l.startsWith(MASK));
  const before = firstOther < 0 ? lines : lines.slice(0, firstOther);
  const values = masked(before);
  for (const f of PRIVATE)
    assert.ok(
      values.includes(FIELDS[f]),
      `${f} is not masked on its own line before the first other line`,
    );
  assert.ok(values.includes(PRETTY_B64), "the base64 text itself is not masked");
});

test("3. a raw (not base64) pretty-printed JSON JWK: only ::add-mask:: lines, each private field and n masked", () => {
  const lines = run({ FLEET_STREAM_SIGNING_JWK: PRETTY });
  assertOnlyMaskLines(lines, PRETTY);
  const values = masked(lines);
  for (const f of PRIVATE)
    assert.ok(values.includes(FIELDS[f]), `${f} is not masked on its own line`);
});

test("4. a compact single-line JWK: masked as before, the whole value and each field", () => {
  const lines = run({ FLEET_STREAM_SIGNING_JWK: COMPACT });
  assertOnlyMaskLines(lines, COMPACT);
  const values = masked(lines);
  assert.ok(values.includes(COMPACT), "the whole compact JWK is not masked");
  for (const f of [...PRIVATE, "kid"])
    assert.ok(values.includes(FIELDS[f]), `${f} is not masked on its own line`);
});

test("5. any multi-line secret that is not a JWK: each line masked, none printed (LF and CRLF)", () => {
  const lf =
    "first-line-of-token-AAAAAAAA\nsecond-line-of-token-BBBBBBB\n   third-line-indented-CCCCCC   ";
  const crlf = "crlf-line-one-DDDDDDDDDDDD\r\ncrlf-line-two-EEEEEEEEEEEE";
  const lines = run({ CLOUDFLARE_API_TOKEN: lf, GITHUB_TOKEN: crlf });
  assertOnlyMaskLines(lines, `${lf}\n${crlf}`);
  const values = masked(lines);
  for (const part of [...linesOf(lf), ...linesOf(crlf)])
    assert.ok(values.includes(part), `${part} is not masked on its own line`);
});

test("6. sanitize cuts every line of a multi-line secret out of text written to the log", () => {
  const secret =
    "first-line-of-token-AAAAAAAA\nsecond-line-of-token-BBBBBBB\n  third-line-CCCCCCCCCC";
  for (const part of linesOf(secret)) {
    const out = sanitize(`cos said: ${part} (and more)`, [secret]);
    assert.ok(!out.includes(part), `sanitize left a line of the secret: ${out}`);
  }
  assert.ok(!sanitize(`all of it: ${secret}`, [secret]).includes("AAAAAAAA"));
  // A base64 JWK's decoded JSON, line by line, with the secrets the run takes from it.
  for (const part of linesOf(PRETTY)) {
    const out = sanitize(`cos printed ${part} here`, jwkSecrets(PRETTY_B64));
    assert.ok(!out.includes(part), `sanitize left a line of the JWK: ${out}`);
  }
});

test("7. outside GitHub Actions, masking writes nothing", () => {
  const lines = run(
    {
      FLEET_STREAM_SIGNING_JWK: PRETTY_B64,
      CLOUDFLARE_API_TOKEN: "first-line-of-token-AAAAAAAA\nsecond-line-of-token-BBBBBBB",
    },
    { actions: false },
  );
  assert.deepEqual(
    lines.filter((l) => !isRefusal(l)),
    [],
    "masking wrote something outside GitHub Actions",
  );
});

test("the fleet's Postgres connection string: masked whole, its password and host, before the refusal", () => {
  const password = "npg_MaskingFixture0000";
  const host = "ep-masking-fixture-000000.ap-southeast-2.aws.neon.tech";
  const url = `postgresql://cos_fleet:${password}@${host}/neondb?sslmode=require`;
  const lines = run({ FLEET_DATABASE_URL: url });
  assertOnlyMaskLines(lines, url);
  for (const part of [url, password, host]) assert.ok(masked(lines).includes(part), part);
});
