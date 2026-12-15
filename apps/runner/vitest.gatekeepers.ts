// The runner's Workers suite's gatekeepers (vitest.config.ts): the fakes still Workers, bundled to
// run beside the runner as auxiliary Workers. SES's stand-in is test/fake-ses.ts on Node.
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

/**
 * The fake gatekeepers still Workers (until stage 73 step 9), bundled to run next to the runner as
 * auxiliary Workers, so tests drive them through the integration host. `accounting-fake` is the fake accounting system's gatekeeper (stage 61,
 * packages/gatekeeper-accounting/src/fake-worker.ts) and `booking-system-fake` the fake booking
 * system's (stage 65, packages/gatekeeper-booking-system/src/fake-worker.ts), bound only here and
 * in local development.
 */
export type GatekeeperName = "accounting-fake" | "booking-system-fake";

const FAKE_ENTRIES: Record<GatekeeperName, string> = {
  "accounting-fake": "../../packages/gatekeeper-accounting/src/fake-worker.ts",
  "booking-system-fake": "../../packages/gatekeeper-booking-system/src/fake-worker.ts",
};
export function bundleGatekeeper(name: GatekeeperName): Promise<string> {
  // Once per run. `workers` below is called again for each test file, and rebuilding in place
  // lets a pool that is starting read a half-written bundle (it then has no GatekeeperVendor).
  let bundle = gatekeeperBundles.get(name);
  if (!bundle) {
    bundle = buildGatekeeper(name);
    gatekeeperBundles.set(name, bundle);
  }
  return bundle;
}

const gatekeeperBundles = new Map<string, Promise<string>>();

async function buildGatekeeper(name: GatekeeperName): Promise<string> {
  const outfile = fileURLToPath(
    new URL(`./.wrangler/test-gatekeepers/${name}.js`, import.meta.url),
  );
  const entry = FAKE_ENTRIES[name];
  await build({
    entryPoints: [fileURLToPath(new URL(entry, import.meta.url))],
    outfile,
    bundle: true,
    format: "esm",
    platform: "neutral",
    target: "es2022",
    conditions: ["workerd", "worker", "browser"],
    external: ["cloudflare:*", "node:*"],
    loader: { ".txt": "text" },
    // types.txt is a symlink to types.d.ts: load it as text, not as the .d.ts it points to.
    preserveSymlinks: true,
    logLevel: "error",
  });
  return outfile;
}
