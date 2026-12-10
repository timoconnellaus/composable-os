#!/usr/bin/env node
// Empties the install test's own Postgres database (.github/workflows/install-test.yml): every
// schema but Postgres's own, and every query reader role. `cos uninstall` leaves the database as
// it is (a person's records are theirs), so a run after an earlier one met its admin already
// signed up (release run 48478664523: "User already exists"). Only ever for that database: it
// reads COS_DATABASE_URL, and refuses to run without INSTALL_TEST_DATABASE=yes.
import pg from "pg";

if (process.env.INSTALL_TEST_DATABASE !== "yes") {
  console.error("Refused: set INSTALL_TEST_DATABASE=yes; this empties the whole database.");
  process.exit(1);
}
const url = process.env.COS_DATABASE_URL;
if (!url) {
  console.error("COS_DATABASE_URL is not set");
  process.exit(1);
}
const ident = (name) => `"${name.replaceAll('"', '""')}"`;
const client = new pg.Client({ connectionString: url });
client.on("error", () => {});
await client.connect();
try {
  const schemas = (
    await client.query(
      "SELECT nspname FROM pg_namespace WHERE nspname NOT IN ('public', 'information_schema') AND nspname NOT LIKE 'pg\\_%' ORDER BY 1",
    )
  ).rows.map((r) => r.nspname);
  for (const schema of schemas) await client.query(`DROP SCHEMA ${ident(schema)} CASCADE`);
  const roles = (
    await client.query("SELECT rolname FROM pg_roles WHERE rolname LIKE 'cos\\_q\\_%' ORDER BY 1")
  ).rows.map((r) => r.rolname);
  let kept = 0;
  for (const role of roles) {
    // On Neon the owner holds a reader with ADMIN only and does not inherit (#864).
    await client.query(`GRANT ${ident(role)} TO CURRENT_USER WITH INHERIT TRUE`);
    await client.query(`DROP OWNED BY ${ident(role)}`);
    try {
      await client.query(`DROP ROLE ${ident(role)}`);
    } catch (error) {
      // A role is the server's, not the database's: one still used by another database stays.
      if (error.code !== "2BP01") throw error;
      kept++;
    }
  }
  console.log(
    `The install test's database is empty: ${schemas.length} schemas and ${roles.length - kept} reader roles dropped (${kept} kept: another database uses them).`,
  );
} finally {
  await client.end();
}
