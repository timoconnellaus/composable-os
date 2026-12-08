#!/usr/bin/env node
// Deploys, or deletes, the proof Worker of stage 67 step 1 (docs/research/postgres-through-hyperdrive.md).
// By hand only. Needs CLOUDFLARE_ACCOUNT_ID in the environment (wrangler signed in, or
// CLOUDFLARE_API_TOKEN) and, to deploy, PROOF_KEY and PROOF_HYPERDRIVE_ID. Nothing is printed of
// the key, the account or the workers.dev address.
//
//   node scripts/deploy.mjs            deploy cos-pg-proof (PROOF_PLACEMENT: default | smart | a
//                                      region such as aws:ap-southeast-2)
//   node scripts/deploy.mjs --remove   delete the Worker cos-pg-proof (the Hyperdrive config stays)
//
// The address is written to PROOF_URL_FILE for scripts/run.mjs.
import { spawnSync } from "node:child_process";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL("..", import.meta.url));
const NAME = "cos-pg-proof";
const remove = process.argv.includes("--remove");
for (const name of [
  "CLOUDFLARE_ACCOUNT_ID",
  ...(remove ? [] : ["PROOF_KEY", "PROOF_HYPERDRIVE_ID"]),
]) {
  if (!process.env[name]) {
    console.error(`${name} must be set`);
    process.exit(2);
  }
}

const hide = (text) => text.replace(/[a-z0-9.-]+\.workers\.dev/g, "<workers.dev address>");

function wrangler(args, input) {
  const result = spawnSync("pnpm", ["exec", "wrangler", ...args], {
    cwd: here,
    encoding: "utf8",
    input,
  });
  const said = `${result.stdout ?? ""}\n${result.stderr ?? ""}`;
  return { status: result.status, said };
}

if (remove) {
  const { status, said } = wrangler(["delete", NAME, "--force"], "y\n");
  process.stdout.write(hide(said));
  process.exit(status ?? 1);
}

if (!/^[0-9a-f]{32}$/.test(process.env.PROOF_HYPERDRIVE_ID ?? "")) {
  console.error("PROOF_HYPERDRIVE_ID must be a Hyperdrive configuration's id");
  process.exit(2);
}
const config = JSON.parse(
  readFileSync(`${here}/wrangler.jsonc`, "utf8")
    .split("\n")
    .filter((line) => !line.trim().startsWith("//"))
    .join("\n"),
);
delete config.$schema;
config.hyperdrive = config.hyperdrive.map((h) => ({
  binding: h.binding,
  id: process.env.PROOF_HYPERDRIVE_ID,
}));
const placement = process.env.PROOF_PLACEMENT || "default";
if (placement === "smart") config.placement = { mode: "smart" };
else if (placement !== "default") config.placement = { region: placement };
writeFileSync(`${here}/wrangler.deploy.jsonc`, `${JSON.stringify(config, null, 2)}\n`);
try {
  const deployed = wrangler(["deploy", "-c", "wrangler.deploy.jsonc"]);
  process.stdout.write(hide(deployed.said));
  if (deployed.status !== 0) process.exit(deployed.status ?? 1);
  const url = new RegExp(`https://${NAME}\\.[a-z0-9.-]+\\.workers\\.dev`).exec(deployed.said)?.[0];
  if (!url) throw new Error("deployed, but wrangler printed no workers.dev address");
  const secret = wrangler(
    ["secret", "put", "PROOF_KEY", "-c", "wrangler.deploy.jsonc"],
    process.env.PROOF_KEY,
  );
  if (secret.status !== 0) {
    process.stderr.write(hide(secret.said));
    process.exit(secret.status ?? 1);
  }
  if (process.env.PROOF_URL_FILE) writeFileSync(process.env.PROOF_URL_FILE, url);
  console.log(`Deployed ${NAME} (placement: ${placement}); the key is set.`);
} finally {
  rmSync(`${here}/wrangler.deploy.jsonc`, { force: true });
}
