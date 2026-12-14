// What a first deploy needs from the real wrangler configs, which no test account has ever proved
// (docs/first-deploy.md): Durable Object migrations a new account can apply. The app and the runner,
// whose configs this checked first, are not released Workers since stage 68 (ADR 1310): they run on
// Node and stage 70 deploys them on AWS. cos-checks is the released Worker of ours with a Durable
// Object (the gatekeepers' configs are vendored, UPSTREAMS.md).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { type DeployablePackage, readDeployablePackages } from "../manifest-lib.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const packages = readDeployablePackages(ROOT);
const worker = (dir: string) => packages.find((p) => p.dir === dir) as DeployablePackage;

describe("the release's Workers", () => {
  it("are neither the app nor the runner (they run on Node, stage 68)", () => {
    const dirs = packages.map((p) => p.dir);
    expect(dirs).not.toContain("apps/app");
    expect(dirs).not.toContain("apps/runner");
    expect(dirs).toContain("apps/checks");
  });
});

describe.each([["cos-checks", worker("apps/checks"), "apps/checks/src/worker.ts"]])(
  "%s Durable Object migrations",
  (_name, pkg, entry) => {
    const migrations: Record<string, string[] | undefined>[] = pkg.config.migrations;

    it("only create classes, so they apply to an account that never had the old ones", () => {
      for (const migration of migrations) {
        expect(Object.keys(migration).sort()).toEqual(["new_sqlite_classes", "tag"]);
      }
    });

    it("create only classes the Worker exports, and every class it binds", () => {
      const source = readFileSync(join(ROOT, entry), "utf8");
      const created = migrations.flatMap((m) => m.new_sqlite_classes ?? []);
      for (const name of created) expect(source).toMatch(new RegExp(`\\b${name}\\b`));
      for (const binding of pkg.config.durable_objects.bindings) {
        expect(created).toContain(binding.class_name);
      }
    });
  },
);
