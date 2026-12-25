// Proves the check that the packages moved to Node stay off the Workers runtime (stage 68 step 2,
// part of criteria 1 and 14): every way to import a `cloudflare:` module is
// caught, the same words in a string are not, a vitest config on the Workers
// pool is caught, a kept file names the step that removes it and goes from the list with it, and
// the real repository passes. Run by `pnpm lint` with `node --test`.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  checkWorkersRuntime,
  GUARDED,
  KEPT,
  usesWorkersPool,
  workersImports,
} from "./check-workers-runtime.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

test("the repository passes", () => {
  assert.deepEqual(checkWorkersRuntime(root), []);
});

test("packages/core and packages/db are guarded", () => {
  assert.ok(GUARDED.includes("packages/core"));
  assert.ok(GUARDED.includes("packages/db"));
});

test("every kept file says the step or stage that removes it", () => {
  for (const [file, until] of Object.entries(KEPT)) {
    assert.match(until, /\b(step|stage)s? \d+/, `${file}: ${until}`);
  }
});

test("each import form is caught, of any of the runtime's modules", () => {
  for (const text of [
    'import { env } from "cloudflare:workers";',
    "import { env as e } from 'cloudflare:workers';",
    'import * as cf from "cloudflare:workers";',
    'import "cloudflare:workers";',
    'import type { DurableObject } from "cloudflare:workers";',
    'export { env } from "cloudflare:workers";',
    'export * from "cloudflare:workers";',
    'const m = await import("cloudflare:workers");',
    'import { NonRetryableError } from "cloudflare:workflows";',
    'import { env, SELF } from "cloudflare:test";',
    'import {\n  env,\n} from "cloudflare:test";',
    'import { connect } from "cloudflare:sockets";',
    'import { EmailMessage } from "cloudflare:email";',
  ]) {
    assert.equal(workersImports(text).length, 1, text);
  }
});

test("another module, or the words in a string or a comment, are not caught", () => {
  for (const text of [
    'import { env } from "./env.ts";',
    'import { cloudflareTest } from "@cloudflare/vitest-plugin";',
    "const script = 'import { DurableObject } from \"cloudflare:workers\"; export class P {}';",
    '// import { env } from "cloudflare:workers";',
    '/* import { env } from "cloudflare:test"; */',
  ]) {
    assert.deepEqual(workersImports(text), [], text);
  }
});

test("a vitest config on the Workers pool is caught, a Node one is not", () => {
  assert.equal(
    usesWorkersPool('import { cloudflareTest } from "@cloudflare/vitest-plugin";'),
    true,
  );
  assert.equal(
    usesWorkersPool('import { defineWorkersTestConfig } from "@composable-os/config/vitest";'),
    true,
  );
  assert.equal(
    usesWorkersPool('import { defineNodeTestConfig } from "@composable-os/config/vitest";'),
    false,
  );
});

/** A repository of one guarded package, with the files given. */
function fixture(files) {
  const dir = mkdtempSync(join(tmpdir(), "cos-workers-runtime-"));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return dir;
}

test("a new import, in source, a test or a config, fails with its file", () => {
  const dir = fixture({
    "packages/core/src/a.ts": 'import { env } from "cloudflare:workers";\n',
    "packages/core/test/b.test.ts": 'import { env } from "cloudflare:test";\n',
    "packages/db/vitest.config.ts": 'import { cloudflareTest } from "@cloudflare/vitest-plugin";\n',
    "packages/db/src/fine.ts": 'export const x = "cloudflare:workers";\n',
    "packages/core/node_modules/dep/index.ts": 'import { env } from "cloudflare:workers";\n',
  });
  try {
    const found = checkWorkersRuntime(dir, { kept: {} });
    assert.equal(found.length, 3, found.join("\n"));
    assert.ok(found.some((f) => f.startsWith("packages/core/src/a.ts:")));
    assert.ok(found.some((f) => f.startsWith("packages/core/test/b.test.ts:")));
    assert.ok(found.some((f) => f.startsWith("packages/db/vitest.config.ts:")));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a kept file passes; a kept entry whose file is gone or clean fails", () => {
  const dir = fixture({
    "packages/db/src/parking.ts": 'import { DurableObject } from "cloudflare:workers";\n',
    "packages/db/src/clean.ts": "export const x = 1;\n",
  });
  try {
    const kept = {
      "packages/db/src/parking.ts": "step 8",
      "packages/db/src/clean.ts": "step 9",
      "packages/db/src/gone.ts": "step 9",
    };
    const found = checkWorkersRuntime(dir, { kept });
    assert.equal(found.length, 2, found.join("\n"));
    assert.ok(found.some((f) => f.startsWith("packages/db/src/clean.ts:")));
    assert.ok(found.some((f) => f.startsWith("packages/db/src/gone.ts:")));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
