// A single-client deployment on Postgres (stage 67 step 12): its environment is the real env with
// `DB` the handle for its one schema (`COS_SCHEMA`) through HYPERDRIVE, the same object for every
// request, and refused when it says Postgres and cannot be, or has a D1 `DB` bound too.
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import {
  clientForRequest,
  environmentFor,
  type HostBindings,
  singleClientEnv,
} from "../src/client-environment.ts";

// A host's env, of which only these three are read here (HostBindings names the D1 ones too).
const host = {
  HYPERDRIVE: env.HYPERDRIVE,
  COS_DATABASE: "postgres",
  COS_SCHEMA: "host",
} as unknown as HostBindings;

describe("a single client on Postgres", () => {
  it("gets DB as its schema's handle, one object per env", async () => {
    const first = await clientForRequest(host, "anything.example");
    const second = await environmentFor(host, null);
    expect(first.mode).toBe("single");
    expect(first.served && second.served && first.env === second.env).toBe(true);
    const db = (first.served ? first.env : null) as {
      DB?: { batch?: unknown; query?: unknown };
    } | null;
    expect(typeof db?.DB?.batch).toBe("function");
    expect(db?.DB?.query).toBeDefined();
  });

  it("leaves a D1 env unchanged", () => {
    const d1 = { DB: { prepare() {} } };
    expect(singleClientEnv(d1)).toBe(d1);
  });

  it("fails closed", () => {
    expect(() => singleClientEnv({ COS_DATABASE: "postgres", COS_SCHEMA: "host" })).toThrow(
      /HYPERDRIVE/,
    );
    expect(() => singleClientEnv({ ...host, COS_SCHEMA: undefined })).toThrow(/COS_SCHEMA/);
    expect(() => singleClientEnv({ ...host, DB: {} })).toThrow(/one database/);
    expect(() => singleClientEnv({ ...host, COS_DATABASE: "d1" })).toThrow(/COS_DATABASE/);
  });
});
