#!/usr/bin/env node
// Acceptance criterion 9 of stage 24 (ADR 0423): the npm packages built from the release commit
// are enough to make and build a client repo, in a fresh folder with no access to this
// repository. It installs the CLI from its tarball, runs `cos create` against the release built
// in the same run (`--bundle-dir`), installs the new repo with every @composable-os package taken
// from the tarballs, then type-checks it and builds its web app.
//
// Then a fresh product repository (stage 92 Part C): the fixture product in a repository of its
// own, with the product framework and the demo data's from the tarballs, checked with
// `cos product check` against the release's catalog.json and tested with `cos product test` on
// this checkout's runner (`--platform-source`: the release is not published yet).
//
// Usage: node scripts/release/check-npm-packages.ts --npm npm-out --bundle-dir release-out
//          --version 1.2.3 [--release crm] [--keep]
//
// Third-party packages (React, TanStack, Vite, wrangler) come from the npm registry; nothing comes
// from this checkout.
import { execFileSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { BUILD_HOST } from "@composable-os/hosts";

function arg(name: string, fallback?: string): string {
  const args = process.argv.slice(2);
  const at = args.indexOf(`--${name}`);
  const value = at >= 0 ? args[at + 1] : fallback;
  if (!value) throw new Error(`--${name} is required`);
  return value;
}

const npmDir = resolve(arg("npm"));
const bundleDir = resolve(arg("bundle-dir"));
const version = arg("version");
// The fixture by default: what build-release.ts builds when no host is named (stage 92 Part D).
const release = arg("release", BUILD_HOST);
const keep = process.argv.includes("--keep");

const tarballs = JSON.parse(readFileSync(join(npmDir, "tarballs.json"), "utf8")) as string[];
/** Package name → `file:` tarball, read from each tarball's own package.json. */
const overrides: Record<string, string> = {};
for (const file of tarballs) {
  const listing = execFileSync("tar", ["-xOzf", join(npmDir, file), "package/package.json"], {
    encoding: "utf8",
  });
  overrides[(JSON.parse(listing) as { name: string }).name] = `file:${join(npmDir, file)}`;
}

const run = (cmd: string, args: string[], cwd: string, env: Record<string, string> = {}) => {
  console.log(`\n$ ${cmd} ${args.join(" ")}   (in ${cwd})`);
  execFileSync(cmd, args, { cwd, stdio: "inherit", env: { ...process.env, CI: "true", ...env } });
};

const work = mkdtempSync(join(tmpdir(), "cos-npm-check-"));
try {
  // 1. The CLI, from its tarball alone.
  const tool = join(work, "tool");
  mkdirSync(tool, { recursive: true });
  writeFileSync(
    join(tool, "package.json"),
    JSON.stringify({
      private: true,
      dependencies: { "@composable-os/cli": overrides["@composable-os/cli"] },
      overrides,
    }),
  );
  run("npm", ["install", "--no-audit", "--no-fund"], tool);

  // 2. A new client repo from the release, as `npm create composable-os` makes it.
  run(
    "node",
    [
      join(tool, "node_modules", "@composable-os", "cli", "dist", "cli.js"),
      "create",
      "shop",
      "--release",
      release,
      "--version",
      version,
      "--bundle-dir",
      bundleDir,
      "--unverified",
      "--with-mobile",
      "--yes",
    ],
    work,
  );

  // 3. Installed with the platform's packages from the tarballs, then checked and built.
  const shop = join(work, "shop");
  const pkg = JSON.parse(readFileSync(join(shop, "package.json"), "utf8"));
  pkg.pnpm = { ...(pkg.pnpm ?? {}), overrides };
  writeFileSync(join(shop, "package.json"), JSON.stringify(pkg, null, 2));
  // An org extension (the lifecycle pack's source, as test data), checked by the installed `cos`
  // with the SDK source and migrations it carries.
  mkdirSync(join(shop, "extensions", "lifecycle"), { recursive: true });
  writeFileSync(
    join(shop, "extensions", "lifecycle", "index.ts"),
    readFileSync(join(import.meta.dirname, "..", "..", "packs", "lifecycle", "index.ts"), "utf8"),
  );
  writeFileSync(
    join(shop, "extensions", "lifecycle", "package.json"),
    JSON.stringify({ name: "lifecycle", version: "0.1.0", private: true, type: "module" }),
  );
  run("pnpm", ["install", "--no-frozen-lockfile"], shop);
  run("pnpm", ["cos", "ext", "check", "extensions/lifecycle"], shop);
  run("pnpm", ["--dir", "apps/web", "typecheck"], shop);
  run("pnpm", ["--dir", "apps/mobile", "typecheck"], shop);
  run("pnpm", ["--dir", "apps/web", "build"], shop);
  // The same screens as static files (stage 75 step 2): no server code, checked by its tests.
  // It requires the host's address: an example one, as nothing here is deployed.
  run("pnpm", ["--dir", "apps/web", "build:browser"], shop, {
    COS_HOST_URL: "https://admin.example.com",
  });
  run("pnpm", ["--dir", "apps/web", "test"], shop);
  // 4. A fresh product repository: the fixture product, as a product repository writes one.
  checkProductRepository(join(work, "products-repo"));
  console.log(
    `\nnpm packages ${version}: a fresh client repo installs them, type-checks and builds; a fresh product repository checks and tests its products.`,
  );
} finally {
  if (keep) console.log(`kept ${work}`);
  else rmSync(work, { recursive: true, force: true });
}

/**
 * The platform's fixture product copied into a repository of its own, its imports of the
 * framework by relative path written as a product repository writes them (by package name).
 */
function copyFixtureProduct(into: string) {
  const ROOT = join(import.meta.dirname, "..", "..");
  cpSync(join(ROOT, "products", "fixture"), into, { recursive: true });
  const rewrite = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) rewrite(path);
      else if (path.endsWith(".ts")) {
        const text = readFileSync(path, "utf8")
          .replace(
            /from "(?:\.\.\/)+src\/testing\/suite\.ts"/g,
            'from "@composable-os/products/testing/suite"',
          )
          .replace(
            /from "(?:\.\.\/)+src\/testing\/index\.ts"/g,
            'from "@composable-os/products/testing"',
          )
          .replace(/from "(?:\.\.\/)+src\/[a-z-]+\.ts"/g, 'from "@composable-os/products"');
        writeFileSync(path, text);
      }
    }
  };
  rewrite(into);
  return JSON.parse(readFileSync(join(ROOT, "products", "released.json"), "utf8")).fixture;
}

function checkProductRepository(repo: string) {
  mkdirSync(join(repo, "products", "test"), { recursive: true });
  const released = copyFixtureProduct(join(repo, "products", "fixture"));
  writeFileSync(
    join(repo, "platform.json"),
    `${JSON.stringify({ version, release: "fixture" })}\n`,
  );
  writeFileSync(
    join(repo, "products", "catalogue.ts"),
    [
      'import type { DemoDataset } from "@composable-os/demo-data";',
      'import type { Product } from "@composable-os/products";',
      'import { fixture as fixtureDemo } from "./fixture/demo/index.ts";',
      'import { fixture } from "./fixture/product.ts";',
      "",
      "export const products: Readonly<Record<string, Product>> = { [fixture.id]: fixture };",
      "export const demos: Readonly<Record<string, DemoDataset>> = { [fixture.id]: fixtureDemo };",
      "",
    ].join("\n"),
  );
  writeFileSync(
    join(repo, "products", "test", "fixture.test.ts"),
    'import { productTest } from "@composable-os/products/testing/suite";\n\nproductTest("fixture");\n',
  );
  writeFileSync(
    join(repo, "products", "released.json"),
    `${JSON.stringify({ fixture: released }, null, 2)}\n`,
  );
  const platform = (name: string) => overrides[name] as string;
  writeFileSync(
    join(repo, "package.json"),
    JSON.stringify(
      {
        name: "products-repo",
        private: true,
        type: "module",
        devDependencies: {
          "@composable-os/cli": platform("@composable-os/cli"),
          "@composable-os/demo-data": platform("@composable-os/demo-data"),
          "@composable-os/products": platform("@composable-os/products"),
          "@composable-os/sdk": platform("@composable-os/sdk"),
        },
        pnpm: { overrides },
      },
      null,
      2,
    ),
  );
  run("pnpm", ["install", "--no-frozen-lockfile"], repo);
  run("pnpm", ["exec", "cos", "product", "check", "--bundle-dir", bundleDir, "--unverified"], repo);
  run(
    "pnpm",
    ["exec", "cos", "product", "test", "--platform-source", join(import.meta.dirname, "..", "..")],
    repo,
  );
}
