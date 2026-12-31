// Gift cards (stage 155, ADR 2152): bought for a fixed amount, emailed on the chosen day, and used
// by their code, on an order or on someone's credit. Against the real host and database, with the
// payments and email gatekeepers' doubles.
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { invoke, memoryRateLimit, PendingApprovalError, sendGiftCards } from "../src/index.ts";
import {
  type CheckoutOut,
  type CreditHost,
  creditHost,
  type OrderOut,
  RETURN,
  TODAY,
} from "./credit-fixtures.ts";
import { rawSql } from "./database.ts";
import { context, db, refusal, unique } from "./helpers.ts";
import { type Buyer, outside, PUBLIC, run } from "./order-fixtures.ts";

let h: CreditHost;
const DAY = 86_400_000;
const dayFrom = (days: number) => new Date(Date.now() + days * DAY).toISOString().slice(0, 10);
const NOT_VALID = { details: { rule: "gift_code_not_valid" } };

interface Bought {
  orderId: string;
  token: string | null;
  sendOn: string;
}

beforeAll(async () => {
  h = await creditHost("gft");
  const connection = `con_${unique("mail").toUpperCase()}`;
  const now = new Date().toISOString();
  // The host's mail connection (Settings, Notification delivery).
  await rawSql.run(
    "INSERT INTO core_integration_connection (id, vendor, scope, owner_user_id, title, status, resources, created_at, updated_at) VALUES (?, 'email-send', 'org', ?, 'Email', 'active', ?, ?, ?)",
    connection,
    h.admin.id,
    JSON.stringify([
      {
        key: "sender",
        url: "email-send://sender/hello%40example.com",
        pattern: "email-send://sender/:address",
        title: "Email from hello@example.com",
        tsType: "EmailSender",
        bindingName: "EMAIL",
      },
    ]),
    now,
    now,
  );
  await run("notification.updateDeliverySettings", { email: connection }, h.staff(h.admin));
}, 60_000);
beforeEach(async () => {
  await h.fresh();
  await h.limit(1_000_000);
});
afterEach(async () => {
  expect(await h.books()).toEqual([]);
});

const buy = (extra: Record<string, unknown> = {}, buyer: Buyer | null = null) =>
  run<Bought>(
    "giftCard.buy",
    {
      amount: 5000,
      toName: "Sam Reed",
      toEmail: `${unique("sam")}@friends.example`,
      fromName: "Priya",
      message: "Happy birthday",
      ...(buyer ? {} : { email: `${unique("guest")}@buyers.example` }),
      ...extra,
    },
    h.as(buyer?.principal ?? PUBLIC),
  );

const pay = async (bought: Bought, buyer: Buyer | null = null) => {
  await run(
    "order.checkout",
    { id: bought.orderId, returnUrl: RETURN, ...(bought.token ? { token: bought.token } : {}) },
    h.as(buyer?.principal ?? PUBLIC),
  );
  await h.payments.providerPays(bought.orderId);
};

const send = (at = Date.now() + 1000) =>
  sendGiftCards({ db: db.query, integrations: h.mail.runtime, clock: () => new Date(at) });
const codeIn = (text: string) => /Your code: (\S+)/.exec(text)?.[1] ?? "";
/** A paid card's code, from the email it went in. */
const sentCode = async (extra: Record<string, unknown> = {}) => {
  const toEmail = `${unique("sam")}@friends.example`;
  const bought = await buy({ toEmail, ...extra });
  await pay(bought);
  await send();
  const mail = h.mail.delivered.find((m) => m.to.includes(toEmail));
  return { bought, toEmail, code: codeIn(mail?.text ?? ""), mail };
};
const add = (code: string, principal: Parameters<CreditHost["as"]>[0], forPersonId?: string) =>
  run<{ amount: number }>(
    "giftCard.add",
    { code, ...(forPersonId ? { forPersonId } : {}) },
    h.as(principal),
  );

describe("buying one", () => {
  it("is for the amounts the business sells only, off until it sets some", async () => {
    expect(await refusal(buy({ amount: 4900 }))).toMatchObject({
      details: { rule: "not_for_sale", amounts: [2000, 5000] },
    });
    await run("order.settings.update", { giftCardAmounts: [] }, context(h.admin));
    try {
      expect(await refusal(buy())).toMatchObject({ details: { rule: "not_for_sale" } });
      expect(await run("giftCard.forSale", {}, h.as(PUBLIC))).toMatchObject({ amounts: [] });
    } finally {
      await run("order.settings.update", { giftCardAmounts: [2000, 5000] }, context(h.admin));
    }
  });

  it("arrives on its day, not before, and can be added once", async () => {
    const buyer = await h.buyer();
    const toEmail = `${unique("sam")}@friends.example`;
    const sendOn = dayFrom(10);
    const bought = await buy({ toEmail, sendOn }, buyer);
    const mine = () => h.mail.delivered.filter((m) => m.to.includes(toEmail));
    // Not paid for: nothing is sent, whatever the day.
    await send(Date.now() + 20 * DAY);
    expect(mine()).toHaveLength(0);
    await pay(bought, buyer);
    await send();
    await send(Date.now() + 8 * DAY);
    expect(mine()).toHaveLength(0);
    await send(Date.now() + 11 * DAY);
    await send(Date.now() + 12 * DAY);
    expect(mine()).toHaveLength(1);
    const [mail] = mine();
    expect(mail?.text).toContain("Happy birthday");
    expect(mail?.text).toContain("$50.00");
    // A lock screen shows the subject: no amount and no code in it.
    expect(mail?.subject).not.toMatch(/\d/);
    const code = codeIn(mail?.text ?? "");
    expect(code).toMatch(/^[A-Z0-9]{4}(-[A-Z0-9]{4}){3}$/);
    // Only its hash is kept.
    const kept = await rawSql.first<{ n: number }>(
      "SELECT count(*) AS n FROM core_gift_card_code WHERE code_hash LIKE ?",
      `%${code.replaceAll("-", "").slice(0, 8)}%`,
    );
    expect(kept?.n).toBe(0);

    const friend = await h.buyer();
    expect(await add(code.toLowerCase().replaceAll("-", " "), friend.principal)).toMatchObject({
      amount: 5000,
    });
    expect(await h.credit(friend.principal.personId)).toMatchObject({
      balance: 5000,
      history: [{ words: "Added: gift card" }],
    });
    expect(await refusal(add(code, friend.principal))).toMatchObject(NOT_VALID);
  });

  it("two adding it at once: one gets it", async () => {
    const { code } = await sentCode();
    const [a, b] = await Promise.all([h.buyer(), h.buyer()]);
    const results = await Promise.allSettled([add(code, a.principal), add(code, b.principal)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const [x, y] = await Promise.all([
      h.credit(a.principal.personId),
      h.credit(b.principal.personId),
    ]);
    expect(x.balance + y.balance).toBe(5000);
  });

  it("credit can't buy one, and money given as credit can't become one", async () => {
    const buyer = await h.buyer();
    await h.give(buyer.principal.personId, 9000);
    const bought = await buy({}, buyer);
    const page = await run<CheckoutOut>(
      "order.checkout",
      { id: bought.orderId, returnUrl: RETURN },
      h.as(buyer.principal),
    );
    expect(page).toMatchObject({ credit: 0, amount: 5000 });
    expect(await refusal(run("order.useCredit", { id: bought.orderId }, h.staff()))).toMatchObject({
      details: { rule: "credit_not_here", reason: "gift_card" },
    });
  });
});

describe("its code", () => {
  it("one that is wrong, used, stopped or run out gets the same answer", async () => {
    const buyer = await h.buyer();
    const used = await sentCode();
    await add(used.code, buyer.principal);
    const refunded = await sentCode();
    await run(
      "order.refund",
      { id: refunded.bought.orderId, reason: "Changed their mind" },
      h.staff(h.admin),
    );
    const late = await sentCode();
    await rawSql.run(
      "UPDATE core_stored_value_lot SET expires_at = '2020-01-01T00:00:00.000Z' WHERE stored_value_id = (SELECT id FROM core_gift_card WHERE order_id = ?)",
      late.bought.orderId,
    );
    const answers = [];
    for (const code of ["ABCD-EFGH-JKMN-PQRS", "nonsense", used.code, refunded.code, late.code]) {
      const { code: kind, message, details } = await refusal(add(code, buyer.principal));
      answers.push(JSON.stringify({ kind, message, details }));
    }
    expect(new Set(answers).size).toBe(1);
    expect(answers[0]).toContain("gift_code_not_valid");
  });

  it("can be guessed 20 times, then that member is refused, the right code too", async () => {
    const { code } = await sentCode();
    const guesser = await h.buyer();
    // Every guess at one moment: they are counted in fixed quarter-hours (guesses.ts), and a count
    // that ran across the quarter on the real clock would start again.
    const moment = new Date();
    const limits = {
      read: memoryRateLimit(10_000),
      write: memoryRateLimit(10_000),
      asset: memoryRateLimit(10_000),
      shared: memoryRateLimit(10_000),
      caller: memoryRateLimit(10_000),
      codeSurge: memoryRateLimit(10_000),
    };
    const limited = (principal: Buyer["principal"]) =>
      outside(principal, {
        integrations: h.mail.runtime,
        publicLimits: limits,
        clientAddress: { key: "wifi", shared: false },
        clock: () => moment,
      });
    const attempt = (typed: string, principal = guesser.principal) =>
      run("giftCard.add", { code: typed }, limited(principal));
    for (let n = 0; n < 20; n += 1) {
      expect(await refusal(attempt(`ABCD-EFGH-JKMN-PQ${n + 10}`))).toMatchObject(NOT_VALID);
    }
    expect(await refusal(attempt(code))).toMatchObject({ code: "rate_limited" });
    const other = await h.buyer();
    expect(await attempt(code, other.principal)).toMatchObject({ amount: 5000 });
  });

  it("is never kept in the audit log or an approval", async () => {
    const buyer = await h.buyer();
    const { code } = await sentCode();
    await add(code, buyer.principal);
    const row = await rawSql.first<{ n: number }>(
      "SELECT (SELECT count(*) FROM core_audit WHERE CAST(input AS text) || coalesce(CAST(result AS text), '') LIKE ?) + (SELECT count(*) FROM core_pending_action WHERE CAST(input AS text) LIKE ?) AS n",
      `%${code}%`,
      `%${code}%`,
    );
    expect(Number(row?.n)).toBe(0);
  });

  it("a guest pays with it, sees the total drop first, and pays the rest by card", async () => {
    const { code } = await sentCode();
    const order = await h.order(80);
    const held = await run<OrderOut & { giftCard: number }>(
      "order.applyGiftCard",
      { id: order.id, token: order.token, code },
      h.as(PUBLIC),
    );
    expect(held).toMatchObject({ total: 8000, giftCard: 5000 });
    expect(
      await run("order.toPay", { id: order.id, token: order.token }, h.as(PUBLIC)),
    ).toMatchObject({ due: 8000, giftCard: 5000, credit: 0, card: 3000, takesGiftCard: true });
    // Kept for this order: the same code opens nothing on another meanwhile.
    const other = await h.order(80);
    expect(
      await refusal(
        run("order.applyGiftCard", { id: other.id, token: other.token, code }, h.as(PUBLIC)),
      ),
    ).toMatchObject(NOT_VALID);
    expect(await h.checkout(order, null)).toMatchObject({ credit: 5000, amount: 3000 });
    await h.payments.providerPays(order.id);
    expect(await h.order_(order.id)).toMatchObject({ state: "paid", paid: 8000 });
  });

  it("what is left stays on it, and taking it off an order puts it all back", async () => {
    const { code } = await sentCode();
    const apply = (order: OrderOut) =>
      run<{ giftCard: number }>(
        "order.applyGiftCard",
        { id: order.id, token: order.token, code },
        h.as(PUBLIC),
      );
    const first = await h.order(20);
    expect(await apply(first)).toMatchObject({ giftCard: 2000 });
    await run("order.removeGiftCard", { id: first.id, token: first.token }, h.as(PUBLIC));
    expect(await apply(first)).toMatchObject({ giftCard: 2000 });
    expect(await h.checkout(first, null)).toMatchObject({ credit: 2000, amount: 0 });
    expect(await h.order_(first.id)).toMatchObject({ state: "paid" });
    const second = await h.order(40);
    expect(await apply(second)).toMatchObject({ giftCard: 3000 });
    expect(await h.checkout(second, null)).toMatchObject({ credit: 3000, amount: 1000 });
  });

  const cardOf = async (orderId: string) =>
    (await run<{ items: { id: string; mail: string }[] }>("giftCard.list", { orderId }, h.staff()))
      .items[0] as { id: string; mail: string };
  const mailTo = (address: string) => h.mail.delivered.filter((m) => m.to.includes(address));

  it("staff send it again to the same address, which stops the code before", async () => {
    const { bought, code, toEmail } = await sentCode();
    const card = await cardOf(bought.orderId);
    expect(
      await run("giftCard.resend", { id: card.id, toEmail: toEmail.toUpperCase() }, h.staff()),
    ).toMatchObject({ newAddress: false });
    await send(Date.now() + 2000);
    const again = codeIn(mailTo(toEmail)[1]?.text ?? "");
    expect(again).not.toBe("");
    const buyer = await h.buyer();
    expect(await refusal(add(code, buyer.principal))).toMatchObject(NOT_VALID);
    expect(await add(again, buyer.principal)).toMatchObject({ amount: 5000 });
  });

  it("another address waits for an admin, and whoever asked can't approve it", async () => {
    const { bought, code } = await sentCode();
    const card = await cardOf(bought.orderId);
    const toEmail = `${unique("right")}@friends.example`;
    const waiting = await run("giftCard.resend", { id: card.id, toEmail }, h.staff()).catch(
      (error) => error,
    );
    expect(waiting).toBeInstanceOf(PendingApprovalError);
    const actionIds = [waiting.pending.actionId];
    expect(await refusal(run("approval.approve", { actionIds }, h.staff()))).toMatchObject({
      code: "forbidden",
    });
    await send(Date.now() + 2000);
    expect(mailTo(toEmail)).toHaveLength(0);
    await run("approval.approve", { actionIds }, h.staff(h.admin));
    await send(Date.now() + 3000);
    const again = codeIn(mailTo(toEmail)[0]?.text ?? "");
    const buyer = await h.buyer();
    expect(await refusal(add(code, buyer.principal))).toMatchObject(NOT_VALID);
    expect(await add(again, buyer.principal)).toMatchObject({ amount: 5000 });
    // The audit says it went elsewhere, not where.
    const row = await rawSql.first<{ input: string; result: string }>(
      "SELECT CAST(input AS text) AS input, CAST(result AS text) AS result FROM core_audit WHERE operation = 'giftCard.resend' AND outcome = 'ok' AND CAST(input AS text) LIKE ? ORDER BY at DESC",
      `%${card.id}%`,
    );
    expect(row?.result).toMatch(/"newAddress": ?true/);
    expect(row?.input).not.toContain(toEmail);
  });

  it("an address waiting for approval goes when the person it belongs to is erased", async () => {
    const { bought } = await sentCode();
    const card = await cardOf(bought.orderId);
    const toEmail = `${unique("gone")}@friends.example`;
    const person = await invoke(
      "person.create",
      { givenName: "Sam", emails: [{ email: toEmail }] } as never,
      context(h.admin),
    );
    const waiting = await run("giftCard.resend", { id: card.id, toEmail }, h.staff()).catch(
      (error) => error,
    );
    await invoke(
      "person.erase",
      { id: (person as { id: string }).id, confirm: true } as never,
      h.staff(h.admin),
    );
    const row = await rawSql.first<{ status: string; input: string }>(
      "SELECT status, CAST(input AS text) AS input FROM core_pending_action WHERE id = ?",
      waiting.pending.actionId,
    );
    expect(row).toMatchObject({ status: "rejected" });
    expect(row?.input).not.toContain(toEmail);
  });

  it("its email is the gift cards' own, and one that is not sent is never left waiting", async () => {
    const toEmail = `${unique("sam")}@friends.example`;
    const bought = await buy({ toEmail });
    await pay(bought);
    h.mail.modes.push("deny");
    await send();
    expect(h.mail.calls.at(-1)?.purpose).toBe("gift-cards");
    expect(await cardOf(bought.orderId)).toMatchObject({ mail: "failed" });
  });
});

describe("money back on one", () => {
  const refund = (id: string, amount?: number) =>
    run(
      "order.refund",
      { id, reason: "Changed their mind", ...(amount ? { amount } : {}) },
      h.staff(h.admin),
    );

  it("in full while nothing of it is used: it stops at once, before the money goes", async () => {
    const { bought, code } = await sentCode();
    expect(await refusal(refund(bought.orderId, 1000))).toMatchObject({
      details: { rule: "gift_card_whole" },
    });
    await refund(bought.orderId);
    expect(await refusal(add(code, (await h.buyer()).principal))).toMatchObject(NOT_VALID);
    await h.payments.providerRefunds(h.payments.gw.action);
    expect(await h.order_(bought.orderId)).toMatchObject({ state: "refunded" });
  });

  const requested = async (orderId: string) =>
    (
      await rawSql.first<{ id: string }>(
        "SELECT pending_action_id AS id FROM core_order_refund WHERE order_id = ?",
        orderId,
      )
    )?.id as string;

  it("turned down: the same code works again", async () => {
    const { bought, code } = await sentCode();
    const buyer = await h.buyer();
    await refund(bought.orderId);
    expect(await refusal(add(code, buyer.principal))).toMatchObject(NOT_VALID);
    const card = (
      await run<{ items: { id: string }[] }>(
        "giftCard.list",
        { orderId: bought.orderId },
        h.staff(),
      )
    ).items[0];
    expect(await refusal(run("giftCard.resend", { id: card?.id }, h.staff()))).toMatchObject({
      details: { rule: "gift_card_refunding" },
    });
    await run(
      "approval.reject",
      { actionIds: [await requested(bought.orderId)] },
      h.staff(h.admin),
    );
    expect(await add(code, buyer.principal)).toMatchObject({ amount: 5000 });
  });

  it("run out, or failed: the same code works again", async () => {
    for (const set of ["expires_at = '2020-01-01T00:00:00.000Z'", "status = 'failed'"]) {
      const { bought, code } = await sentCode();
      await refund(bought.orderId);
      await rawSql.run(
        `UPDATE core_pending_action SET ${set} WHERE id = ?`,
        await requested(bought.orderId),
      );
      expect(await add(code, (await h.buyer()).principal)).toMatchObject({ amount: 5000 });
    }
  });

  it("asked before its day: no email goes until the refund is turned down", async () => {
    const toEmail = `${unique("sam")}@friends.example`;
    const bought = await buy({ toEmail });
    await pay(bought);
    await refund(bought.orderId);
    await send();
    expect(h.mail.delivered.filter((m) => m.to.includes(toEmail))).toHaveLength(0);
    await run(
      "approval.reject",
      { actionIds: [await requested(bought.orderId)] },
      h.staff(h.admin),
    );
    await send();
    expect(h.mail.delivered.filter((m) => m.to.includes(toEmail))).toHaveLength(1);
  });

  it("asked as it is used: one of the two happens", async () => {
    for (let n = 0; n < 4; n += 1) {
      const { bought, code } = await sentCode();
      const buyer = await h.buyer();
      const [asked, used] = await Promise.allSettled([
        refund(bought.orderId),
        add(code, buyer.principal),
      ]);
      expect([asked.status, used.status].filter((s) => s === "fulfilled")).toHaveLength(1);
    }
  });

  it("not after it was used, and money returned at the provider anyway tells the admins", async () => {
    const { bought, code } = await sentCode();
    const friend = await h.buyer();
    await add(code, friend.principal);
    expect(await refusal(refund(bought.orderId))).toMatchObject({
      details: { rule: "gift_card_used" },
    });
    expect(await h.credit(friend.principal.personId)).toMatchObject({ balance: 5000 });
    const [paid] = await rawSql.all<{ payment_ref: string }>(
      "SELECT payment_ref FROM core_order_payment WHERE order_id = ?",
      bought.orderId,
    );
    await h.payments.deliver({
      kind: "refund",
      provider: "fake",
      eventId: `fevt_${unique("r")}`,
      orderId: bought.orderId,
      refundId: null,
      refundRef: `fre_${unique("f")}`,
      paymentRef: paid?.payment_ref ?? "",
      amount: 5000,
      currency: "AUD",
      occurredAt: new Date().toISOString(),
    } as never);
    const told = await rawSql.first<{ n: number }>(
      "SELECT count(*) AS n FROM core_notifications WHERE dedupe_key LIKE 'gift-card.refunded-used:%' AND CAST(link AS text) LIKE ?",
      `%${bought.orderId}%`,
    );
    expect(told?.n).toBeGreaterThan(0);
  });
});

describe("whose it is", () => {
  it("a parent adds a voucher to their child's credit; nobody adds to someone else's child", async () => {
    const parent = await h.buyer();
    const child = await invoke("person.create", { givenName: unique("Leo") }, context(h.admin));
    await run(
      "person.link.add",
      { guardianId: parent.principal.personId, dependantId: child.id },
      context(h.admin),
    );
    const { code } = await sentCode();
    const stranger = await h.buyer();
    expect(await refusal(add(code, stranger.principal, child.id))).toMatchObject({
      code: "not_found",
    });
    await add(code, parent.principal, child.id);
    // A paper voucher from the government is staff's to add, with why.
    await h.give(child.id, 20_000, { why: "Sports voucher 2026" });
    expect(await h.credit(child.id)).toMatchObject({ balance: 25_000 });
    const mine = await run<{ people: { personId: string; balance: number }[] }>(
      "credit.mine",
      {},
      h.as(parent.principal),
    );
    expect(mine.people.map((p) => p.balance)).toEqual([0, 25_000]);
  });

  it("erasing the buyer leaves the card working; erasing who it was for takes their name off", async () => {
    const buyer = await h.buyer();
    const friend = await h.buyer();
    const bought = await buy({ toEmail: friend.email, sendOn: dayFrom(5) }, buyer);
    await pay(bought, buyer);
    const card = () =>
      rawSql.first<Record<string, unknown>>(
        "SELECT * FROM core_gift_card WHERE order_id = ?",
        bought.orderId,
      );
    await invoke(
      "person.erase",
      { id: buyer.principal.personId, confirm: true } as never,
      h.staff(h.admin),
    );
    expect(await card()).toMatchObject({
      buyer_person_id: null,
      from_name: null,
      message: null,
      to_email: friend.email,
      state: "live",
      mail: "queued",
    });
    await invoke(
      "person.erase",
      { id: friend.principal.personId, confirm: true } as never,
      h.staff(h.admin),
    );
    expect(await card()).toMatchObject({ to_name: null, to_email: null, mail: "cancelled" });
    await send(Date.now() + 6 * DAY);
    expect(h.mail.delivered.some((m) => m.to.includes(friend.email))).toBe(false);
  });
});

describe("in the books", () => {
  it("one sold is money held, and a sale only when it is spent", async () => {
    const month = TODAY.slice(0, 7);
    const sold = async () => {
      const report = await run<{ rows: { type: string; sold?: number }[] }>(
        "finance.report",
        { report: "sales", month },
        h.staff(h.admin),
      );
      return report.rows.filter((r) => r.type === "day").reduce((n, r) => n + (r.sold ?? 0), 0);
    };
    const before = await sold();
    const { code } = await sentCode();
    expect(await sold()).toBe(before);
    const order = await h.order(50);
    await run("order.applyGiftCard", { id: order.id, token: order.token, code }, h.as(PUBLIC));
    await h.checkout(order, null);
    expect(await sold()).toBe(before + 5000);
  });
});
