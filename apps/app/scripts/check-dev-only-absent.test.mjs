// scripts/check-dev-only-absent.mjs: a build holding local development's one-click sign-in fails,
// by its chunk's name or by anything only it holds; a clean build passes; an empty one never does.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { DEV_ONLY_MARKERS, devOnlyFindings, SIGN_IN_MARKER } from "./check-dev-only-absent.mjs";

const roots = [];
after(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

/** A dist folder holding `files` (path → text). */
function dist(files) {
  const root = mkdtempSync(join(tmpdir(), "cos-dev-only-"));
  roots.push(root);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

const page = `function SignInPage(){return "${SIGN_IN_MARKER}"}`;

test("a build of the sign-in page without the dev sign-in passes", () => {
  assert.deepEqual(
    devOnlyFindings(
      dist({ "client/assets/sign-in-a1.js": page, "server/assets/sign-in-b2.js": page }),
    ),
    [],
  );
});

test("each dev-only marker, in the browser's assets or the Worker, fails", () => {
  for (const marker of DEV_ONLY_MARKERS) {
    for (const part of ["client", "server"]) {
      const findings = devOnlyFindings(
        dist({
          "client/assets/sign-in-a1.js": page,
          "server/assets/sign-in-b2.js": page,
          [`${part}/assets/chunk-c3.js`]: `const x = '${marker}';`,
        }),
      );
      assert.equal(findings.length, 1, `${marker} in ${part}: ${findings}`);
      assert.match(findings[0], new RegExp(`^${part}/assets/chunk-c3\\.js: holds`));
    }
  }
});

test("the module's own chunk fails by its name", () => {
  const findings = devOnlyFindings(
    dist({
      "client/assets/sign-in-a1.js": page,
      "server/assets/sign-in-b2.js": page,
      "client/assets/dev-quick-sign-in-d4.js": "export default 1",
    }),
  );
  assert.deepEqual(findings, ["client/assets/dev-quick-sign-in-d4.js: the module's own chunk"]);
});

test("a source map naming the module in the dropped branch is not the shipped code", () => {
  const findings = devOnlyFindings(
    dist({
      "client/assets/sign-in-a1.js": page,
      "server/assets/sign-in-b2.js": page,
      "server/assets/sign-in-b2.js.map":
        '{"sourcesContent":["import(\\"../components/dev-quick-sign-in.tsx\\")"]}',
    }),
  );
  assert.deepEqual(findings, []);
});

test("a missing or empty build never passes", () => {
  assert.deepEqual(devOnlyFindings(dist({ "client/assets/other.js": "1" })), [
    "server/ is missing: build the app first",
    `no file holds the sign-in page ("${SIGN_IN_MARKER}")`,
  ]);
});
