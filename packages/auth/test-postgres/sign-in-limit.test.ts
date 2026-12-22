// Better Auth's own limiter on the staff sign-in routes (three tries in ten seconds on
// `/sign-in/*`) counts per caller by the address the host's entry stamped (`callerAddress`),
// never by a header the caller sends. It is on in production only, so the test turns it on.
import { env } from "cloudflare:workers";
import { CORE_SCHEMA_VERSION } from "@composable-os/db";
import { createPostgresCrmDb, createPostgresPool } from "@composable-os/db/postgres";
import { buildSchema, dropBuiltSchema } from "@composable-os/db/testing/postgres-baseline";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createBetterAuth } from "../src/better-auth.ts";

const ORIGIN = "http://localhost:5173";
const schema = `t_${crypto.getRandomValues(new Uint32Array(2)).join("")}`;
const pool = createPostgresPool(env.HYPERDRIVE.connectionString, { max: 4 });
const db = createPostgresCrmDb({ connection: pool, schema });

beforeAll(async () => {
  await buildSchema(env.HYPERDRIVE.connectionString, schema, {
    schemaVersion: CORE_SCHEMA_VERSION,
  });
});

afterAll(async () => {
  await dropBuiltSchema(env.HYPERDRIVE.connectionString, schema);
  await pool.end();
});

describe("the staff sign-in limiter", () => {
  it("counts by the stamped address, whatever x-forwarded-for says", async () => {
    const auth = createBetterAuth({
      db,
      secret: "test-secret-test-secret-test-secret-123",
      baseURL: ORIGIN,
    });
    (await auth.$context).rateLimit.enabled = true;
    const attempt = async (stamped: string, forwarded: string) => {
      const response = await auth.handler(
        new Request(`${ORIGIN}/api/auth/sign-in/email`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: ORIGIN,
            "cf-connecting-ip": stamped,
            "x-forwarded-for": forwarded,
          },
          body: JSON.stringify({ email: "nobody@example.com", password: "wrong-horse-battery" }),
        }),
      );
      return response.status;
    };

    // One caller, a new x-forwarded-for each time: still one caller.
    const one: number[] = [];
    for (let i = 0; i < 6; i++) one.push(await attempt("203.0.113.9", `198.51.100.${i + 1}`));
    expect(one).toEqual([401, 401, 401, 429, 429, 429]);

    // Another caller is not held by the first one's tries, whatever it forwards.
    expect(await attempt("203.0.113.10", "198.51.100.1")).toBe(401);
  });
});
