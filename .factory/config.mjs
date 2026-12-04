// Composable OS's factory: what the engine (the factory/ folder of Keep it moving,
// github.com/timoconnellaus/keep-it-moving) needs to know about this repository. The engine's
// README says what each setting does; docs/factory/README.md has this project's own rules.

import { readSpecs, summarise } from "../scripts/stage-status.mjs";

export default {
  name: "composable-os",
  repo: "timoconnellaus/composable-os",

  // Where the state and the hidden home were before the engine served several projects.
  paths: { state: "~/.local/share/composable-os-factory", home: "~/.composable-os-factory" },
  launchd: {
    label: "dev.composableos.factory",
    log: "~/Library/Logs/composable-os-factory/watch.log",
  },
  kim: { factory: "34aa541c-7dfc-4830-ac85-e79cfe0f9aab" },

  docs: { readme: "docs/factory/README.md", roles: "docs/factory/roles" },
  models: {
    roles: {
      contract: "opus",
      designer: "fable",
      builder: "opus",
      design: "fable",
      "ci-fixer": "sonnet",
      // The retro classifies from a record and its transcripts: Sonnet is enough (cost, 2026-12-04).
      retro: "sonnet",
      // The verifier runs on Opus too, for cost (owner, 2026-12-04), rather than the other model.
      verifier: "opus",
    },
    // Model by the work (owner, 2026-12-04; the engine's README, "Models"): the contract tags each
    // item at contract-ok. Routine work builds on Sonnet with Opus advice; large work on Opus.
    byWork: {
      screens: { designer: "fable", design: "fable", builder: "opus" },
      risky: { builder: "opus" },
      // Opus again (owner, 2026-12-04); small routine work goes to Sonnet with Opus advice once
      // the engine takes a row per size (kim #118).
      routine: { builder: "opus" },
      docs: { builder: "sonnet" },
    },
    bySize: { large: { builder: "opus" } },
  },
  // What one item's sessions may cost, in list dollars, before it is held (owner, 2026-12-04).
  budget: { item: 40 },
  // Claude Code's code mode in every factory session (owner, 2026-12-04).
  sessions: { codeMode: true },

  commands: {
    install: "pnpm install",
    test: "pnpm test",
    lint: "pnpm lint",
    typecheck: "pnpm typecheck",
    e2e: "factory browser e2e <spec> --project=desktop --project=phone",
    shoot: "factory browser shoot",
    docs: "factory browser docs",
    // What the engine runs on the adopted scenario files: `biome check --write`, as `pnpm lint`
    // checks (`biome check .`), so it also sorts imports; `biome format` doesn't (#763).
    format: "pnpm exec biome check --write",
  },

  scenarios: {
    // A clean checkout has no .dev.vars and no local D1: set it up the way a contributor would.
    setup: "pnpm install --frozen-lockfile --prefer-offline && node scripts/dev-setup.mjs",
    // A script test (node --test) runs in CI only if `pnpm lint` names it.
    listTests: { script: "lint", pattern: /(^|\/)scripts\/.*\.test\.(mjs|ts)$/ },
  },

  // What `factory browser` runs for a session, under the factory's sandbox.
  browser: {
    e2e: { run: ["pnpm", "--filter", "@composable-os/app", "exec", "playwright", "test"] },
    shoot: { run: ["pnpm", "--filter", "@composable-os/screens", "shoot"] },
    docs: { run: ["pnpm", "--filter", "@composable-os/docs", "generate"], chromium: false },
  },
  // apps/app/playwright.config.ts reads E2E_PORT.
  ports: { env: "E2E_PORT", browser: 5200, scenarios: 5300 },

  stages: {
    read: (root) => summarise(readSpecs(root)).stages,
    where: "docs/stages/, its Status section",
    next: "pnpm stage:status --next",
  },

  screens: {
    // apps/app/playwright.config.ts: its desktop and phone projects.
    widths: { desktop: 1280, phone: 390 },
    checks: {
      files:
        /apps\/app\/e2e\/(factory-checks\.ts|factory-scene\.ts|factory-known\.json|machinery-text\.ts)/,
      note: "apps/app/e2e/factory-*.ts, machinery-text.ts, factory-known.json",
    },
  },

  // Two CI fix rounds without CI passing, then the coordinator looks (owner, 2026-12-04).
  ci: { workflow: "ci.yml", fixRounds: 2 },
};
