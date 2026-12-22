// A single-client deployment on Postgres (stage 67 step 12): its environment is the real env with
// `DB` the handle for its one schema (`COS_SCHEMA`) through HYPERDRIVE, the same object for every
// request and every entry (the app's and runner's requests, the worker's jobs and schedules, minted
// entrypoints and Durable Objects), and refused when it says Postgres and cannot be, or has another
// `DB` bound too.

import { describe, expect, it } from "vitest";
import { decideRequest, propsClientEnvironment } from "../src/client-entries.ts";
import {
  clientForRequest,
  environmentFor,
  type HostBindings,
  singleClientEnv,
} from "../src/client-environment.ts";
import { ClientObject } from "../src/client-objects.ts";
import { jobScopeOf, SINGLE_SCOPE, scopeEnvironment, servedScopes } from "../src/job-scopes.ts";
import { env } from "../testing/env.ts";

// A host's env, of which only these three are read here.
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

  it("is what every single-client entry runs with: a request, a minted entrypoint, a job, an object", async () => {
    const one = singleClientEnv(host);
    const request = await decideRequest(host, new Request("https://staff.example/"), ["staff"]);
    expect("env" in request && request.env).toBe(one);
    expect(await propsClientEnvironment(host, undefined, "callback")).toBe(one);
    // The worker's one scope (stage 68 step 8): the single schema, and no client's.
    expect(await servedScopes(host)).toEqual([{ scope: SINGLE_SCOPE, env: one }]);
    expect(await scopeEnvironment(host, SINGLE_SCOPE)).toBe(one);
    expect(await scopeEnvironment(host, "gym-a")).toBeNull();
    expect(jobScopeOf(one)).toBe(SINGLE_SCOPE);
    const ctx = { id: { name: "thread-1" } } as unknown as DurableObjectState;
    expect(new ClientObject(ctx, host).env).toBe(one);
  });

  it("takes the OAuth library's helpers, as the real env does, and never another DB", () => {
    const one = singleClientEnv(host) as unknown as Record<string, unknown>;
    const db = one.DB;
    // @cloudflare/workers-oauth-provider sets `env.OAUTH_PROVIDER` on the env it is handed.
    one.OAUTH_PROVIDER = { helpers: true };
    expect(one.OAUTH_PROVIDER).toEqual({ helpers: true });
    expect(() => {
      one.DB = {};
    }).toThrow(TypeError);
    expect(() => delete one.DB).toThrow(TypeError);
    expect(one.DB).toBe(db);
  });

  it("leaves an env that does not say Postgres unchanged", () => {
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
