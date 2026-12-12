// The test run's database (stage 67), as packages/core/test/database.ts: the handle the code under
// test is given (the test file's own schema, which is `env.DB` in the run, postgres-env-db.ts),
// and `rawSql`, raw SQL for a test's fixtures and checks, with `?` placeholders.
export * from "@composable-os/db/testing/postgres-database";
