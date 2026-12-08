// Before a Postgres suite (in Node): checks the server answers, makes the database ready for the
// handle once (the extensions schema, the empty default path), and starts a slow proxy in front of
// it, through which test-postgres/round-trips.test.ts counts a unit's round trips by the clock.
import { connect as connectTcp, createServer, type Socket } from "node:net";
import type { TestProject } from "vitest/node";
import { createPostgresPool, prepareDatabase } from "../src/postgres.ts";
import { postgresUrl } from "./postgres-url.ts";

/** What the slow proxy adds to every message from the client to the server, in ms. */
export const PROXY_DELAY_MS = 150;

export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  const url = postgresUrl();
  const pool = createPostgresPool(url, { max: 1 });
  try {
    await prepareDatabase(pool);
  } catch (error) {
    throw new Error(
      `No Postgres at ${url.replace(/:[^:@/]*@/, ":***@")}: start one with \`node scripts/postgres.mjs\`, or set COS_POSTGRES_URL (${(error as Error).message})`,
    );
  } finally {
    await pool.end();
  }

  const target = new URL(url);
  const sockets = new Set<Socket>();
  const proxy = createServer((client) => {
    const server = connectTcp(Number(target.port || 5432), target.hostname);
    sockets.add(client).add(server);
    // Each chunk to the server waits the same time, so order is kept and every round trip the
    // client waits for costs at least the delay.
    client.on("data", (chunk) => setTimeout(() => server.write(chunk), PROXY_DELAY_MS));
    server.on("data", (chunk) => client.write(chunk));
    const close = () => {
      client.destroy();
      server.destroy();
    };
    client.on("close", close).on("error", close);
    server.on("close", close).on("error", close);
  });
  await new Promise<void>((resolve) => proxy.listen(0, "127.0.0.1", resolve));
  const address = proxy.address();
  if (!address || typeof address === "string") throw new Error("the proxy has no port");
  const slow = new URL(url);
  slow.hostname = "127.0.0.1";
  slow.port = String(address.port);
  project.provide("slowPostgresUrl", slow.toString());

  return async () => {
    for (const socket of sockets) socket.destroy();
    await new Promise<void>((resolve) => proxy.close(() => resolve()));
  };
}
