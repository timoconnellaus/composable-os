// The web server of the gym's days (playwright.gym.config.ts): the host on Node as `pnpm dev` runs
// it, as the Gym product, on a schema of its own built fresh from the baseline.
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { prepareDevPostgres } from "../../../scripts/dev-postgres.mjs";
import { DEV_SCHEMA_VARIABLE, devPostgresUrl, devSchemaName } from "../dev-database.ts";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../../..");
const port = process.env.PORT ?? "5190";
const mail = join(here, ".auth/mail.jsonl");
const schema = devSchemaName(root, "e2e", Number(port));
const env = {
  ...process.env,
  PORT: port,
  COS_E2E_DEV_SERVER: "1",
  COS_DEV_PRODUCT: "gym",
  [DEV_SCHEMA_VARIABLE]: schema,
  // The email the gym sends is kept here by the stand-in for the mail service, which checks no key.
  COS_GYM_MAIL: mail,
  ALLOWED_SENDER_DOMAINS: "example.com",
  AWS_ACCESS_KEY_ID: "the-days",
  AWS_SECRET_ACCESS_KEY: "the-days",
};
mkdirSync(dirname(mail), { recursive: true });
rmSync(mail, { force: true });

// The container, the variables and the runner's bundle, for the gym's packs; then a fresh schema.
execFileSync(process.execPath, [join(root, "scripts/dev-setup.mjs")], { env, stdio: "inherit" });
await prepareDevPostgres({ url: devPostgresUrl(process.env), schema, fresh: true });
const host = spawn(process.execPath, ["--import", join(here, "stand-ins.mjs"), "node/dev.mjs"], {
  cwd: join(root, "apps/app"),
  env,
  stdio: "inherit",
});
for (const signal of ["SIGTERM", "SIGINT"]) process.on(signal, () => host.kill(signal));
host.on("exit", (code) => process.exit(code ?? 1));
