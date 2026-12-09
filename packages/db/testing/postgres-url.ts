// Where the tests find Postgres: COS_POSTGRES_URL, or the local container's
// (scripts/postgres.mjs). Read in Node by the vitest configs and their global setup.
export const LOCAL_POSTGRES_URL = "postgres://postgres:postgres@127.0.0.1:54329/cos";

export function postgresUrl(): string {
  return process.env.COS_POSTGRES_URL || LOCAL_POSTGRES_URL;
}
