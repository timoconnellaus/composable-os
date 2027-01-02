// The web server of the gym's days (playwright.gym.config.ts): the host on Node as `pnpm dev` runs
// it, as the Gym product, on a schema of its own built fresh from the baseline.
import { execFileSync, spawn } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { prepareDevPostgres } from "../../../scripts/dev-postgres.mjs";
import { DEV_SCHEMA_VARIABLE, devPostgresUrl, devSchemaName } from "../dev-database.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const port = process.env.PORT ?? "5190";
const schema = devSchemaName(root, "e2e", Number(port));
const env = {
  ...process.env,
  PORT: port,
  COS_E2E_DEV_SERVER: "1",
  COS_DEV_PRODUCT: "gym",
  [DEV_SCHEMA_VARIABLE]: schema,
};

// The container, the variables and the runner's bundle, for the gym's packs; then a fresh schema.
execFileSync(process.execPath, [join(root, "scripts/dev-setup.mjs")], { env, stdio: "inherit" });
await prepareDevPostgres({ url: devPostgresUrl(process.env), schema, fresh: true });
const host = spawn(process.execPath, ["node/dev.mjs"], {
  cwd: join(root, "apps/app"),
  env,
  stdio: "inherit",
});
for (const signal of ["SIGTERM", "SIGINT"]) process.on(signal, () => host.kill(signal));
host.on("exit", (code) => process.exit(code ?? 1));
