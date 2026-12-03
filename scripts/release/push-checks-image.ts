// Pushes the checks image of a release (stage 87 step 4, ADR 1092) to the Cloudflare account's
// own container registry, where a fleet's container application pulls it
// (`registry.cloudflare.com/<account>/<name>:<version>`, packages/release `containerImage`). Run
// by release.yml for each release, and by the fleet staging check for its throwaway product.
//
//   CLOUDFLARE_API_TOKEN=… CLOUDFLARE_ACCOUNT_ID=… \
//     node scripts/release/push-checks-image.ts --version 1.2.3 [--version …] [--host composable | --name <image>]
//
// The image is built from the tracked files (apps/checks/scripts/build-image.mjs) for linux/amd64,
// the platform Containers runs, and named as the release names cos-checks for the host
// (`checksImageName`, the same name manifest-lib writes into the manifest): `--host` (the fleet's
// host, FLEET_HOST, by default), or `--name` for a product with no host file (the staging check's
// `cosstg-<run id>-checks`). `wrangler containers push` logs in to the registry with the token and
// pushes it. The account id is read from the environment, never written down.
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { FLEET_HOST, hosts } from "@composable-os/hosts";
import { deployedName } from "@composable-os/product";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

/** The checks image's name for a host: what its release names cos-checks (`composable-checks`). */
export function checksImageName(hostId: string): string {
  const host = hosts[hostId];
  if (!host) throw new Error(`no host ${hostId} (hosts/index.ts)`);
  return deployedName(host, "cos-checks");
}

async function main(): Promise<number> {
  const { values } = parseArgs({
    options: {
      // More than one: the image is built once and pushed under each (the staging check's two).
      version: { type: "string", multiple: true },
      host: { type: "string" },
      name: { type: "string" },
    },
  });
  const versions = values.version ?? [];
  if (!versions.length) throw new Error("--version is required");
  for (const key of ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"]) {
    if (!process.env[key]) throw new Error(`${key} is not set`);
  }
  const name = values.name ?? checksImageName(values.host ?? FLEET_HOST);
  const tags = versions.map((v) => `${name}:${v}`);
  const [first, ...more] = tags as [string, ...string[]];
  const { buildImage } = (await import(join(ROOT, "apps/checks/scripts/build-image.mjs"))) as {
    buildImage: (tag: string, options: { platform?: string }) => Promise<number>;
  };
  const built = await buildImage(first, { platform: "linux/amd64" });
  if (built !== 0) return built;
  for (const tag of more) {
    const tagged = spawnSync("docker", ["tag", first, tag], { stdio: "inherit" });
    if (tagged.status !== 0) return tagged.status ?? 1;
  }
  for (const tag of tags) {
    const pushed = spawnSync(
      "pnpm",
      ["--filter", "@composable-os/checks", "exec", "wrangler", "containers", "push", tag],
      { cwd: ROOT, stdio: "inherit" },
    );
    if (pushed.status !== 0) return pushed.status ?? 1;
    console.log(`checks image: pushed ${tag} to the account's registry`);
  }
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exit(await main());
