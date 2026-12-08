// COS-23: before cos deploy and cos upgrade type-check a client repo's apps, each app's packages
// must be installed. These are the rules (examples 3 and 6); the commands' behaviour around them is
// in client-repo.test.ts.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { notInstalled } from "../src/app-installs.ts";

const scratchRoot = join(import.meta.dirname, ".scratch-installs");
mkdirSync(scratchRoot, { recursive: true });
afterAll(() => rmSync(scratchRoot, { recursive: true, force: true }));

/** A repo with an app at `app` naming `deps`, and the files given (path → content). */
function repo(app: string, deps: string[], files: Record<string, string> = {}): string {
  const root = mkdtempSync(join(scratchRoot, "repo-"));
  mkdirSync(join(root, app), { recursive: true });
  writeFileSync(
    join(root, app, "package.json"),
    JSON.stringify({ dependencies: Object.fromEntries(deps.map((d) => [d, "1.0.0"])) }),
  );
  writeFileSync(join(root, app, "tsconfig.json"), JSON.stringify({ include: ["src"] }));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(join(root, path, ".."), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
}

const pkg = (name: string) => ({ [`${name}/package.json`]: JSON.stringify({ name }) });

describe("an app's packages are installed (example 3)", () => {
  it("when each dependency is in a node_modules walking up from the app, and its extends resolves", () => {
    const root = repo("apps/web", ["@cos-test/kit", "cos-test-ui", "cos-test-base"], {
      ...pkg("apps/web/node_modules/@cos-test/kit"),
      ...pkg("node_modules/cos-test-ui"),
      ...pkg("node_modules/cos-test-base"),
      "node_modules/cos-test-base/tsconfig.base.json": "{}",
      "apps/web/tsconfig.json": JSON.stringify({ extends: "cos-test-base/tsconfig.base" }),
    });
    expect(notInstalled(root, ["apps/web"])).toEqual([]);
  });

  it("not when a dependency is in no node_modules", () => {
    const root = repo(
      "apps/web",
      ["cos-test-ui", "cos-test-missing"],
      pkg("node_modules/cos-test-ui"),
    );
    expect(notInstalled(root, ["apps/web"])).toEqual([
      "apps/web: packages not installed. Run: pnpm install",
    ]);
  });

  it("not when its tsconfig's extends names a package that isn't there, even with no dependencies", () => {
    const root = repo("mobile", [], {
      "mobile/tsconfig.json": JSON.stringify({ extends: "cos-test-expo/tsconfig.base" }),
    });
    expect(notInstalled(root, ["mobile"])).toHaveLength(1);
  });

  it("not when its tsconfig's extends names a file the package doesn't have", () => {
    const root = repo("mobile", [], {
      ...pkg("mobile/node_modules/cos-test-expo"),
      "mobile/tsconfig.json": JSON.stringify({ extends: "cos-test-expo/tsconfig.base" }),
    });
    expect(notInstalled(root, ["mobile"])).toHaveLength(1);
  });

  it("follows a relative extends to the tsconfig it names, and an array of them", () => {
    const root = repo("mobile", [], {
      "mobile/tsconfig.json": JSON.stringify({ extends: ["./tsconfig.shared.json"] }),
      "mobile/tsconfig.shared.json": JSON.stringify({ extends: "cos-test-expo/tsconfig.base" }),
    });
    expect(notInstalled(root, ["mobile"])).toHaveLength(1);
    writeFileSync(
      join(root, "mobile/tsconfig.shared.json"),
      JSON.stringify({ extends: "./tsconfig.base" }),
    );
    expect(notInstalled(root, ["mobile"])).toHaveLength(1);
    writeFileSync(join(root, "mobile/tsconfig.base.json"), "{ // a comment, as tsconfigs have\n}");
    expect(notInstalled(root, ["mobile"])).toEqual([]);
  });
});

describe("the command follows the nearest lockfile (example 6)", () => {
  for (const [lockfile, command] of [
    ["package-lock.json", "npm install"],
    ["pnpm-lock.yaml", "pnpm install"],
    ["yarn.lock", "yarn install"],
    ["bun.lock", "bun install"],
    ["bun.lockb", "bun install"],
  ] as const) {
    it(`${lockfile} in the app gives cd <app> && ${command}`, () => {
      const root = repo("mobile", ["cos-test-missing"], { [`mobile/${lockfile}`]: "" });
      expect(notInstalled(root, ["mobile"])).toEqual([
        `mobile: packages not installed. Run: cd mobile && ${command}`,
      ]);
    });

    it(`${lockfile} in the repo root gives ${command}, with no cd`, () => {
      const root = repo("apps/web", ["cos-test-missing"], { [lockfile]: "" });
      expect(notInstalled(root, ["apps/web"])).toEqual([
        `apps/web: packages not installed. Run: ${command}`,
      ]);
    });
  }

  it("takes the nearest: the app's own lockfile over the root's", () => {
    const root = repo("mobile", ["cos-test-missing"], {
      "pnpm-lock.yaml": "",
      "mobile/package-lock.json": "",
    });
    expect(notInstalled(root, ["mobile"])).toEqual([
      "mobile: packages not installed. Run: cd mobile && npm install",
    ]);
  });

  it("a lockfile between the app and the root gives cd to its folder", () => {
    const root = repo("apps/native/app", ["cos-test-missing"], {
      "pnpm-lock.yaml": "",
      "apps/native/yarn.lock": "",
    });
    expect(notInstalled(root, ["apps/native/app"])).toEqual([
      "apps/native/app: packages not installed. Run: cd apps/native && yarn install",
    ]);
  });

  it("with no lockfile, falls back to the repo's package manager as cos upgrade picks it", () => {
    const root = repo("mobile", ["cos-test-missing"]);
    expect(notInstalled(root, ["mobile"])).toEqual([
      "mobile: packages not installed. Run: pnpm install",
    ]);
  });

  it("gives one line per app, in order (example 7)", () => {
    const root = repo("apps/web", ["cos-test-missing"], {
      "apps/mobile/package.json": JSON.stringify({ dependencies: { "cos-test-missing": "1" } }),
      "apps/mobile/tsconfig.json": "{}",
      "package-lock.json": "",
    });
    expect(notInstalled(root, ["apps/web", "apps/mobile"])).toEqual([
      "apps/web: packages not installed. Run: npm install",
      "apps/mobile: packages not installed. Run: npm install",
    ]);
  });
});
