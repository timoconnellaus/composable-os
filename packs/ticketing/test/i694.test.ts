// The check-in's message does not write the amount owing: the amount is in `balanceOwing`, and a
// screen writes it once with the display helpers (issue #694).
import { createTestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import extension from "../index.ts";

const CODE = "0123456789ABCDEFGHJKMNPQRS";
const OTHER = "ZZZZZZZZZZZZZZZZZZZZZZZZZZ";
const scanner = { kind: "staff" as const, userId: "usr_door", name: "Door Person" };

type Out = {
  result: string;
  accepted: boolean;
  message: string;
  balanceOwing: { amount: number; currency: string; dueAt: string | null } | null;
};

function host(order: Record<string, unknown>, state = "valid") {
  return createTestHost(extension, {
    records: {
      person: [{ id: "per_ann", displayName: "Ann Buyer" }],
      "ticketing.event": [{ id: "ev1", name: "Gains in the Ghetto", status: "on_sale" }],
      "ticketing.ticket": [
        {
          id: "tkt1",
          name: "Shared room",
          code: CODE,
          tickettype: "tt1",
          event: "ev1",
          holder: "per_ann",
          order: "ord_1",
          state,
        },
      ],
    },
    operations: {
      "person.get": (input) =>
        input.id === "per_ann" ? { id: "per_ann", displayName: "Ann Buyer" } : null,
      "order.get": () => order,
    },
  });
}

const owingGbp = {
  state: "part_paid",
  balance: 30000,
  currency: "GBP",
  balanceDueAt: "2027-01-31T23:59:59.999Z",
};

/** Any way of writing an amount: digits, a currency sign or a currency code. */
function expectNoAmount(message: string, codes: string[]) {
  expect(message).not.toMatch(/\d/);
  expect(message).not.toMatch(/[£$¥€]/);
  for (const code of codes) expect(message).not.toContain(code);
}

describe("check-in message and the amount owing (issue #694)", () => {
  it("given a ticket whose order owes £300.00, when it is scanned, then it is let in and the message writes no amount", async () => {
    const h = host(owingGbp);
    const out = await h.runTool<Out>("checkIn", { code: CODE }, { caller: scanner });
    expect(out.result).toBe("accepted");
    expect(out.accepted).toBe(true);
    expect(out.message).toContain("Let them in");
    expectNoAmount(out.message, ["GBP", "300"]);
  });

  it("given the same ticket, when it is scanned, then balanceOwing still carries the amount, its currency and when it is due", async () => {
    const h = host(owingGbp);
    const out = await h.runTool<Out>("checkIn", { code: CODE }, { caller: scanner });
    expect(out.balanceOwing).toEqual({
      amount: 30000,
      currency: "GBP",
      dueAt: "2027-01-31T23:59:59.999Z",
    });
  });

  it("given an order owing ¥5,000 (a currency with no minor unit), when its ticket is scanned, then the message writes no amount and balanceOwing has 5000 JPY", async () => {
    const h = host({ state: "part_paid", balance: 5000, currency: "JPY", balanceDueAt: null });
    const out = await h.runTool<Out>("checkIn", { code: CODE }, { caller: scanner });
    expect(out.accepted).toBe(true);
    expectNoAmount(out.message, ["JPY", "5,000", "5000"]);
    expect(out.balanceOwing).toEqual({ amount: 5000, currency: "JPY", dueAt: null });
  });

  it("given a paid order, when its ticket is scanned, then it is let in with no balance and no amount in the message", async () => {
    const h = host({ state: "paid", balance: 0, currency: "GBP", balanceDueAt: null });
    const out = await h.runTool<Out>("checkIn", { code: CODE }, { caller: scanner });
    expect(out.accepted).toBe(true);
    expect(out.balanceOwing).toBeNull();
    expect(out.message).not.toMatch(/balance|owing/i);
    expectNoAmount(out.message, ["GBP"]);
  });

  it("given a ticket owing £300.00 already let in, when it is scanned the second time, then it is refused as used with no balance and no amount", async () => {
    const h = host(owingGbp);
    await h.runTool<Out>("checkIn", { code: CODE }, { caller: scanner });
    const again = await h.runTool<Out>("checkIn", { code: CODE }, { caller: scanner });
    expect(again.result).toBe("already_used");
    expect(again.accepted).toBe(false);
    expect(again.balanceOwing).toBeNull();
    expect(again.message).not.toMatch(/[£$¥€]|GBP|300\.00/);
  });

  it("given a void ticket on an order owing money, or a code no ticket has, when it is scanned, then it is refused with no balance and no amount", async () => {
    const h = host(owingGbp, "void");
    const voided = await h.runTool<Out>("checkIn", { code: CODE }, { caller: scanner });
    expect(voided.result).toBe("void");
    expect(voided.balanceOwing).toBeNull();
    expectNoAmount(voided.message, ["GBP"]);
    const unknown = await h.runTool<Out>("checkIn", { code: OTHER }, { caller: scanner });
    expect(unknown.result).toBe("unknown");
    expect(unknown.balanceOwing).toBeNull();
    expectNoAmount(unknown.message, ["GBP"]);
  });
});
