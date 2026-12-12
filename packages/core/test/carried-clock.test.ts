// ADR 1060: a carried clock. A call may run at a past instant only on a host known not to be
// live, only in the past, only when the demo job set it (and every call under it keeps it), and
// every audit row written under it keeps the real time beside it. A request cannot smuggle a
// carried mark in.

import { jsonColumn } from "@composable-os/db";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import {
  type ActingUser,
  type AnyOperation,
  checkCarriedClock,
  defineOperation,
  invokeOperation,
  setDeployedTestEnvironment,
} from "../src/index.ts";
import { rawSql } from "./database.ts";
import { context, createUser } from "./helpers.ts";

const PAST = "2026-01-05T09:00:00.000Z";

/** Answers the time the call ran at. */
const now = defineOperation({
  name: "testclock.now",
  description: "Test fixture: answers the time the call ran at, and whether it was carried.",
  input: z.object({}),
  output: z.object({ now: z.string(), carriedAt: z.string().nullable() }),
  permission: "records:read",
  risk: "write",
  async handler(_input, ctx) {
    return { now: ctx.now, carriedAt: ctx.carriedAt ?? null };
  },
});

/** Not the demo job: tries to carry a clock into a call it makes. */
const smuggler = defineOperation({
  name: "testclock.smuggle",
  description: "Test fixture: an operation that is not the demo job trying to carry a clock.",
  input: z.object({}),
  output: z.object({ now: z.string() }),
  permission: "records:read",
  risk: "write",
  async handler(_input, ctx) {
    return (await ctx.pipeline.invoke(
      "testclock.now",
      {},
      { actor: ctx.actor, user: ctx.user, origin: ctx.origin, carriedAt: PAST },
    )) as { now: string };
  },
});

/** Under a carried clock already: a call it makes keeps it. */
const keeper = defineOperation({
  name: "testclock.keep",
  description: "Test fixture: makes a nested call under the clock it was given.",
  input: z.object({}),
  output: z.object({ now: z.string(), carriedAt: z.string().nullable() }),
  permission: "records:read",
  risk: "write",
  async handler(_input, ctx) {
    return (await ctx.pipeline.invoke(
      "testclock.now",
      {},
      { actor: ctx.actor, user: ctx.user, origin: ctx.origin },
    )) as { now: string; carriedAt: string | null };
  },
});

const ops = new Map<string, AnyOperation>(
  [now, smuggler, keeper].map((op) => [op.name, op as AnyOperation]),
);
let admin: ActingUser;
const ctx = (extra: Record<string, unknown> = {}) => ({
  ...context(admin),
  resolveOperation: (name: string) => ops.get(name),
  ...extra,
});

beforeAll(async () => {
  admin = await createUser("admin");
});

afterEach(() => setDeployedTestEnvironment(null));

describe("a carried clock (ADR 1060)", () => {
  it("runs a call at the past instant on a test environment, and its nested calls keep it", async () => {
    setDeployedTestEnvironment({ COS_TEST_ENVIRONMENT: "true" });
    const out = await invokeOperation(keeper, {}, ctx({ carriedAt: PAST }));
    expect(out).toEqual({ now: PAST, carriedAt: PAST });
  });

  it("is refused on a live environment, not ignored", async () => {
    // No test environment: a single-client deployment is live unless it says otherwise.
    await expect(invokeOperation(now, {}, ctx({ carriedAt: PAST }))).rejects.toMatchObject({
      code: "forbidden",
      details: { rule: "carried_clock_live" },
    });
    expect(() => checkCarriedClock(PAST)).toThrow(/live/);
  });

  it("is only ever in the past", async () => {
    setDeployedTestEnvironment({ COS_TEST_ENVIRONMENT: "true" });
    const future = new Date(Date.now() + 86_400_000).toISOString();
    await expect(invokeOperation(now, {}, ctx({ carriedAt: future }))).rejects.toMatchObject({
      details: { rule: "carried_clock_future" },
    });
  });

  it("is set by the demo job only: any other operation carrying one is refused", async () => {
    setDeployedTestEnvironment({ COS_TEST_ENVIRONMENT: "true" });
    await expect(invokeOperation(smuggler, {}, ctx())).rejects.toMatchObject({
      code: "forbidden",
      details: { rule: "carried_clock_setter" },
    });
  });

  it("keeps the real time beside the carried one on every audit row", async () => {
    setDeployedTestEnvironment({ COS_TEST_ENVIRONMENT: "true" });
    await invokeOperation(now, {}, ctx({ carriedAt: PAST }));
    const row = await rawSql.first<{ at: string; origin: string }>(
      // Its carried row, the latest by id (both databases; Postgres has no rowid).
      "SELECT at, origin FROM core_audit WHERE operation = 'testclock.now' AND user_id = ? AND origin -> 'carried' IS NOT NULL ORDER BY id DESC LIMIT 1",
      admin.id,
    );
    expect(row?.at).toBe(PAST);
    const origin = jsonColumn(row?.origin ?? "{}") as { carried?: { at: string; realAt: string } };
    expect(origin.carried?.at).toBe(PAST);
    expect(Date.now() - Date.parse(origin.carried?.realAt ?? "")).toBeLessThan(60_000);
  });

  it("cannot be claimed by a caller: a carried mark with no carried clock is dropped", async () => {
    // As if a request had put the mark in its origin: the call runs now, and its row says so.
    const out = await invokeOperation(
      now,
      {},
      ctx({
        origin: { surface: "ui", carried: { at: PAST, realAt: new Date().toISOString() } },
      }),
    );
    expect(out.carriedAt).toBeNull();
    expect(Date.now() - Date.parse(out.now)).toBeLessThan(60_000);
    const row = await rawSql.first<{ origin: string }>(
      "SELECT origin FROM core_audit WHERE operation = 'testclock.now' AND user_id = ? ORDER BY id DESC LIMIT 1",
      admin.id,
    );
    expect(JSON.stringify(jsonColumn(row?.origin ?? "{}"))).not.toContain("carried");
  });
});
