// Credit a person has with the business (stage 155, ADRs 2150, 2151 and 2153): giving it within a
// limit, paying with it, putting it back, and who may see it. Against the real host and database,
// the box office for sale and the payments gatekeeper's double.
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { invoke, PendingApprovalError } from "../src/index.ts";
import { type CreditHost, creditHost, type OrderOut, TODAY } from "./credit-fixtures.ts";
import { rawSql } from "./database.ts";
import { context, createUser, refusal, unique } from "./helpers.ts";
import { PUBLIC, run, signedInJustNow } from "./order-fixtures.ts";

let h: CreditHost;

beforeAll(async () => {
  h = await creditHost("crd");
}, 60_000);
beforeEach(async () => {
  await h.fresh();
  await h.limit(1_000_000);
});
afterEach(async () => {
  expect(await h.books()).toEqual([]);
});

const both = <T>(calls: Promise<T>[]) => Promise.allSettled(calls);
const reasons = (results: PromiseSettledResult<unknown>[]) =>
  results.flatMap((r) => (r.status === "rejected" ? [r.reason] : []));

describe("giving credit and taking it back", () => {
  it("adds to one balance, says who and why to staff only, and takes back at most what is there", async () => {
    const buyer = await h.buyer();
    const person = buyer.principal.personId;
    await h.give(person, 3000, { why: "Missed class" });
    const now = await h.give(person, 1500, {
      runsOutOn: `${new Date().getUTCFullYear() + 1}-01-31`,
    });
    expect(now).toMatchObject({
      balance: 4500,
      held: 0,
      nextExpiry: { amount: 1500, useBy: `${new Date().getUTCFullYear() + 1}-01-31` },
    });
    expect(now.history[1]).toMatchObject({
      amount: 3000,
      words: "Added by the team",
      why: "Missed class",
      byName: h.admin.name,
    });
    const mine = await run<{ people: { balance: number; history: object[] }[] }>(
      "credit.mine",
      {},
      h.as(buyer.principal),
    );
    expect(mine.people[0]).toMatchObject({ balance: 4500 });
    expect(JSON.stringify(mine)).not.toContain("Missed class");
    expect(JSON.stringify(mine)).not.toContain(h.admin.name);

    const back = await run(
      "credit.takeBack",
      { personId: person, amount: 2000, why: "Given twice" },
      h.staff(),
    );
    expect(back).toMatchObject({ balance: 2500 });
    expect(
      await refusal(
        run("credit.takeBack", { personId: person, amount: 2501, why: "x" }, h.staff()),
      ),
    ).toMatchObject({ details: { rule: "credit_short", available: 2500 } });
  });

  it("waits for an admin over the limit, counting what they gave in small amounts", async () => {
    await h.limit(5000);
    const giver = await createUser("member");
    await run(
      "user.setPermissions",
      { id: giver.id, permissions: ["orders:discount"] },
      context(h.admin),
    );
    const give = async (amount: number) =>
      run(
        "credit.give",
        { personId: (await h.buyer()).principal.personId, amount, why: "Goodwill" },
        h.staff(giver),
      );
    await give(3000);
    await give(2000);
    // Split over people: the limit is on the giver, not on one gift or one person.
    await expect(give(1)).rejects.toBeInstanceOf(PendingApprovalError);
  });

  it("two gifts at once cannot both fit under the limit", async () => {
    await h.limit(5000);
    const giver = await createUser("member");
    await run(
      "user.setPermissions",
      { id: giver.id, permissions: ["orders:discount"] },
      context(h.admin),
    );
    const person = (await h.buyer()).principal.personId;
    const results = await both(
      [1, 2].map(() =>
        run("credit.give", { personId: person, amount: 3000, why: "Goodwill" }, h.staff(giver)),
      ),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await h.credit(person)).toMatchObject({ balance: 3000 });
  });

  it("is approved by an admin, and an approved gift does not use up the limit", async () => {
    await h.limit(1000);
    const giver = await createUser("member");
    await run(
      "user.setPermissions",
      { id: giver.id, permissions: ["orders:discount"] },
      context(h.admin),
    );
    const person = (await h.buyer()).principal.personId;
    const waiting = await run(
      "credit.give",
      { personId: person, amount: 9000, why: "Prize" },
      h.staff(giver),
    ).catch((error) => error);
    expect(waiting).toBeInstanceOf(PendingApprovalError);
    const actionIds = [waiting.pending.actionId];
    expect(await refusal(run("approval.approve", { actionIds }, h.staff(giver)))).toMatchObject({
      code: "forbidden",
    });
    await invoke("approval.approve", { actionIds }, h.staff(h.admin));
    expect(await h.credit(person)).toMatchObject({ balance: 9000 });
    await run("credit.give", { personId: person, amount: 1000, why: "x" }, h.staff(giver));
    expect(await h.credit(person)).toMatchObject({ balance: 10_000 });
  });

  it("from a pack's tool is the gift of whoever pressed it: their permission, their limit", async () => {
    await h.limit(5000);
    const buyer = await h.buyer();
    const giver = await createUser("member");
    /** The pack's tool as somebody called it: a pack runs as itself, never as them. */
    const pressed = (by: string, actor = "human", humanOnly = true) =>
      ({
        ...h.staff(),
        actor: "extension",
        extension: {
          id: "prizes",
          permissions: {
            read: [],
            write: [],
            operations: ["credit.giveForTool"],
            modules: ["ops"],
          },
          tool: {
            name: "give",
            humanOnly,
            permission: null,
            calledBy: { account: by, actor },
          },
        },
      }) as never;
    const give = (amount: number, ctx = pressed(giver.id)) =>
      invoke(
        "credit.giveForTool",
        { personId: buyer.principal.personId, amount, why: "A prize" },
        ctx,
      );
    // They may not give credit, so neither may a tool they press.
    expect(await refusal(give(100))).toMatchObject({
      code: "forbidden",
      details: { permission: "orders:discount" },
    });
    await run(
      "user.setPermissions",
      { id: giver.id, permissions: ["orders:discount"] },
      context(h.admin),
    );
    expect(await give(4000)).toMatchObject({ balance: 4000, history: [{ byName: giver.name }] });
    await expect(give(1001)).rejects.toBeInstanceOf(PendingApprovalError);
    // It counts with what they give themselves: one limit, whichever way it goes.
    await expect(
      run(
        "credit.give",
        { personId: buyer.principal.personId, amount: 1001, why: "Goodwill" },
        h.staff(giver),
      ),
    ).rejects.toBeInstanceOf(PendingApprovalError);
    // Pressed by nobody: an AI's call, an automation, or a tool that is not a person's alone.
    for (const ctx of [
      pressed(h.admin.id, "assistant"),
      pressed(h.admin.id, "mcp"),
      pressed(h.admin.id, "human", false),
    ]) {
      expect(await refusal(give(100, ctx))).toMatchObject({ details: { rule: "human_only" } });
    }
    expect(await refusal(give(100, h.staff() as never))).toMatchObject({ code: "forbidden" });
  });

  it("an AI's request always waits, and it can never spend anyone's credit", async () => {
    const buyer = await h.buyer();
    await h.give(buyer.principal.personId, 2000);
    const ai = h.staff(h.admin, {
      actor: "assistant",
      origin: { surface: "assistant", sessionId: "ath_credit" },
    });
    await expect(
      run("credit.give", { personId: buyer.principal.personId, amount: 100, why: "x" }, ai),
    ).rejects.toBeInstanceOf(PendingApprovalError);
    const order = await h.order(20, buyer);
    expect(await refusal(run("order.useCredit", { id: order.id }, ai))).toMatchObject({
      code: "forbidden",
    });
  });
});

describe("paying with credit", () => {
  it("is used first at the payment page, and the card pays the rest", async () => {
    const buyer = await h.buyer();
    await h.give(buyer.principal.personId, 2000);
    const order = await h.order(50, buyer);
    const toPay = (credit?: boolean) =>
      run(
        "order.toPay",
        { id: order.id, ...(credit === undefined ? {} : { credit }) },
        h.as(buyer.principal),
      );
    // Said before the page opens, and the page charges the same.
    expect(await toPay()).toMatchObject({ due: 5000, credit: 2000, card: 3000, creditToUse: 2000 });
    expect(await toPay(false)).toMatchObject({ credit: 0, card: 5000, creditToUse: 2000 });
    const someoneElse = await h.buyer();
    expect(
      await refusal(run("order.toPay", { id: order.id }, h.as(someoneElse.principal))),
    ).toMatchObject({ code: "not_found" });
    const page = await h.checkout(order, buyer);
    expect(page).toMatchObject({ credit: 2000, amount: 3000 });
    expect(h.payments.gw.checkouts.at(-1)).toMatchObject({ orderId: order.id, amount: 3000 });
    // Kept for this order: not to spend anywhere else.
    expect(await h.credit(buyer.principal.personId)).toMatchObject({ balance: 0, held: 2000 });
    await h.payments.providerPays(order.id);
    expect(await h.order_(order.id)).toMatchObject({ state: "paid", paid: 5000 });
    expect(await h.credit(buyer.principal.personId)).toMatchObject({ balance: 0, held: 0 });
    const methods = await rawSql.all(
      "SELECT method, amount FROM core_order_payment WHERE order_id = ? ORDER BY amount",
      order.id,
    );
    expect(methods).toEqual([
      { method: "stored_value", amount: 2000 },
      { method: "provider", amount: 3000 },
    ]);
  });

  it("pays at once when it covers everything, with no payment page", async () => {
    const buyer = await h.buyer();
    await h.give(buyer.principal.personId, 6000);
    const order = await h.order(50, buyer);
    const pages = h.payments.gw.checkouts.length;
    expect(await h.checkout(order, buyer)).toMatchObject({ credit: 5000, amount: 0 });
    expect(h.payments.gw.checkouts).toHaveLength(pages);
    expect(await h.order_(order.id)).toMatchObject({ state: "paid", paid: 5000 });
    expect(await h.credit(buyer.principal.personId)).toMatchObject({ balance: 1000 });
  });

  it("is left alone when they say so, and never leaves a card less than it can take", async () => {
    const buyer = await h.buyer();
    await h.give(buyer.principal.personId, 1980);
    const order = await h.order(20, buyer);
    expect(await h.checkout(order, buyer, { credit: false })).toMatchObject({
      credit: 0,
      amount: 2000,
    });
    // 20 cents is under what a card can be charged, so the card takes the least it can.
    const page = await h.checkout(order, buyer);
    expect(page.credit + page.amount).toBe(2000);
    expect(page.amount).toBeGreaterThanOrEqual(50);
  });

  it("an older page that asked for the full price still pays the order, and the credit comes back", async () => {
    const buyer = await h.buyer();
    await h.give(buyer.principal.personId, 1000);
    const order = await h.order(30, buyer);
    await h.checkout(order, buyer, { credit: false });
    const full = h.payments.gw.checkouts.at(-1);
    await h.checkout(order, buyer);
    expect(await h.credit(buyer.principal.personId)).toMatchObject({ held: 1000 });
    await h.payments.deliver({
      kind: "payment",
      eventId: unique("evt"),
      provider: "fake",
      orderId: order.id,
      checkoutRef: full?.ref ?? "",
      paymentRef: unique("pay"),
      amount: 3000,
      currency: "AUD",
      occurredAt: new Date().toISOString(),
    });
    expect(await h.order_(order.id)).toMatchObject({ state: "paid", paid: 3000 });
    expect(await h.credit(buyer.principal.personId)).toMatchObject({ balance: 1000, held: 0 });
  });

  it("two tills spending the last $20 at once: one succeeds", async () => {
    const buyer = await h.buyer();
    await h.give(buyer.principal.personId, 2000);
    const [a, b] = await Promise.all([h.order(20, buyer), h.order(20, buyer)]);
    const results = await both(
      [a, b].map((order) => run("order.useCredit", { id: order.id }, h.staff())),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(reasons(results)[0]).toMatchObject({ code: "conflict" });
    const states = (await Promise.all([a, b].map((o) => h.order_(o.id)))).map((o) => o.state);
    expect(states.sort()).toEqual(["paid", "pending"]);
    expect(await h.credit(buyer.principal.personId)).toMatchObject({ balance: 0 });
  });

  it("many at once never take it below zero", async () => {
    const buyer = await h.buyer();
    await h.give(buyer.principal.personId, 5000);
    const orders: OrderOut[] = [];
    for (let i = 0; i < 6; i++) orders.push(await h.order(20, buyer));
    const results = await both(orders.map((o) => h.checkout(o, buyer)));
    const used = results.flatMap((r) => (r.status === "fulfilled" ? [r.value.credit] : []));
    const { balance } = await h.credit(buyer.principal.personId);
    expect(used.reduce((a, b) => a + b, 0) + balance).toBe(5000);
  });

  it.each(["order.cancel", "order.expireDue"])(
    "what an unpaid order kept goes back when it closes (%s)",
    async (how) => {
      const buyer = await h.buyer();
      await h.give(buyer.principal.personId, 1000);
      const order = await h.order(30, buyer);
      await h.checkout(order, buyer);
      expect(await h.credit(buyer.principal.personId)).toMatchObject({ balance: 0, held: 1000 });
      if (how === "order.cancel") await run(how, { id: order.id }, h.as(buyer.principal));
      else {
        await run(
          how,
          {},
          h.staff(h.admin, {
            actor: "automation",
            origin: { surface: "system", automationId: "system.orders" },
            clock: () => new Date(Date.now() + 3 * 86_400_000),
          }),
        );
      }
      expect(await h.credit(buyer.principal.personId)).toMatchObject({ balance: 1000, held: 0 });
    },
  );

  it("a guest never uses a person's credit by typing their address", async () => {
    const buyer = await h.buyer();
    await h.give(buyer.principal.personId, 5000);
    const id = await h.ticket(20);
    const order = await run<OrderOut>(
      "order.start",
      { lines: [{ object: h.ticketObject, id, quantity: 1 }], pay: "full", email: buyer.email },
      h.as(PUBLIC),
    );
    expect(await h.checkout(order, null)).toMatchObject({ credit: 0, amount: 2000 });
    expect(await h.credit(buyer.principal.personId)).toMatchObject({ balance: 5000 });
  });

  it("at the desk it goes with cash in one step", async () => {
    const buyer = await h.buyer();
    await h.give(buyer.principal.personId, 1500);
    const order = await h.order(50, buyer);
    await run(
      "order.recordPayment",
      { id: order.id, amount: 3500, kind: "cash", receivedOn: TODAY, credit: true },
      h.staff(),
    );
    expect(await h.order_(order.id)).toMatchObject({ state: "paid", paid: 5000 });
    expect(await h.credit(buyer.principal.personId)).toMatchObject({ balance: 0 });
  });
});

describe("money back", () => {
  const partCredit = async () => {
    const buyer = await h.buyer();
    await h.give(buyer.principal.personId, 2000);
    const order = await h.order(50, buyer);
    await h.checkout(order, buyer);
    await h.payments.providerPays(order.id);
    return { buyer, order, person: buyer.principal.personId };
  };
  const refund = (id: string, amount?: number) =>
    run<{ refunds: unknown[]; credited: number }>(
      "order.refund",
      { id, reason: "Cancelled", ...(amount ? { amount } : {}) },
      h.staff(h.admin),
    );

  it("part credit, part card: each goes back where it came from", async () => {
    const { order, person } = await partCredit();
    const asked = await refund(order.id);
    expect(asked).toMatchObject({ credited: 2000 });
    expect(asked.refunds).toHaveLength(1);
    expect(await h.credit(person)).toMatchObject({ balance: 2000 });
    expect(await h.order_(order.id)).toMatchObject({ state: "paid", refunded: 2000 });
    await h.payments.providerRefunds(h.payments.gw.action);
    expect(await h.order_(order.id)).toMatchObject({ state: "refunded", refunded: 5000 });
    expect((await h.credit(person)).history[0]?.words).toMatch(/^Added: refund for Ticket/);
  });

  it("in two goes: the card's part first, then the rest, never more than was paid", async () => {
    const { order, person } = await partCredit();
    expect(await refund(order.id, 3500)).toMatchObject({ credited: 500 });
    await h.payments.providerRefunds(h.payments.gw.action);
    expect(await h.order_(order.id)).toMatchObject({ refunded: 3500 });
    expect(await refund(order.id)).toMatchObject({ credited: 1500, refunds: [] });
    expect(await h.credit(person)).toMatchObject({ balance: 2000 });
    expect(await h.order_(order.id)).toMatchObject({ state: "refunded", refunded: 5000 });
    expect(await refusal(refund(order.id))).toBeTruthy();
  });

  it("two refunds at once give the credit back once", async () => {
    const { order, person } = await partCredit();
    await both([refund(order.id), refund(order.id)]);
    expect((await h.credit(person)).balance).toBe(2000);
  });

  it("a card payment comes back as credit only when they agreed", async () => {
    const buyer = await h.buyer();
    const order = await h.order(40, buyer);
    await h.checkout(order, buyer);
    await h.payments.providerPays(order.id);
    const input = { id: order.id, reason: "They would rather have credit" };
    await expect(
      run("order.refundAsCredit", { ...input, agreed: false }, h.staff(h.admin)),
    ).rejects.toThrow();
    expect(
      await run("order.refundAsCredit", { ...input, agreed: true }, h.staff(h.admin)),
    ).toMatchObject({ amount: 4000 });
    expect(await h.order_(order.id)).toMatchObject({ state: "refunded" });
    expect(await h.credit(buyer.principal.personId)).toMatchObject({ balance: 4000 });
    // And it cannot also go back to the card.
    expect(await refusal(refund(order.id))).toBeTruthy();
  });
});

describe("running out", () => {
  it("comes off when its day has passed, and only then", async () => {
    const person = (await h.buyer()).principal.personId;
    await h.give(person, 1000, { runsOutOn: TODAY });
    await h.give(person, 500, { runsOutOn: null });
    const sweep = (days: number) =>
      run<{ ranOut: number }>(
        "credit.sweep",
        {},
        h.staff(h.admin, {
          actor: "automation",
          origin: { surface: "system", automationId: "system.credit" },
          clock: () => new Date(Date.now() + days * 86_400_000),
        }),
      );
    await sweep(0);
    expect(await h.credit(person)).toMatchObject({ balance: 1500 });
    await sweep(3);
    const now = await h.credit(person);
    expect(now).toMatchObject({ balance: 500 });
    expect(now.history[0]).toMatchObject({ amount: -1000, words: "Ran out" });
  });
});

describe("whose it is", () => {
  it("merging adds the balances and keeps both ledgers", async () => {
    const [a, b] = await Promise.all([h.buyer(), h.buyer()]);
    await h.give(a.principal.personId, 1200);
    await h.give(b.principal.personId, 800);
    await rawSql.run("DELETE FROM core_customer WHERE person_id = ?", b.principal.personId);
    await invoke(
      "person.merge",
      { survivorId: a.principal.personId, mergedId: b.principal.personId },
      h.staff(h.admin),
    );
    const merged = await h.credit(a.principal.personId);
    expect(merged.balance).toBe(2000);
    expect(merged.history).toHaveLength(2);
    // New credit has one place to go, and all of it can be spent on one order.
    await h.give(a.principal.personId, 1000);
    const order = await h.order(30, a);
    expect(await h.checkout(order, a)).toMatchObject({ credit: 3000, amount: 0 });
  });

  it("erasing keeps the ledger, with no name, no reason and nothing left to spend", async () => {
    const buyer = await h.buyer();
    const person = buyer.principal.personId;
    await h.give(person, 2000, { why: "After her surgery" });
    const order = await h.order(30, buyer);
    await h.checkout(order, buyer);
    const row = await rawSql.first<{ id: string }>(
      "SELECT id FROM core_stored_value WHERE person_id = ?",
      person,
    );
    await invoke("person.erase", { id: person, confirm: true } as never, h.staff(h.admin));
    await run(
      "credit.sweep",
      {},
      h.staff(h.admin, {
        actor: "automation",
        origin: { surface: "system", automationId: "system.credit" },
      }),
    );
    expect(
      await rawSql.first("SELECT person_id, balance FROM core_stored_value WHERE id = ?", row?.id),
    ).toEqual({ person_id: null, balance: 0 });
    const kept = await rawSql.all<{ why: string | null; rule: string }>(
      "SELECT why, rule FROM core_stored_value_entry WHERE stored_value_id = ?",
      row?.id,
    );
    expect(kept.length).toBeGreaterThan(1);
    expect(kept.every((e) => e.why === null)).toBe(true);
    expect(kept.some((e) => e.rule === "erased")).toBe(true);
    const audit = await rawSql.first<{ n: number }>(
      "SELECT count(*) AS n FROM core_audit a WHERE CAST(a.input AS text) LIKE '%surgery%' AND NOT EXISTS (SELECT 1 FROM core_audit_redactions r WHERE r.audit_id = a.id)",
    );
    expect(audit?.n).toBe(0);
  });

  it("nobody else reads it: not another member, not a guest, and no message names it", async () => {
    const [mine, other] = await Promise.all([h.buyer(), h.buyer()]);
    await h.give(mine.principal.personId, 4321);
    const seen = await run<{ people: { personId: string }[] }>(
      "credit.mine",
      {},
      h.as(other.principal),
    );
    expect(seen.people.map((p) => p.personId)).toEqual([other.principal.personId]);
    for (const principal of [other.principal, PUBLIC]) {
      expect(
        await refusal(run("credit.get", { personId: mine.principal.personId }, h.as(principal))),
      ).toMatchObject({ code: "unknown_operation" });
    }
    const told = await rawSql.first<{ n: number }>(
      "SELECT count(*) AS n FROM core_notifications WHERE body LIKE '%43.21%' OR title LIKE '%43.21%'",
    );
    expect(told?.n).toBe(0);
  });
});

describe("their account", () => {
  const sections = async (buyer: Awaited<ReturnType<typeof h.buyer>>) =>
    (
      await run<{ sections: { key: string }[] }>("me.portal", {}, h.as(buyer.principal))
    ).sections.map((s) => s.key);

  it("lists the credit section once they have had some", async () => {
    const buyer = await h.buyer();
    expect(await sections(buyer)).not.toContain("credit");
    await h.give(buyer.principal.personId, 1000);
    expect(await sections(buyer)).toContain("credit");
  });

  it("says what goes with it before it is deleted, and again if that changes", async () => {
    const buyer = await h.buyer();
    await h.give(buyer.principal.personId, 1000);
    const asked = async (input: Record<string, unknown>) =>
      run<{ credit: unknown; expect: string }>("me.deleteAccount", input, {
        ...h.as(buyer.principal),
        ...(await signedInJustNow(buyer)),
      });
    const first = await asked({});
    expect(first.credit).toEqual({ amount: 1000, currency: "AUD" });
    await h.give(buyer.principal.personId, 500);
    expect(await refusal(asked({ confirm: true, expect: first.expect }))).toMatchObject({
      code: "conflict",
    });
    expect((await asked({})).credit).toEqual({ amount: 1500, currency: "AUD" });
  });
});

describe("the reports", () => {
  it("say what is owed and what ran out, and the books count a sale when credit is spent", async () => {
    const report = () =>
      run<{ owed: { credit: number }; during: Record<string, number> }>(
        "credit.report",
        {},
        h.staff(h.admin),
      );
    const before = await report();
    const buyer = await h.buyer();
    await h.give(buyer.principal.personId, 3000);
    const order = await h.order(20, buyer);
    await h.checkout(order, buyer);
    const after = await report();
    expect(after.owed.credit - before.owed.credit).toBe(1000);
    expect((after.during.given ?? 0) - (before.during.given ?? 0)).toBe(3000);
    expect((after.during.used ?? 0) - (before.during.used ?? 0)).toBe(2000);
  });
});
