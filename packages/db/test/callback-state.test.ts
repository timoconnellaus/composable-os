// ADR 1600 (issue #924): the state of a provider's callback names its client, MACed under that
// client's own secret. The name is read without trust, and counts only when the MAC is the named
// client's, for this vendor and this inner state.
import { describe, expect, it } from "vitest";
import { callbackStateIsFrom, nameCallbackState, readCallbackState } from "../src/callbacks.ts";
import { DERIVED_SECRETS } from "../src/registry-sealing.ts";

const A = { CALLBACK_STATE_SECRET: "a1".repeat(32) };
const B = { CALLBACK_STATE_SECRET: "b2".repeat(32) };
const INNER = "con_01HZX3.Zm9vYmFyYmF6cXV4MDEyMzQ1Njc4OWFi";

const named = (state: string) => {
  const read = readCallbackState(state);
  if (!read) throw new Error(`Not a named state: ${state}`);
  return read;
};

describe("a callback's state that names its client", () => {
  it("has its own derived secret, of its own purpose", () => {
    expect(DERIVED_SECRETS.CALLBACK_STATE_SECRET).toEqual({
      purpose: "callback-state",
      version: 1,
    });
  });

  it("carries the client and the gatekeeper's own state, and checks under the client's secret", async () => {
    const state = await nameCallbackState(A, { vendor: "google", client: "gym-a", inner: INNER });
    expect(state).toMatch(/^c1\.gym-a\.[A-Za-z0-9_-]{43}\.con_01HZX3\./);
    // Safe in a URL as it is.
    expect(encodeURIComponent(state)).toBe(state);
    const read = named(state);
    expect(read).toMatchObject({ client: "gym-a", inner: INNER });
    expect(await callbackStateIsFrom(A, "google", read)).toBe(true);
  });

  it("is not another client's, another vendor's or another state's", async () => {
    const state = await nameCallbackState(A, { vendor: "google", client: "gym-a", inner: INNER });
    const read = named(state);
    // Another client's secret, whatever name the state carries.
    expect(await callbackStateIsFrom(B, "google", read)).toBe(false);
    expect(await callbackStateIsFrom(B, "google", { ...read, client: "gym-b" })).toBe(false);
    // The same client's MAC moved to another name, vendor or inner state.
    expect(await callbackStateIsFrom(A, "google", { ...read, client: "gym-b" })).toBe(false);
    expect(await callbackStateIsFrom(A, "microsoft", read)).toBe(false);
    expect(await callbackStateIsFrom(A, "google", { ...read, inner: `${INNER}x` })).toBe(false);
    // One changed character of the MAC.
    const flipped = read.mac.startsWith("A") ? `B${read.mac.slice(1)}` : `A${read.mac.slice(1)}`;
    expect(await callbackStateIsFrom(A, "google", { ...read, mac: flipped })).toBe(false);
    // A client with no secret checks nothing, and does not throw.
    expect(await callbackStateIsFrom({}, "google", read)).toBe(false);
    expect(await callbackStateIsFrom({ CALLBACK_STATE_SECRET: "" }, "google", read)).toBe(false);
  });

  it("differs by client, vendor and secret for one inner state", async () => {
    const states = await Promise.all([
      nameCallbackState(A, { vendor: "google", client: "gym-a", inner: INNER }),
      nameCallbackState(A, { vendor: "microsoft", client: "gym-a", inner: INNER }),
      nameCallbackState(A, { vendor: "google", client: "gym-b", inner: INNER }),
      nameCallbackState(B, { vendor: "google", client: "gym-a", inner: INNER }),
    ]);
    expect(new Set(states.map((s) => named(s).mac)).size).toBe(4);
  });

  it("reads only the one form", () => {
    for (const state of [
      null,
      undefined,
      "",
      INNER,
      `c1.gym-a.${"A".repeat(43)}`,
      `c1.gym-a.${"A".repeat(42)}.${INNER}`,
      `c2.gym-a.${"A".repeat(43)}.${INNER}`,
      `c1.Gym-A.${"A".repeat(43)}.${INNER}`,
      `c1.gym_a.${"A".repeat(43)}.${INNER}`,
      // A reserved id is no client's (the callback hostname's own names among them).
      `c1.callback.${"A".repeat(43)}.${INNER}`,
      `c1.gym-a.${"A".repeat(43)}.has space`,
      `c1.gym-a.${"A".repeat(43)}.line\nbreak`,
      `c1.gym-a.${"A".repeat(43)}.${"x".repeat(401)}`,
    ]) {
      expect(readCallbackState(state), String(state)).toBeNull();
    }
  });

  it("refuses to name a state it could not read back, or without a secret", async () => {
    const ok = { vendor: "google", client: "gym-a", inner: INNER };
    await expect(nameCallbackState(A, { ...ok, vendor: "../x" })).rejects.toThrow(RangeError);
    await expect(nameCallbackState(A, { ...ok, client: "Gym A" })).rejects.toThrow(RangeError);
    await expect(nameCallbackState(A, { ...ok, inner: "a b" })).rejects.toThrow(RangeError);
    await expect(nameCallbackState(A, { ...ok, inner: "" })).rejects.toThrow(RangeError);
    await expect(nameCallbackState({}, ok)).rejects.toThrow(/CALLBACK_STATE_SECRET is not set/);
  });
});
