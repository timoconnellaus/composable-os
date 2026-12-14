// Code Mode's lease as a row in the client's schema (stage 68 step 4, ADR 1310 decision 20): one
// script per user at a time, in place of the CodeModeGate Durable Object. In Node, on Postgres.
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { acquireCodeModeLease, releaseCodeModeLease } from "../src/code-mode-lease.ts";
import { db, rawSql, secondDatabase } from "./database.ts";

const T0 = Date.parse("2026-12-14T00:00:00.000Z");
const TTL = 35_000;

beforeEach(async () => {
  await rawSql.run("DELETE FROM core_code_mode_lease");
});

describe("the Code Mode lease", () => {
  it("gives a user a lease, and refuses a second while the first is held", async () => {
    const first = await acquireCodeModeLease(db, "u1", TTL, T0);
    expect(first).toEqual(expect.any(String));
    expect(await acquireCodeModeLease(db, "u1", TTL, T0 + 1_000)).toBeNull();
    // Another user is not held up.
    expect(await acquireCodeModeLease(db, "u2", TTL, T0 + 1_000)).toEqual(expect.any(String));
  });

  it("is free again once released", async () => {
    const first = await acquireCodeModeLease(db, "u1", TTL, T0);
    await releaseCodeModeLease(db, "u1", first as string);
    const second = await acquireCodeModeLease(db, "u1", TTL, T0 + 1_000);
    expect(second).toEqual(expect.any(String));
    expect(second).not.toBe(first);
  });

  it("ends on its own at its expiry, so a crashed run locks nobody out", async () => {
    await acquireCodeModeLease(db, "u1", TTL, T0);
    expect(await acquireCodeModeLease(db, "u1", TTL, T0 + TTL - 1)).toBeNull();
    expect(await acquireCodeModeLease(db, "u1", TTL, T0 + TTL)).toEqual(expect.any(String));
  });

  it("a late release of an expired lease leaves the run that replaced it alone", async () => {
    const stale = (await acquireCodeModeLease(db, "u1", TTL, T0)) as string;
    const fresh = (await acquireCodeModeLease(db, "u1", TTL, T0 + TTL + 1)) as string;
    await releaseCodeModeLease(db, "u1", stale);
    expect(await acquireCodeModeLease(db, "u1", TTL, T0 + TTL + 2)).toBeNull();
    await releaseCodeModeLease(db, "u1", fresh);
    expect(await acquireCodeModeLease(db, "u1", TTL, T0 + TTL + 3)).toEqual(expect.any(String));
  });

  it("of many acquiring at once, exactly one gets it", async () => {
    const tokens = await Promise.all(
      Array.from({ length: 8 }, () => acquireCodeModeLease(db, "u1", TTL, T0)),
    );
    expect(tokens.filter((t) => t !== null)).toHaveLength(1);
  });

  describe("in the client's schema", () => {
    const other = secondDatabase("other-client");
    beforeAll(async () => {
      await other.ready();
    });

    it("one client's lease does not hold up another client's user of the same id", async () => {
      expect(await acquireCodeModeLease(db, "u1", TTL, T0)).toEqual(expect.any(String));
      expect(await acquireCodeModeLease(other.db, "u1", TTL, T0)).toEqual(expect.any(String));
    });
  });
});
