#!/usr/bin/env node
// Prepares local development: creates each Worker's .dev.vars from its .dev.vars.example when
// missing (generating BETTER_AUTH_SECRET and opening sign-up so the e2e test user can be created),
// then builds this checkout's schema in the local Postgres from the baseline.
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { devPostgresUrl, devSchemaName } from "../apps/app/dev-database.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

for (const app of ["apps/app", "apps/runner"]) {
  const example = join(root, app, ".dev.vars.example");
  const target = join(root, app, ".dev.vars");
  if (existsSync(target) || !existsSync(example)) continue;
  copyFileSync(example, target);
  let vars = readFileSync(target, "utf8")
    .replace(/^BETTER_AUTH_SECRET=$/m, `BETTER_AUTH_SECRET=${randomBytes(32).toString("hex")}`)
    // Customer sign-in locally (its own secret, never the staff one), for the buyer's journey.
    .replace(/^CUSTOMER_AUTH_SECRET=$/m, `CUSTOMER_AUTH_SECRET=${randomBytes(32).toString("hex")}`)
    // Signing at the desk locally (stage 44 step 6): the desk origin's own secret.
    .replace(/^DESK_SECRET=$/m, `DESK_SECRET=${randomBytes(32).toString("hex")}`);
  if (app === "apps/app") vars += "\n# Local only: anyone can sign up.\nAUTH_ALLOW_SIGNUP=true\n";
  writeFileSync(target, vars);
  console.log(`created ${app}/.dev.vars`);
}

// Stage 41: customer sign-in locally (a member signing in to log a session, in the programs e2e
// spec). Its own secret, never the staff one; added once to a .dev.vars that lacks it.
{
  const target = join(root, "apps/app/.dev.vars");
  if (existsSync(target)) {
    const vars = readFileSync(target, "utf8");
    if (!/^CUSTOMER_AUTH_SECRET=./m.test(vars)) {
      writeFileSync(
        target,
        `${vars.replace(/^CUSTOMER_AUTH_SECRET=.*$/m, "").trimEnd()}\n# Local only: customer sign-in.\nCUSTOMER_AUTH_SECRET=${randomBytes(32).toString("hex")}\n`,
      );
      console.log("added CUSTOMER_AUTH_SECRET to apps/app/.dev.vars");
    }
  }
}

// Stage 44 step 6: signing at the desk locally, on http://desk.localhost:<port> (the desk origin is
// a hostname of its own). Its own secret, never another; added once to a .dev.vars that lacks it.
{
  const target = join(root, "apps/app/.dev.vars");
  if (existsSync(target)) {
    let vars = readFileSync(target, "utf8");
    let added = false;
    if (!/^DESK_SECRET=./m.test(vars)) {
      vars = `${vars.replace(/^DESK_SECRET=.*$/m, "").trimEnd()}\n# Local only: the desk origin's secret.\nDESK_SECRET=${randomBytes(32).toString("hex")}\n`;
      added = true;
    }
    if (!/^DESK_HOSTNAME=./m.test(vars)) {
      vars = `${vars.replace(/^DESK_HOSTNAME=.*$/m, "").trimEnd()}\nDESK_HOSTNAME=desk.localhost\n`;
      added = true;
    }
    if (added) {
      writeFileSync(target, vars);
      console.log("added the desk's settings to apps/app/.dev.vars");
    }
  }
}

// Stage 87 step 2: the builder's preview locally, on http://preview.localhost:<port> (the draft's
// copy, DRAFT_DB, has a hostname of its own as the desk does). Added once to a .dev.vars that lacks it.
{
  const target = join(root, "apps/app/.dev.vars");
  if (existsSync(target)) {
    const vars = readFileSync(target, "utf8");
    if (!/^COS_PREVIEW_ORIGIN=./m.test(vars)) {
      writeFileSync(
        target,
        `${vars.replace(/^COS_PREVIEW_ORIGIN=.*$/m, "").trimEnd()}\nCOS_PREVIEW_ORIGIN=http://preview.localhost\n`,
      );
      console.log("added the builder's preview origin to apps/app/.dev.vars");
    }
  }
}

// In a git worktree, copy provider keys (AI_KEY_*) from the main checkout's apps/app/.dev.vars
// when this worktree's file lacks them, so keys set once (for example voice: AssemblyAI,
// ElevenLabs) work in every worktree. Values are never printed.
const mainCheckout = (() => {
  try {
    const common = execFileSync(
      "git",
      ["rev-parse", "--path-format=absolute", "--git-common-dir"],
      {
        cwd: root,
        encoding: "utf8",
      },
    ).trim();
    const main = dirname(common);
    return main === root ? null : main;
  } catch {
    return null;
  }
})();
const appVarsTarget = join(root, "apps/app/.dev.vars");
const mainAppVars = mainCheckout ? join(mainCheckout, "apps/app/.dev.vars") : null;
if (mainAppVars && existsSync(mainAppVars) && existsSync(appVarsTarget)) {
  const current = readFileSync(appVarsTarget, "utf8");
  const missing = readFileSync(mainAppVars, "utf8")
    .split("\n")
    .filter((line) => /^AI_KEY_[A-Z0-9_]+=.+/.test(line))
    .filter((line) => !new RegExp(`^${line.split("=")[0]}=`, "m").test(current));
  if (missing.length > 0) {
    writeFileSync(
      appVarsTarget,
      `${current.trimEnd()}\n\n# Copied from the main checkout by scripts/dev-setup.mjs.\n${missing.join("\n")}\n`,
    );
    console.log(`copied ${missing.map((l) => l.split("=")[0]).join(", ")} from the main checkout`);
  }
}

// Stage 6a: an existing runner .dev.vars from before stage 6 still gets the fake provider, which
// local development and the e2e suite connect to.
const runnerVars = join(root, "apps/runner/.dev.vars");
if (
  existsSync(runnerVars) &&
  !/^INTEGRATIONS_FAKE_PROVIDER=/m.test(readFileSync(runnerVars, "utf8"))
) {
  writeFileSync(
    runnerVars,
    `${readFileSync(runnerVars, "utf8").trimEnd()}\n# Stage 6a: the fake OAuth provider (local only).\nINTEGRATIONS_FAKE_PROVIDER=true\n`,
  );
  console.log("added INTEGRATIONS_FAKE_PROVIDER to apps/runner/.dev.vars");
}

// Stage 29 (ADRs 0722, 0728): forms' spam check locally, with Cloudflare's documented test keys
// (a site key whose widget always passes and a secret that always passes; never a deployment's),
// so a visitor can send a public form in local dev and the e2e suite. Added once to each
// .dev.vars that has neither; a real key set by hand is kept.
for (const [file, name, value] of [
  [runnerVars, "TURNSTILE_SECRET_KEY", "1x0000000000000000000000000000000AA"],
  [join(root, "apps/app/.dev.vars"), "TURNSTILE_SITE_KEY", "1x00000000000000000000AA"],
]) {
  if (!existsSync(file)) continue;
  const vars = readFileSync(file, "utf8");
  if (new RegExp(`^${name}=.`, "m").test(vars)) continue;
  writeFileSync(
    file,
    `${vars.replace(new RegExp(`^${name}=$`, "m"), "").trimEnd()}\n# Local only: Cloudflare's Turnstile test key, which always passes.\n${name}=${value}\n`,
  );
  console.log(`added ${name} (Cloudflare's test key) to ${file.slice(root.length + 1)}`);
}

// The vendored gatekeeper Workers import configurator frames that are generated, not committed.
execFileSync("node", [join(root, "scripts/gatekeeper-configurator-frames.mjs")], {
  stdio: "inherit",
});

// Local dev has no Amazon Bedrock: answer the build model role ("Describe a widget") with
// the deterministic stand-in (stage 4a), in new and existing .dev.vars alike.
const appVars = join(root, "apps/app/.dev.vars");
if (existsSync(appVars) && !/^AI_FAKE_MODEL=/m.test(readFileSync(appVars, "utf8"))) {
  writeFileSync(
    appVars,
    `${readFileSync(appVars, "utf8").trimEnd()}\n\n# Local only: stand-ins for every model role and in-memory vectors (no Bedrock locally).\nAI_FAKE_MODEL=true\n`,
  );
}

// Local dev has no Cloudflare Stream: videos go to the fake Stream (stage 42, ADR 0475), in new
// and existing .dev.vars alike. Never in a deployment.
if (existsSync(appVars) && !/^STREAM_FAKE=/m.test(readFileSync(appVars, "utf8"))) {
  writeFileSync(
    appVars,
    `${readFileSync(appVars, "utf8").trimEnd()}\n\n# Local only: videos go to the fake Stream (no Cloudflare Stream locally).\nSTREAM_FAKE=true\n`,
  );
}

// Local dev asks no one for addresses: the address field's suggestions come from the fake
// provider (ADR 1690), in new and existing .dev.vars alike. Never in a deployment.
if (existsSync(appVars) && !/^ADDRESS_LOOKUP_FAKE=/m.test(readFileSync(appVars, "utf8"))) {
  writeFileSync(
    appVars,
    `${readFileSync(appVars, "utf8").trimEnd()}\n\n# Local only: address suggestions come from the fake provider (no Google key locally).\nADDRESS_LOOKUP_FAKE=true\n`,
  );
}

// Local dev is a test environment (ADR 1060): demo data loads here, with its carried clock, in
// both Workers that run a demo's calls. Never in a deployment of a real client.
for (const file of [appVars, runnerVars]) {
  if (!existsSync(file) || /^COS_TEST_ENVIRONMENT=/m.test(readFileSync(file, "utf8"))) continue;
  writeFileSync(
    file,
    `${readFileSync(file, "utf8").trimEnd()}\n\n# Local only: a test environment, where demo data may be loaded (ADR 1060).\nCOS_TEST_ENVIRONMENT=true\n`,
  );
}

// Stand-in speech for local dev and e2e, unless this checkout has a real key to try (ADR 0349).
if (
  existsSync(appVars) &&
  !/^(AI_FAKE_VOICE|AI_KEY_ASSEMBLYAI)=/m.test(readFileSync(appVars, "utf8"))
) {
  writeFileSync(
    appVars,
    `${readFileSync(appVars, "utf8").trimEnd()}\n\n# Local only: stand-in speech with no key and no network.\nAI_FAKE_VOICE=true\n`,
  );
}

// cos-runner bundles the SDK and the shipped extensions as source at build time (ADR 0025); vite
// dev loads it as an auxiliary Worker, so the bundle must exist first.
execFileSync("node", [join(root, "apps/runner/scripts/bundle.mjs")], { stdio: "inherit" });

// Local dev runs on Postgres (stage 67, apps/app/dev-database.ts): the shared container running,
// the database ready, and this checkout's own schema built from the baseline when absent
// (scripts/dev-postgres.mjs). In CI the e2e server builds its own schema, so only the database is
// made ready.
{
  const { ensureContainer, prepareDevPostgres } = await import("./dev-postgres.mjs");
  ensureContainer();
  const schema = process.env.CI ? null : devSchemaName(root, "dev");
  if (schema) {
    const url = devPostgresUrl(process.env);
    const { built } = await prepareDevPostgres({ url, schema });
    // A schema built now opens on the setup wizard (core_setup is `pending` in the baseline's
    // seeds). Local dev starts past it, as if the admin chose "Skip setup" (Settings → General
    // reopens it); COS_DEV_WIZARD=1 keeps it, to work on the wizard itself.
    if (built && process.env.COS_DEV_WIZARD !== "1") {
      const { runSql } = await import("./dev-postgres.mjs");
      await runSql({
        url,
        schema,
        sql: "UPDATE core_setup SET status = 'skipped', completed_at = now() WHERE id = 1 AND status = 'pending'",
      });
      console.log("setup wizard skipped (COS_DEV_WIZARD=1 keeps it)");
    }
  }
  console.log(`local dev on Postgres${schema ? `: schema ${schema}` : ""}`);
}

// Stage 27: something to sell locally. The box office fixture extension
// (packages/core/test/fixtures/boxoffice) is the org's own extension here, delivered the way
// `cos deploy` delivers one (ADR 0422): its files in BLOBS (the local S3) under their sha256, pinned by the
// runner's COS_ORG_EXTENSIONS. It is optional, so nothing installs it until an admin does
// (extension.install { id: "boxoffice", shipped: true }); the orders e2e spec does. A runtime
// extension cannot declare `sellable` (ADR 0435).
{
  const fixture = join(root, "packages/core/test/fixtures/boxoffice/index.ts");
  // And the Ticketing pack (stage 27), which the CRM does not list: local dev delivers it as an
  // org extension too, optional, so the ticketing e2e spec installs it the way a product that
  // lists the pack would have it. Its extension files only (not client/, blocks/ or tests).
  const ticketing = Object.fromEntries(
    ["index.ts", "tools.ts", "automations.ts", "dashboards.ts", "routine-mail.ts"].map((file) => [
      file,
      readFileSync(join(root, "packs/ticketing", file), "utf8"),
    ]),
  );
  const programs = Object.fromEntries(
    [
      "index.ts",
      "tools.ts",
      "layout.ts",
      "dashboards.ts",
      "draft.ts",
      "program-data.ts",
      "training.ts",
      "display.ts",
      "exercise-options.ts",
      "timetable.ts",
      "library.ts",
      "clients.ts",
      "client-tools.ts",
      "online.ts",
      "online-tools.ts",
      "automations.ts",
    ].map((file) => [file, readFileSync(join(root, "packs/programs", file), "utf8")]),
  );
  // And Courses (stage 42), which requires Programs, the same way, for its e2e specs.
  const courses = Object.fromEntries(
    ["index.ts", "tools.ts", "outline.ts", "automations.ts", "dashboards.ts"].map((file) => [
      file,
      readFileSync(join(root, "packs/courses", file), "utf8"),
    ]),
  );
  // And Bookings (stage 31a), which requires no other pack, the same way, for its e2e spec. Until the
  // Memberships pack is connected (step 4), local dev's Bookings also lets the e2e spec's fixture
  // holder (`bkfixture.pass`) pay; the shipped pack names only the Memberships pack's holders.
  const bookings = Object.fromEntries(
    [
      "index.ts",
      "tools.ts",
      "automations.ts",
      "dashboards.ts",
      "routine-mail.ts",
      "streams.ts",
    ].map((file) => [
      file,
      readFileSync(join(root, "packs/bookings", file), "utf8").replace(
        'paidBy: ["memberships.membership", "memberships.pass"]',
        'paidBy: ["memberships.membership", "memberships.pass", "bkfixture.pass"]',
      ),
    ]),
  );
  // And Memberships (stage 32b), which requires Bookings, the same way, for its e2e spec.
  const memberships = Object.fromEntries(
    ["index.ts", "tools.ts", "dashboards.ts"].map((file) => [
      file,
      readFileSync(join(root, "packs/memberships", file), "utf8"),
    ]),
  );
  // And Rostering (stage 45), which requires nothing, the same way, for its e2e spec.
  const rostering = Object.fromEntries(
    ["index.ts", "tools.ts", "hours.ts", "hours-tools.ts"].map((file) => [
      file,
      readFileSync(join(root, "packs/rostering", file), "utf8"),
    ]),
  );
  // And Daily checklists (ADR 0651), which requires nothing, the same way, for its e2e spec.
  const dailychecks = Object.fromEntries(
    ["index.ts", "tools.ts"].map((file) => [
      file,
      readFileSync(join(root, "packs/dailychecks", file), "utf8"),
    ]),
  );
  // And Invoicing (stage 35 step 10), which requires nothing, the same way: the invoice screens.
  const invoicing = Object.fromEntries(
    ["index.ts", "tools.ts"].map((file) => [
      file,
      readFileSync(join(root, "packs/invoicing", file), "utf8"),
    ]),
  );
  // And Signage (stage 83 step 5), which requires nothing, the same way: the screens on the wall.
  const signage = Object.fromEntries(
    ["index.ts", "tools.ts", "slide-html.ts"].map((file) => [
      file,
      readFileSync(join(root, "packs/signage", file), "utf8"),
    ]),
  );
  // And Content (stage 28), the same way, for its e2e spec.
  const content = Object.fromEntries(
    ["index.ts", "tools.ts"].map((file) => [
      file,
      readFileSync(join(root, "packs/content", file), "utf8"),
    ]),
  );
  // And Knowledge (stage 38), which requires nothing, the same way, for its e2e spec.
  const knowledge = Object.fromEntries(
    ["index.ts", "tools.ts", "automations.ts"].map((file) => [
      file,
      readFileSync(join(root, "packs/knowledge", file), "utf8"),
    ]),
  );
  // And Forms (stage 29), which requires nothing, the same way, for its e2e spec.
  const forms = Object.fromEntries(
    ["index.ts", "tools.ts", "automations.ts", "routine-mail.ts"].map((file) => [
      file,
      readFileSync(join(root, "packs/forms", file), "utf8"),
    ]),
  );
  // And Shop (stage 37), which requires nothing, the same way, for its supplier and shop e2e specs
  // (shape.ts lays out what a shop page reads, stage 84 step 1).
  const shop = Object.fromEntries(
    ["index.ts", "tools.ts", "dashboards.ts", "shape.ts"].map((file) => [
      file,
      readFileSync(join(root, "packs/shop", file), "utf8"),
    ]),
  );
  // And Feedback (stage 98), which requires nothing, the same way: review mode's comments, for
  // its e2e spec (its tools are testOnly, which a local host allows).
  const feedback = Object.fromEntries(
    ["index.ts", "tools.ts"].map((file) => [
      file,
      readFileSync(join(root, "packs/feedback", file), "utf8"),
    ]),
  );
  // And Stock (stage 105), which requires nothing, the same way, for its e2e spec.
  const stockkeeping = Object.fromEntries(
    ["index.ts", "tools.ts"].map((file) => [
      file,
      readFileSync(join(root, "packs/stockkeeping", file), "utf8"),
    ]),
  );
  // Every extension file a pack has, as the release bundles it: a file added to the pack is here
  // without naming it.
  const packSource = (id) =>
    Object.fromEntries(
      readdirSync(join(root, "packs", id))
        .filter((file) => file.endsWith(".ts") && !file.endsWith(".config.ts"))
        .map((file) => [file, readFileSync(join(root, "packs", id, file), "utf8")]),
    );
  // And Jobs (stage 39), which requires nothing, the same way, for its e2e specs (the customer's
  // approval and sign-off on the business's phone).
  const jobs = packSource("jobs");
  // And Pipelines (stage 103), the same way: a job's quote has a card there (stage 104 step 18).
  const pipelines = packSource("pipelines");
  // Two ways to have a pack locally, which do not mix (a pack and an org extension may not share
  // an id, shipped-list.ts):
  // - The default: the packs of the dev host's product (the fixture host's fixture product, stage
  //   92 Part D) install at boot, all but those local dev delivers as org extensions below (its
  //   test variant of Bookings, which the e2e specs need, and the rest of what they install), so
  //   the runner's COS_PACKS is the fixture's Deals, Leads and Lifecycle, and Bookings, Jobs,
  //   Memberships and the other packs are optional org extensions, which an admin (or an e2e
  //   spec) installs with extension.install { id, shipped: true }.
  // - Client-shaped (COS_DEV_PACKS=ticketing,content pnpm dev): the runner's COS_PACKS is that
  //   list, as `cos deploy` sets it for a product that lists those packs, so they install at boot
  //   from the release's bundle (ADR 0420, amended 2026-11-22); they are then not delivered as
  //   org extensions. Packs not listed (the fixture's too) are not installed.
  const DEV_ORG_PACKS = [
    "ticketing",
    "programs",
    "content",
    "courses",
    "bookings",
    "memberships",
    "rostering",
    "dailychecks",
    "invoicing",
    "signage",
    "forms",
    "knowledge",
    "shop",
    "jobs",
    "pipelines",
    "stockkeeping",
    "feedback",
  ];
  const { host } = await import("../hosts/active.ts");
  const { loadCatalogue } = await import("../packages/product/src/node.ts");
  const catalogue = await loadCatalogue();
  // - Product-shaped (COS_DEV_PRODUCT=gym pnpm dev): the app and the runner run that product (its
  //   COS_PRODUCT and label, apps/app/node/dev.mjs) and the runner installs its packs at boot, as a
  //   deployed client of it does. Remembered in .wrangler/cos-product, so a later plain `pnpm dev`
  //   in this checkout stays on it; COS_DEV_PRODUCT=none goes back to the fixture.
  const productFile = join(root, "apps/app/.wrangler/cos-product");
  // The e2e suite's server (COS_E2E_DEV_SERVER) and CI never take a remembered product.
  const e2e = process.env.COS_E2E_DEV_SERVER === "1" || Boolean(process.env.CI);
  const askedProduct = process.env.COS_DEV_PRODUCT?.trim();
  const devProduct =
    askedProduct === "none"
      ? ""
      : askedProduct ||
        (!e2e && existsSync(productFile) ? readFileSync(productFile, "utf8").trim() : "");
  if (devProduct && !catalogue.products[devProduct]) {
    throw new Error(
      `COS_DEV_PRODUCT=${devProduct}: no such product (${Object.keys(catalogue.products).join(", ")})`,
    );
  }
  if (!e2e) {
    mkdirSync(dirname(productFile), { recursive: true });
    writeFileSync(productFile, devProduct);
  }
  if (devProduct) console.log(`local product: ${devProduct} (COS_DEV_PRODUCT=none to leave it)`);
  const chosenPacks = (process.env.COS_DEV_PACKS ?? "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  if (!chosenPacks.length && devProduct) chosenPacks.push(...catalogue.products[devProduct].packs);
  const productPacks = catalogue.products[host.defaultProduct ?? ""]?.packs ?? host.packs;
  const devPacks = chosenPacks.length
    ? chosenPacks
    : productPacks.filter((id) => !DEV_ORG_PACKS.includes(id));
  const packsFile = join(root, "apps/app/.wrangler/cos-packs");
  mkdirSync(dirname(packsFile), { recursive: true });
  writeFileSync(packsFile, devPacks.join(","));
  console.log(
    `local runner: COS_PACKS=${devPacks.join(",")}${process.env.COS_DEV_PACKS?.trim() ? " (COS_DEV_PACKS)" : devProduct ? ` (${devProduct})` : ""}`,
  );
  const asOrgExtension = (id) => !devPacks.includes(id);
  const text = JSON.stringify({
    extensions: [
      {
        id: "boxoffice",
        version: "1.0.0",
        optional: true,
        files: { "index.ts": readFileSync(fixture, "utf8") },
      },
      { id: "ticketing", version: "0.1.0", optional: true, files: ticketing },
      // And Programs (stage 41), the same way, for its e2e specs.
      { id: "programs", version: "0.1.0", optional: true, files: programs },
      { id: "content", version: "0.2.0", optional: true, files: content },
      { id: "courses", version: "0.1.0", optional: true, files: courses },
      { id: "bookings", version: "0.1.0", optional: true, files: bookings },
      { id: "memberships", version: "0.1.0", optional: true, files: memberships },
      { id: "rostering", version: "0.1.0", optional: true, files: rostering },
      { id: "dailychecks", version: "0.1.0", optional: true, files: dailychecks },
      { id: "invoicing", version: "0.1.0", optional: true, files: invoicing },
      { id: "signage", version: "0.1.0", optional: true, files: signage },
      { id: "forms", version: "0.1.0", optional: true, files: forms },
      { id: "knowledge", version: "0.1.0", optional: true, files: knowledge },
      { id: "shop", version: "0.1.0", optional: true, files: shop },
      { id: "stockkeeping", version: "0.1.0", optional: true, files: stockkeeping },
      { id: "feedback", version: "0.1.0", optional: true, files: feedback },
      { id: "jobs", version: "0.1.0", optional: true, files: jobs },
      { id: "pipelines", version: "0.1.0", optional: true, files: pipelines },
    ].filter((extension) => asOrgExtension(extension.id)),
  });
  const hash = createHash("sha256").update(text).digest("hex");
  const blob = join(root, "apps/app/.wrangler/org-extensions.json");
  mkdirSync(dirname(blob), { recursive: true });
  writeFileSync(blob, text);
  // Into the local S3's bucket (scripts/s3.mjs), where the Node host's BLOBS is under `pnpm dev`.
  const { startLocalS3, localS3Bucket } = await import("./s3.mjs");
  await startLocalS3();
  await localS3Bucket().put(`org-extensions/${hash}.json`, text);
  // node/dev.mjs pins it on the local runner (COS_ORG_EXTENSIONS).
  writeFileSync(join(root, "apps/app/.wrangler/org-extensions.sha256"), hash);
}
