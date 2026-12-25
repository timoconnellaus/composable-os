// Paying by card in the phone app (stage 171, ADR 2311): the app assumes nothing. Whatever became of
// the payment page or the charge, what it says comes from the host's own answer, asked again.
import { describe, expect, it } from "vitest";
import {
  hearHowItWent,
  heldUntilWords,
  holdGoneWords,
  type InAppOrderState,
  minutesHeld,
  PAY_WORDS,
  type PayCalls,
  payFor,
  payNowWords,
  savedCardWords,
} from "../src/index.ts";

type Opened = Awaited<ReturnType<PayCalls["pay"]>>;
const PAGE: Opened = {
  next: "page",
  url: "https://pay.example/1",
  amount: 2_400,
  currency: "AUD",
  credit: 0,
  expiresAt: null,
};
const CARD: Opened = { ...PAGE, next: "card", url: null };
const lost = new TypeError("Network request failed");
const refused = (rule: string, message: string) =>
  Object.assign(new Error(message), { code: "conflict", details: { rule } });

/** A host that answers each question about the order in turn, the last one for ever. */
function host(
  states: (InAppOrderState | Error)[],
  { opened = PAGE, charge = "paid" }: { opened?: Opened | Error; charge?: string | Error } = {},
) {
  const asked = { state: 0, charged: [] as number[], opened: 0, closed: 0 };
  const calls: PayCalls = {
    pay: async () => {
      if (opened instanceof Error) throw opened;
      return opened;
    },
    charge: async ({ amount }) => {
      asked.charged.push(amount);
      if (charge instanceof Error) throw charge;
      return { status: charge as "paid" };
    },
    state: async () => {
      const now = states[Math.min(asked.state, states.length - 1)] as InAppOrderState | Error;
      asked.state += 1;
      if (now instanceof Error) throw now;
      return { state: now };
    },
    wait: async () => {},
  };
  const sheet = {
    open: async () => {
      asked.opened += 1;
    },
    close: () => {
      asked.closed += 1;
    },
  };
  return { calls, sheet, asked };
}
const order = { id: "ord_1", minutes: 10 };
const onPage = { savedCard: false, credit: true, amount: 2_400 };
const onCard = { ...onPage, savedCard: true };

describe("on the payment page", () => {
  it("paid is said only once the host has it, however late", async () => {
    const h = host(["paying", "paying", "paid"]);
    expect(await payFor(h.calls, h.sheet, order, onPage)).toEqual({ result: "paid" });
    expect(h.asked.opened).toBe(1);
    expect(h.asked.charged).toEqual([]);
  });

  it("closed without paying: still held, in words", async () => {
    const h = host(["to_pay"]);
    expect(await payFor(h.calls, h.sheet, order, onPage)).toEqual({
      result: "to_pay",
      words: PAY_WORDS.closed,
    });
  });

  it("the time ran out: says for how long it was held, and that it is gone", async () => {
    const gone = {
      result: "gone",
      words: "We held your place for 10 minutes and it's gone. Try again.",
    };
    const after = host(["gone"]);
    expect(await payFor(after.calls, after.sheet, order, onPage)).toEqual(gone);
    const before = host([], { opened: refused("hold_gone", "The time to pay ran out.") });
    expect(await payFor(before.calls, before.sheet, order, onPage)).toEqual(gone);
    expect(before.asked.opened).toBe(0);
  });

  it("a bank that takes too long is on its way, never failed", async () => {
    const h = host(["paying"]);
    expect(await payFor(h.calls, h.sheet, order, onPage)).toEqual({ result: "paying" });
  });

  it("no signal afterwards: nobody knows, and it says so", async () => {
    const h = host([lost]);
    expect(await payFor(h.calls, h.sheet, order, onPage)).toEqual({
      result: "unknown",
      words: PAY_WORDS.offline,
    });
  });

  it("closes the page by itself when the host hears first", async () => {
    const h = host(["paid"]);
    const never = { ...h.sheet, open: () => new Promise<void>(() => {}) };
    expect(await payFor(h.calls, never, order, onPage)).toEqual({ result: "paid" });
    expect(h.asked.closed).toBe(1);
  });

  it("one on its way already opens nothing more", async () => {
    const h = host(["paid"], { opened: { ...PAGE, next: "paying", url: null } });
    expect(await payFor(h.calls, h.sheet, order, onPage)).toEqual({ result: "paid" });
    expect(h.asked.opened).toBe(0);
  });

  it("what is only sold on the website says so and is not tried again here", async () => {
    const h = host([], { opened: refused("online_only", "This is bought on the website.") });
    expect(await payFor(h.calls, h.sheet, order, onPage)).toEqual({
      result: "gone",
      words: "This is bought on the website.",
    });
  });
});

describe("with the card they have", () => {
  it("charges what they were shown, once, and waits for the host's word", async () => {
    const h = host(["paying", "paid"], { opened: CARD });
    expect(await payFor(h.calls, h.sheet, order, onCard)).toEqual({ result: "paid" });
    expect(h.asked.charged).toEqual([2_400]);
    expect(h.asked.opened).toBe(0);
  });

  it("never charges another amount than the one on the button", async () => {
    const h = host(["to_pay"], { opened: { ...CARD, amount: 2_600 } });
    expect(await payFor(h.calls, h.sheet, order, onCard)).toEqual({
      result: "to_pay",
      words: PAY_WORDS.price,
    });
    expect(h.asked.charged).toEqual([]);
  });

  it("declined says to try another, with the place still held", async () => {
    const h = host(["to_pay"], { opened: CARD, charge: "declined" });
    expect(await payFor(h.calls, h.sheet, order, onCard)).toEqual({
      result: "to_pay",
      words: "That card didn't work. Try another.",
    });
  });

  it("an answer lost after the charge is asked about, never charged again", async () => {
    const h = host(["paid"], { opened: CARD, charge: lost });
    expect(await payFor(h.calls, h.sheet, order, onCard)).toEqual({ result: "paid" });
    expect(h.asked.charged).toHaveLength(1);
    const dark = host([lost], { opened: CARD, charge: lost });
    expect((await payFor(dark.calls, dark.sheet, order, onCard)).result).toBe("unknown");
  });
});

describe("in words", () => {
  it("names the card, the amount and the time", () => {
    expect(savedCardWords({ brand: "visa", last4: "4242" })).toBe("Visa ending 4242");
    expect(savedCardWords({ brand: "new_brand", last4: "0001" })).toBe("Card ending 0001");
    expect(payNowWords({ card: 2_400, currency: "AUD" })).toContain("24.00");
    expect(payNowWords({ card: 0, currency: "AUD" })).toBe("Pay with credit");
    expect(heldUntilWords("2026-03-02T17:12:00.000Z")).toMatch(/^Held for you until /);
    expect(minutesHeld("2026-03-02T17:10:00.000Z", Date.parse("2026-03-02T17:00:01.000Z"))).toBe(
      10,
    );
    expect(minutesHeld(null)).toBeNull();
    expect(holdGoneWords(null)).not.toContain("null");
  });

  it("looks again at an order by itself", async () => {
    const h = host([lost, "paid"]);
    expect(await hearHowItWent(h.calls, "ord_1")).toEqual({ result: "paid" });
  });
});
