// cos-runner's two-client suite on Postgres (stage 67 step 10): vitest.two-client.config.ts with
// `COS_TEST_DB=postgres`, a fleet on Postgres (`COS_REGISTRY = "postgres"`, HYPERDRIVE to the run's
// own database: @composable-os/db/testing/vitest `twoClientRegistry`), one file at a time, the
// files test-two-clients/postgres-list.ts names. COS_POSTGRES_FILES=<files> (or "all") tries files.
import { fileURLToPath } from "node:url";
import { postgresBase, postgresSuite } from "@composable-os/db/testing/postgres-suite";
import { list } from "./test-two-clients/postgres-list.ts";

const base = await postgresBase(() => import("./vitest.two-client.config.ts"));

export default postgresSuite(base, {
  root: fileURLToPath(new URL(".", import.meta.url)),
  list,
  twoClients: true,
});
