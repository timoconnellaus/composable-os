# @composable-os/config

Shared tooling presets for every workspace package:

- `tsconfig.base.json`: strict TypeScript for Workers and libraries.
- `tsconfig.react.json`: the same, plus DOM libs and JSX for React code.
- `biome-preset.json`: lint and format rules. The root `biome.json` extends it.
- `extension-test.ts`: `defineExtensionTestConfig()`, the config every extension's tests run under
  (each pack, the SDK, `cos ext test` and the builder's checks function): plain Node vitest, in UTC,
  with `fetch` refused at once (`extension-test-setup.ts`). No workerd (stage 69 step 8).
- `vitest.ts`: `defineNodeTestConfig()` for the suites on Node against a real Postgres, and
  `defineWorkersTestConfig()`, which runs tests in workerd through
  `@cloudflare/vitest-plugin` so Durable Objects, Workflows and the Hyperdrive binding (to a local
  Postgres) are real.
