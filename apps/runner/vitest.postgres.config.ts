// cos-runner's suite on Postgres (stage 67 step 10): the D1 config's Workers and bindings with
// `COS_TEST_DB=postgres` (env.DB is the handle for a schema of each test file's own, built from the
// baseline), running the files test/postgres/list.ts names (@composable-os/db/testing/postgres-suite
// says how the list is kept). COS_POSTGRES_FILES=<files> (or "all") tries files instead.
import { fileURLToPath } from "node:url";
import { postgresBase, postgresSuite } from "@composable-os/db/testing/postgres-suite";
import { list } from "./test/postgres/list.ts";

const base = await postgresBase(() => import("./vitest.config.ts"));

export default postgresSuite(base, { root: fileURLToPath(new URL(".", import.meta.url)), list });
