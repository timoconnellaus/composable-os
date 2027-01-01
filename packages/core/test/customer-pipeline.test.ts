// Stage 22 step 3 (ADR 0402, ADR 0412): the customer and public principals in the pipeline.
// A call from outside the org is refused by every operation that does not list its audience,
// is never queued for review, is audited as actor `customer` or `public`, and gets none of what
// a staff call carries.

import { jsonColumn } from "@composable-os/db";
import { beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import {
  type ActingUser,
  type AutomationQueueMessage,
  coreOperations,
  createRegistry,
  defineOperation,
  evaluateOutsideGate,
  type InvocationContext,
  invokeByName,
  memoryRateLimit,
  type OutsideInvocationContext,
  openOperations,
  RISK_CLASSES,
  scopeOf,
} from "../src/index.ts";
import {
  type Customer,
  call,
  createCustomer,
  fixtureRegistry,
  installShop,
  ORDER,
  outside,
  PUBLIC,
} from "./customer-fixtures.ts";
import { rawSql } from "./database.ts";
import { context, createUser, db, setPreset } from "./helpers.ts";

let admin: ActingUser;
let a: Customer;

beforeAll(async () => {
  admin = await createUser("admin");
  await installShop();
  a = await createCustomer(admin, "A");
}, 60_000);

const count = async (sql: string, ...binds: unknown[]) =>
  (await rawSql.first<{ n: number }>(sql, ...binds))?.n ?? 0;

describe("default closed (criterion 1)", () => {
  it("every core operation refuses a customer and the public, before it reads the input", async () => {
    const audits = await count("SELECT count(*) AS n FROM core_audit");
    const answers = new Set<string>();
    // The operations the generated list opens to the caller's audience are left out, and only
    // those: every other core operation, including a `toolOnly` one called directly, refuses.
    const listed = openOperations(coreOperations).operations as {
      name: string;
      audiences: readonly string[];
      toolOnly?: boolean;
      deskOnly?: boolean;
    }[];
    const openTo = (kind: string) =>
      new Set(
        listed
          .filter((e) => e.audiences.includes(kind) && !e.toolOnly && !e.deskOnly)
          .map((e) => e.name),
      );
    // Stage 44 step 6 (ADR 0649): the desk origin's own calls, public but reached only from its
    // handler (`deskOnly`): any other public caller is refused them below, as a closed operation.
    expect(listed.filter((e) => e.deskOnly).map((e) => e.name)).toEqual([
      "desk.accept",
      "desk.claim",
      "desk.documents",
      "desk.finish",
      "desk.heartbeat",
      "desk.status",
      "device.claim",
      // Stage 39 step 4 (ADR 0753): the hand-over page's calls, on the same origin.
      "handover.accept",
      "handover.decline",
      "handover.open",
      "handover.show",
      // Stage 83 step 4 (ADR 1032): a TV's pairing, on the same origin at its /screen.
      "screen.pairPoll",
      "screen.pairStart",
    ]);
    expect([...openTo("customer")].sort()).toEqual([
      // ADR 1690: the address field's suggestions and the parts of a picked address, where a
      // customer types an address. Nothing of the business is read.
      "address.pick",
      "address.suggest",
      // Stage 167 (ADR 2270): what a class type or a room asks of an adult with a child, as the
      // business published it; who may be named only for the caller or their child.
      "ages.adults",
      // Stage 44 step 5 (ADR 0644 amended): the words of what a visitor is asked, no Person read.
      "agreement.guestVersions",
      // Stage 178 (ADR 2381): a guest reads and signs from the link staff emailed them, by its token.
      "agreement.link.sign",
      "agreement.link.view",
      // Stage 32b (ADR 0493): a customer's own pass or membership, its uses spent and left.
      "allowance.get",
      // Stage 32b review (ADR 0513): up to 50 of their own holders at once, as allowance.get.
      "allowance.list",
      // Stage 153 (ADR 2130): when they may take a place, and the limits they would pass.
      "capacity.entry",
      "capacity.get",
      // Stage 159 (ADRs 2193 and 2194): their chat with the business, and with who looks after them.
      "chat.get",
      "chat.markRead",
      "chat.mine",
      "chat.report",
      "chat.send",
      // Stage 30 step 5 (ADR 0675): the one-tap stop a stoppable email links to; turns off only.
      "contact.stop",
      // Stage 28 (ADR 0442): what the public reads of content, a customer reads too.
      "content.get",
      "content.list",
      "content.preview",
      // Stage 38 (ADR 0700): published words, searched as the public reads them.
      "content.search",
      // Stage 155 (ADR 2150): their own credit and their children's; gift cards (ADR 2152).
      "credit.mine",
      // Stage 34 step 4 (ADR 0693): whether a promo code applies to a basket; one answer for
      // every reason it does not.
      "discount.check",
      // Stage 170 (ADR 2302): the offers that apply by themselves, read before anyone buys.
      "discount.onSale",
      "friend.join",
      "friend.page",
      "friend.visit",
      "giftCard.add",
      "giftCard.buy",
      "giftCard.forSale",
      // Stage 183 (ADR 2433): a guest reads and signs by the link they were given.
      "guest.sign",
      "guest.view",
      // Stage 181 (ADR 2412): a guest's own page, by the link they were sent.
      "guest.visit",
      "guest.visit.code",
      "guest.visit.confirm",
      // Stage 35 step 8 (ADR 1640): an invoice read and paid by its link (or its quote's).
      "invoice.checkout",
      "invoice.view",
      // Stage 168 (ADRs 2283, 2286): a public location's own page, and what the records a caller
      // may read are at a location (a price, an age).
      "location.page",
      "location.shown",
      "location.values.at",
      // Stage 44 step 2 (ADR 0642): a customer's own agreements and their live dependants'.
      "me.agreements.accept",
      // ADR 1900: a child asks a parent, or the gym, and sees whether they were asked.
      "me.agreements.ask",
      "me.agreements.askBusiness",
      "me.agreements.asked",
      "me.agreements.due",
      "me.agreements.get",
      "me.agreements.list",
      "me.agreements.pdf",
      // Stage 48 step 4 (ADR 0711): what needs their attention, worked out in core.
      "me.attention",
      // Stage 144 (ADR 2040): their own date of birth, and their live dependants'.
      "me.birthDate.get",
      "me.birthDate.set",
      // Stage 53 step 7 (ADR 0803): their own birthday.
      "me.birthday.get",
      "me.birthday.set",
      // Stage 62 step 1 (ADR 0890): their own calendar link, made by them alone.
      "me.calendar",
      "me.calendarFeed.revoke",
      "me.calendarFeed.rotate",
      "me.calendarFeed.status",
      // Stage 178 (ADRs 2382, 2383): the caller's own photo answers and whom to call, and their child's.
      "me.care.update",
      "me.care.view",
      // Stage 51 step 3 (ADR 0783): their own check-in code (and their dependants'), and PIN.
      "me.code",
      // Stage 30 step 5 (ADR 0675): their own contact preferences and their live dependants'.
      "me.contact.choices",
      "me.contact.setChoices",
      "me.deleteAccount",
      // Stage 56 step 5 (ADR 1730): what the business shared with the caller, by the seam's rule.
      "me.documents.get",
      "me.documents.list",
      "me.door.code",
      "me.door.open",
      // Stage 48 (ADR 0712): changing their own sign-in address.
      "me.email.change",
      "me.email.confirm",
      // Stage 31a step 6 (ADR 0540): their own family, the children staff linked to them.
      "me.family",
      // Stage 163 (ADRs 2230 to 2234): a parent's own children, a child's own ask, a grown child's
      // own choice; each person named is a live dependant of the caller, or not found.
      "me.family.add",
      "me.family.askToSign",
      "me.family.keepParent",
      "me.family.remove",
      "me.family.sign",
      "me.family.signIn",
      "me.family.statement",
      "me.family.tooOldAnswer",
      "me.family.tooOldOptions",
      "me.family.view",
      "me.friends",
      "me.friends.link",
      "me.friends.use",
      "me.friends.visit",
      "me.get",
      // Getting in (stage 169, ADRs 2291 and 2292): may they come in now, and the door code.
      "me.getIn",
      "me.getIn.code",
      // Stage 181 (ADR 2410): who they bring, and bringing somebody.
      "me.guests",
      "me.guests.bring",
      "me.guests.cancel",
      "me.guests.check",
      "me.guests.link",
      // Stage 177 (ADR 2372): what a health form asks of the caller, or of a child they answer for,
      // and the letter they send. It never reads back what was answered.
      "me.health",
      "me.health.letterForm",
      "me.health.send",
      // Stage 168 (ADR 2282): their own home location, or that of someone they act for.
      "me.location.get",
      "me.location.set",
      // On hold (stage 146, ADR 2060): may they, or a live dependant, book now, from core tables.
      "me.may",
      // Stage 188 (ADR 2480): what the business told the caller has changed, from the host's own
      // rows for them; opening one is remembered on the caller's row alone.
      "me.notices.list",
      "me.notices.open",
      "me.perks",
      "me.perks.code",
      "me.phone.alerts",
      // Stage 30 step 3 (ADR 0673): checking one of their own numbers by a code sent to it.
      "me.phone.check",
      // Stage 148 (ADR 2080): alerts on the phone their own app is on.
      "me.phone.register",
      "me.phone.remove",
      "me.phone.startCheck",
      "me.pin.clear",
      "me.pin.set",
      // Stage 48 step 5 (ADR 0710): which sections of My account they have.
      "me.portal",
      // Stage 170 (ADR 2301): the caller's own postcode and proofs are core tables.
      "me.postcode.get",
      "me.postcode.set",
      "me.proof.list",
      "me.proof.send",
      "me.rewards",
      "me.rewards.seen",
      "me.sessions.list",
      "me.sessions.revoke",
      "me.signOut",
      "me.update",
      // Stage 180 (ADR 2400): their own warnings and a child's, and their side of one.
      "me.warning.answer",
      "me.warnings",
      // Stage 42 (ADR 0476): a token for a video a record they may read shows them.
      "media.play",
      // Stage 28 (ADR 0444): a picture published content shows.
      "media.serve",
      "my.get",
      // Stage 154 (ADR 2141): what they are given for their own record (a class's online link).
      "my.given",
      "my.list",
      // Stage 157 (ADR 2170): what something needs, and whether they or their child have it.
      "needs.check",
      // Stage 145 (ADR 2050): when the business is open and staffed.
      "openingHours.now",
      // Stage 34 step 4 (ADR 0693): a promo code on their own pending order, and off it.
      "order.applyCode",
      "order.applyGiftCard",
      // Stage 25 (ADR 0428): a customer starts, reads and cancels their own orders.
      "order.cancel",
      "order.chargeSavedCard",
      "order.checkout",
      // Stage 37 step 3 (ADRs 0682, 0683): a buyer's own delivery address, and a basket's quote.
      "order.delivery.get",
      "order.get",
      // Stage 183 (ADR 2433): who is coming on the caller's own order, and a guest's link.
      "order.guestLink",
      "order.inApp",
      "order.inAppState",
      "order.letGo",
      "order.payInApp",
      "order.people",
      // Stage 183 (ADR 2430): what everybody pays, and what members pay, for a list on sale.
      "order.prices",
      // Stage 183 (ADR 2434): the caller gives up a place they booked.
      "order.pullOut",
      "order.pullOutQuote",
      "order.quote",
      "order.removeCode",
      "order.removeGiftCard",
      "order.start",
      "order.startInApp",
      // Stage 155 (ADR 2151): what a checkout would charge, before it opens.
      "order.toPay",
      "order.view",
      // Stage 144 (ADR 2041): which plans and classes fit the caller, or a live dependant.
      // Stage 160 (ADR 2201): what they owe and their next payments, themselves only.
      "owing.get",
      "person.agesFit",
      // Stage 170 (ADR 2300): which plans, prices and offers are for the caller.
      "person.whoFits",
      // Stage 150 (ADR 2100): a member's own photos and private files, and those they may see.
      "photo.checkUpload",
      "photo.delete",
      "photo.open",
      "photo.profile.get",
      "photo.profile.remove",
      "photo.serve",
      "photo.takeDown",
      "photo.upload",
      // Stage 35 step 6 (ADR 0736): the quote's customer accepts or declines it by its link.
      "quote.accept",
      "quote.decline",
      // Stage 35 step 8 (ADR 1640): the quote read by its link, without an account.
      "quote.view",
      // Stage 175 (ADR 2351): a certificate, only of a record the caller may read by the seam.
      "record.certificate",
      // Stage 166 (ADR 2260): whether one of theirs may have a class every week.
      "repeat.may",
      // Stage 176 (ADR 2362): a crisis line of the business's country, public already.
      "settings.helpLine",
      // Stage 141 (ADR 0402, amended 2026-12-25): whether the business's phone app is light or dark.
      "settings.memberApp",
      // Stage 100 (ADR 0402, amended 2026-12-22): the organisation's time zone alone, its day.
      "settings.timezone",
      // Stage 163 (ADR 2232): a parent reads and signs by the link a child had emailed to them.
      "signing.sign",
      "signing.view",
      // Stage 37 step 1 (ADR 0680): whether a thing in stock can be bought, by its `show`.
      "stock.get",
      // Stage 32a (ADR 0485): a payer starts, reads, cancels and resumes their own
      // subscriptions, and opens the provider's portal for their card.
      "subscription.cancel",
      // Stage 32b (ADR 0530): a member changes their own plan, an upgrade applied once paid.
      "subscription.change",
      // Stage 44 step 7 (ADR 0647): a payer ends their own in its cooling-off period, and asks
      // whether they may.
      "subscription.coolOff",
      "subscription.coolingOff",
      "subscription.get",
      "subscription.inAppState",
      "subscription.leaving",
      "subscription.list",
      // Stage 32a step 4 (ADR 0491): a customer's own continuation offers.
      "subscription.offer.mine",
      // Stage 162 (ADR 2221): a member pauses their own inside the rules they agreed to.
      "subscription.pause",
      "subscription.pauseAsk",
      "subscription.pauseUntil",
      "subscription.pausing",
      // ADR 1750: a payer reads their own paid periods and a failing payment.
      "subscription.payments",
      "subscription.portal",
      // Stage 151 (ADR 2111): what a plan costs at a price the caller may buy, before they do.
      "subscription.quote",
      "subscription.resume",
      "subscription.start",
      // Stage 165 (ADR 2250): a waiter's own yes or no to a place that came free.
      "subscription.startInApp",
      "subscription.unpause",
      "waitlist.answer",
      // Stage 31a step 5 (ADR 0520): a waiter's own place in the queue.
      "waitlist.position",
      // Stage 179 (ADR 2392): numbers the business states in its own words (free cancel time).
      "wording.numbers",
    ]);
    // Stage 25: a guest starts, opens and pays an order. Stage 26: places left (ADR 0433).
    expect([...openTo("public")].sort()).toEqual([
      // ADR 1690: the same two for a visitor, on a public form or the shop checkout.
      "address.pick",
      "address.suggest",
      // Stage 167 (ADR 2270): what a class type or a room asks of an adult with a child, as the
      // business published it. A visitor may name nobody and is told no names.
      "ages.adults",
      // Stage 44 step 5 (ADR 0644 amended): the words of what a visitor is asked to agree to.
      "agreement.guestVersions",
      // Stage 178 (ADR 2381): a guest reads and signs from the link staff emailed them, by its token.
      "agreement.link.sign",
      "agreement.link.view",
      // Stage 153 (ADR 2130): when a place may be taken by someone holding nothing.
      "capacity.entry",
      "capacity.get",
      // Stage 30 step 5 (ADR 0675): the one-tap stop, by the token the host signed.
      "contact.stop",
      // Stage 28 (ADR 0442): published content by slug, and a preview link's working copy.
      "content.get",
      "content.list",
      "content.preview",
      // Stage 38 (ADR 0700): published words, searched as the public reads them.
      "content.search",
      // Stage 34 step 4 (ADR 0693): a promo code checked against a basket, and put on or taken
      // off a guest's pending order by its token.
      "discount.check",
      // Stage 170 (ADR 2302): the offers that apply by themselves, read before anyone buys.
      "discount.onSale",
      "friend.join",
      "friend.page",
      "friend.visit",
      // Stage 155 (ADR 2152): a guest buys a gift card, and uses one by its code.
      "giftCard.buy",
      "giftCard.forSale",
      // Stage 183 (ADR 2433): a guest reads and signs by the link they were given.
      "guest.sign",
      "guest.view",
      // Stage 181 (ADR 2412): a guest's own page, by the link they were sent.
      "guest.visit",
      "guest.visit.code",
      "guest.visit.confirm",
      // Stage 35 step 8 (ADR 1640): an invoice read and paid by its link (or its quote's).
      "invoice.checkout",
      "invoice.view",
      // Stage 168 (ADRs 2283, 2286): a public location's own page, and what the records a caller
      // may read are at a location (a price, an age).
      "location.page",
      "location.shown",
      "location.values.at",
      "media.play",
      "media.serve",
      // Stage 157 (ADR 2170): what a class, a plan or a pass needs, in words, and nobody's levels.
      "needs.check",
      // Stage 145 (ADR 2050): the website says the opening hours.
      "openingHours.now",
      "order.applyCode",
      "order.applyGiftCard",
      "order.checkout",
      // Stage 37 step 3: a guest's delivery by the order's token (ADR 0682), a basket's quote
      // (ADR 0683).
      "order.delivery.get",
      // Stage 183 (ADR 2430): what everybody pays, and what members pay, for a list on sale.
      "order.prices",
      "order.quote",
      "order.removeCode",
      "order.removeGiftCard",
      "order.start",
      // Stage 155 (ADR 2151): what a checkout would charge, before it opens.
      "order.toPay",
      "order.view",
      // Stage 170 (ADR 2300): what a price asks for, for a visitor who is nobody proved.
      "person.whoFits",
      // Stage 35 step 6 (ADR 0736): a quote's link, without an account.
      "quote.accept",
      "quote.decline",
      // Stage 35 step 8 (ADR 1640): the quote read by its link, without an account.
      "quote.view",
      // Stage 163 (ADR 2232): a parent signs by an emailed link, without an account.
      "signing.sign",
      "signing.view",
      "stock.get",
      // Stage 32a (ADR 0485): a guest subscribes on the provider's page.
      "subscription.quote",
      "subscription.start",
      // Stage 179 (ADR 2392): numbers the business states in its own words (free cancel time).
      "wording.numbers",
    ]);
    for (const principal of [a.principal, PUBLIC]) {
      const open = openTo(principal.kind);
      for (const op of coreOperations) {
        if (open.has(op.name)) continue;
        // Input no operation accepts: validation would say `invalid_input` if it ran.
        const outcome = await invokeByName(op.name, 42, outside(principal)).then(
          () => "returned",
          (error: { code?: string; message?: string }) =>
            `${error.code}: ${error.message?.replace(op.name, "<name>")}`,
        );
        answers.add(outcome);
      }
    }
    expect(coreOperations.length).toBeGreaterThan(250);
    // One answer for all of them: the one a name that is not registered gets.
    expect([...answers]).toEqual(['unknown_operation: No operation named "<name>"']);
    const unknown = await call("nothing.atAll", 42, outside(a.principal));
    expect(unknown).toEqual({
      ok: false,
      error: { code: "unknown_operation", message: 'No operation named "nothing.atAll"' },
    });
    expect(await count("SELECT count(*) AS n FROM core_audit")).toBe(audits);
  });

  it("each audience calls only what lists it", async () => {
    const who = async (ctx: InvocationContext | OutsideInvocationContext) =>
      call("fixture.whoAmI", {}, ctx);
    expect(await who(context(admin))).toEqual({ ok: true, value: { kind: "staff" } });
    expect(await who(outside(a.principal))).toEqual({ ok: true, value: { kind: "customer" } });
    expect(await who(outside(PUBLIC))).toEqual({ ok: true, value: { kind: "public" } });

    const closed = { ok: false, error: { code: "unknown_operation" } };
    expect(await call("fixture.myList", { object: ORDER }, context(admin))).toMatchObject(closed);
    expect(await call("fixture.myList", { object: ORDER }, outside(PUBLIC))).toMatchObject(closed);
    expect(await call("fixture.publicPeek", { object: ORDER }, outside(a.principal))).toMatchObject(
      closed,
    );
    expect(await call("fixture.publicPeek", { object: ORDER }, context(admin))).toMatchObject(
      closed,
    );
  });
});

describe("the principal", () => {
  it("is what the adapter passed, and nothing in a context can be both staff and a principal", async () => {
    const both = { ...context(admin), principal: a.principal } as unknown as InvocationContext;
    expect(await call("fixture.whoAmI", {}, both)).toMatchObject({
      ok: false,
      error: { code: "internal" },
    });
    // Not as staff either: person.list would have answered a staff call.
    expect(await call("person.list", {}, both)).toMatchObject({
      ok: false,
      error: { code: "internal" },
    });
  });

  it("refuses a principal of a kind it does not know, or one that is not whole", async () => {
    for (const principal of [
      { kind: "staff", userId: admin.id, role: "admin" },
      { kind: "customer" },
      { kind: "customer", customerId: "cus_1", personId: "" },
      { kind: "customer", customerId: "cus_1", personId: "per_1' OR 1=1" },
      { kind: "admin" },
      "customer",
      {},
    ]) {
      const ctx = { principal, db } as unknown as OutsideInvocationContext;
      for (const name of ["fixture.whoAmI", "person.list", "fixture.myList"]) {
        expect(await call(name, { object: ORDER }, ctx), JSON.stringify(principal)).toMatchObject({
          ok: false,
          error: { code: "internal" },
        });
      }
    }
  });

  it("a scope is computed from the principal alone", () => {
    const order = { name: ORDER } as Parameters<typeof scopeOf>[1];
    expect(scopeOf({ kind: "staff", userId: admin.id, role: "viewer" }, order).kind).toBe("all");
    expect(scopeOf(a.principal, order)).toMatchObject({
      kind: "customer",
      personId: a.principal.personId,
      column: "buyer",
      columns: ["id", "title", "status", "total", "note"],
    });
    expect(scopeOf(PUBLIC, order).kind).toBe("none");
    expect(scopeOf({ kind: "robot" } as never, order).kind).toBe("none");
  });

  it("a handler gets no staff user, actor or pipeline on a customer's call", async () => {
    expect(await call("fixture.staffHabit", {}, outside(a.principal))).toEqual({
      ok: false,
      error: { code: "internal", message: "Internal error" },
    });
  });
});

describe("the gate allows or refuses, and never queues", () => {
  it("allows reads and writes and nothing else, whatever the preset", () => {
    for (const risk of RISK_CLASSES) {
      expect(evaluateOutsideGate(risk)).toBe(risk === "read" || risk === "write" ? "auto" : "deny");
    }
    // A floor that asks for review is about calls that can wait: it does not apply here.
    expect(evaluateOutsideGate("write", { "*": { write: "review" } })).toBe("auto");
    expect(evaluateOutsideGate("write", { "*": { "*": "review" } })).toBe("auto");
    expect(evaluateOutsideGate("write", { "*": { write: { autoUpTo: 0, above: "review" } } })).toBe(
      "auto",
    );
    // A floor that denies still denies.
    expect(evaluateOutsideGate("write", { "*": { write: "deny" } })).toBe("deny");
    expect(evaluateOutsideGate("read", { "*": { "*": "deny" } })).toBe("deny");
    expect(evaluateOutsideGate("read", { "*": { write: "deny" } })).toBe("auto");
    expect(
      evaluateOutsideGate("write", { mcp: { write: "deny" }, "*": { destructive: "deny" } }),
    ).toBe("auto");
  });

  it("a customer's write applies under the cautious preset, with nothing queued", async () => {
    await setPreset("cautious");
    try {
      const pending = await count("SELECT count(*) AS n FROM core_pending_action");
      const id = a.records[ORDER]?.[0] as string;
      const done = await call(
        "fixture.myUpdate",
        { object: ORDER, id, values: { note: "under cautious" } },
        outside(a.principal),
      );
      expect(done).toMatchObject({ ok: true, value: { values: { note: "under cautious" } } });
      expect(await count("SELECT count(*) AS n FROM core_pending_action")).toBe(pending);
    } finally {
      await setPreset("balanced");
    }
  });

  it("a floor that asks for review does not apply: the write lands and nothing is queued", async () => {
    const id = a.records[ORDER]?.[0] as string;
    const pending = await count("SELECT count(*) AS n FROM core_pending_action");
    const done = await call(
      "fixture.myUpdate",
      { object: ORDER, id, values: { note: "under a review floor" } },
      outside(a.principal, { floor: { "*": { write: "review" } } }),
    );
    expect(done).toMatchObject({ ok: true, value: { values: { note: "under a review floor" } } });
    expect(await count("SELECT count(*) AS n FROM core_pending_action")).toBe(pending);
  });

  it("a floor that denies refuses the write, and that is audited", async () => {
    const id = a.records[ORDER]?.[0] as string;
    const refused = await call(
      "fixture.myUpdate",
      { object: ORDER, id, values: { note: "under a deny floor" } },
      outside(a.principal, { floor: { "*": { write: "deny" } } }),
    );
    expect(refused).toEqual({
      ok: false,
      error: { code: "denied", message: "fixture.myUpdate is not available" },
    });
    const row = await rawSql.first(
      "SELECT actor, user_id, gate_decision, outcome FROM core_audit WHERE operation = 'fixture.myUpdate' AND outcome = 'denied' AND user_id = ?",
      a.principal.customerId,
    );
    expect(row).toEqual({
      actor: "customer",
      user_id: a.principal.customerId,
      gate_decision: "deny",
      outcome: "denied",
    });
  });
});

describe("audit", () => {
  it("a customer's write is audited as actor customer with the account's id and a field diff", async () => {
    const id = a.records[ORDER]?.[1] as string;
    await call(
      "fixture.myUpdate",
      { object: ORDER, id, values: { note: "audited" } },
      outside(a.principal, { clock: () => new Date("2026-11-20T10:00:00.000Z") }),
    );
    const row = await rawSql.first<Record<string, string>>(
      `SELECT a.actor, a.user_id, a.risk, a.origin, a.gate_decision, a.outcome, a.at, c.object_type, c.action, c.diff
       FROM core_audit a JOIN core_audit_changes c ON c.audit_id = a.id
       WHERE c.record_id = ? AND a.actor = 'customer'`,
      id,
    );
    expect({ ...row, origin: jsonColumn(row?.origin) }).toMatchObject({
      actor: "customer",
      user_id: a.principal.customerId,
      risk: "write",
      origin: { surface: "client" },
      gate_decision: "auto",
      outcome: "ok",
      at: "2026-11-20T10:00:00.000Z",
      object_type: ORDER,
      action: "update",
    });
    expect(jsonColumn(row?.diff ?? "{}")).toEqual({
      // The second order's note: the fixture numbers them 1 and 2.
      note: { before: String(a.values[ORDER]?.note).replace(/1$/, "2"), after: "audited" },
    });
  });

  it("reads are counted per account and operation, not audited row by row", async () => {
    const audits = await count("SELECT count(*) AS n FROM core_audit");
    const at = () => new Date("2026-11-20T11:30:00.000Z");
    for (let i = 0; i < 3; i += 1) {
      await call("fixture.myList", { object: ORDER }, outside(a.principal, { clock: at }));
    }
    await call("fixture.whoAmI", {}, outside(PUBLIC, { clock: at }));
    expect(await count("SELECT count(*) AS n FROM core_audit")).toBe(audits);
    const results = await rawSql.all(
      "SELECT actor, user_id, operation, count FROM core_audit_read_counts WHERE hour = '2026-11-20T11:00:00.000Z' ORDER BY actor",
    );
    expect(results).toEqual([
      { actor: "customer", user_id: a.principal.customerId, operation: "fixture.myList", count: 3 },
      { actor: "public", user_id: "", operation: "fixture.whoAmI", count: 1 },
    ]);
  });

  it("a read that fails writes nothing; a write that fails is audited with what the caller was told", async () => {
    const audits = await count("SELECT count(*) AS n FROM core_audit");
    await call(
      "fixture.myGet",
      { object: ORDER, id: "rec_01NOTTHERE0000000000000000" },
      outside(a.principal),
    );
    await call("fixture.myList", { object: "nope.nope" }, outside(PUBLIC));
    expect(await count("SELECT count(*) AS n FROM core_audit")).toBe(audits);

    const id = "rec_01NOTTHERE0000000000000000";
    await call(
      "fixture.myUpdate",
      { object: ORDER, id, values: { note: "x" } },
      outside(a.principal),
    );
    const row = await rawSql.first<{ actor: string; outcome: string; error: string }>(
      "SELECT actor, outcome, error FROM core_audit WHERE operation = 'fixture.myUpdate' AND outcome = 'error' ORDER BY at DESC LIMIT 1",
    );
    expect(row).toMatchObject({ actor: "customer", outcome: "error" });
    expect(jsonColumn(row?.error ?? "{}")).toMatchObject({ code: "not_found" });
    expect(
      await count("SELECT count(*) AS n FROM core_audit_changes WHERE record_id = ?", id),
    ).toBe(0);
  });
});

describe("events", () => {
  it("a customer's change becomes a record event that says a customer made it", async () => {
    const sent: AutomationQueueMessage[] = [];
    const id = a.records[ORDER]?.[0] as string;
    const done = await call(
      "fixture.myUpdate",
      { object: ORDER, id, values: { note: "with events" } },
      outside(a.principal, {
        events: { statements: () => [], committed: (messages) => void sent.push(...messages) },
      }),
    );
    expect(done.ok, JSON.stringify(done)).toBe(true);
    expect(sent).toHaveLength(1);
    expect(JSON.stringify(sent[0])).toContain('"actor":"customer"');
    expect(JSON.stringify(sent[0])).toContain(a.principal.customerId);
  });
});

describe("the closed handler context (ADR 0413)", () => {
  it("the generated list shows which open operations keep the raw database", () => {
    const listed = openOperations(fixtureRegistry.list()).operations;
    expect(listed.filter((op) => op.hostInternal).map((op) => op.name)).toEqual([
      // Stage 42 (ADR 0478): it reads the sources of access (a student's enrolments).
      "access.check",
      // ADR 1690: the day's count of lookups, in the business's own core table.
      "address.pick",
      "address.suggest",
      // Stage 167 (ADR 2270): the business's age settings and a child's linked adults, first names
      // only, once the caller is the child, their parent or staff who see them.
      "ages.adults",
      // Stage 44 step 5 (ADR 0644 amended): the versions a guest may be asked, from core tables.
      "agreement.guestVersions",
      // Stage 178 (ADR 2381): a guest reads and signs from the link staff emailed them, by its token.
      "agreement.link.sign",
      "agreement.link.view",
      // Stage 32b (ADR 0493): it reads a holder's counters once the seam shows the holder.
      "allowance.get",
      // Stage 32b review (ADR 0513): allowance.get for up to 50 of a customer's own holders at once.
      "allowance.list",
      // Stage 182 (ADR 2422): the make-up of a booking the seam showed them first.
      "allowance.makeUp",
      // Stage 152 (ADR 2122): the counters of what a person holds, before a booking is made; the
      // person is the caller or their child, and the seam decides which holders are shown.
      "allowance.options",
      // Stage 179 (ADR 2390): what the caller, or their child, said last time and the plans they
      // hold that make a thing free, for a record the seam shows them.
      "bring.options",
      // Stage 159 (ADRs 2193 and 2194): a person's own chats, each asked again who may read it; and
      // how a group's chats stand, for a pack's tool.
      "chat.get",
      "chat.markRead",
      "chat.mine",
      "chat.report",
      "chat.send",
      "circle.chats",
      // Stage 149 (ADR 2090): plans, the child mark and replies nobody lists.
      "circle.going",
      "circle.pictures",
      "circle.replies",
      "circle.standing",
      // Stage 30 step 5 (ADR 0675): the consent register is a core table, written for the Person
      // the token names only.
      "contact.stop",
      // Stage 28 (ADR 0442): they read redirects, preview links and the cache's generation.
      "content.get",
      "content.list",
      "content.preview",
      // Stage 38 (ADR 0700): published words, searched as the public reads them.
      "content.search",
      // Stage 155 (ADRs 2150, 2152): the ledger of credit and gift cards is core tables, read for
      // the caller, a child they act for, the order they name or the code they typed only.
      "credit.mine",
      // Stage 44 step 6 (ADR 0649): the desk origin's calls keep the database: an enrolled
      // device, a desk session and its acceptances are core tables, read for the request's own
      // credential and token only.
      "desk.accept",
      "desk.claim",
      "desk.documents",
      "desk.finish",
      "desk.heartbeat",
      "desk.status",
      "device.claim",
      // Stage 34 step 4 (ADR 0693): it prices a basket as the host prices an order (discount
      // records and their uses read org-wide).
      "discount.check",
      // Stage 170 (ADR 2302): the offers that apply by themselves, read before anyone buys.
      "discount.onSale",
      // Stage 143 (ADR 2031): one row of core_extension_settings, the calling pack's own.
      "extensionSettings.mine",
      "fixture.bookkeeping",
      "friend.join",
      "friend.page",
      "friend.visit",
      "giftCard.add",
      "giftCard.buy",
      "giftCard.forSale",
      // Stage 183 (ADR 2433): a guest reads and signs by the link they were given.
      "guest.sign",
      "guest.view",
      // Stage 181 (ADR 2412): a guest's own page, by the link they were sent.
      "guest.visit",
      "guest.visit.code",
      "guest.visit.confirm",
      // Stage 39 step 4 (ADR 0753): the hand-over page's calls keep the database: a hand-over and
      // a record's acceptance are core tables, read for the request's own cookie only, and the
      // record's facts are the host's own change.
      "handover.accept",
      "handover.decline",
      "handover.open",
      "handover.show",
      // Stage 29 step 2 (ADR 0720): the door reads a form past the caller's scope and makes the
      // submission, the Person and a destination as the host's own change.
      // Stage 187 (ADRs 2470, 2476): the forms in Account, the free classes, and one booked.
      "intake.account",
      "intake.firstBook",
      "intake.firstOpen",
      "intake.open",
      "intake.submit",
      // Stage 35 step 8 (ADR 1640): an invoice read and paid by its link (or its quote's).
      "invoice.checkout",
      "invoice.view",
      // Stage 185 (ADR 2453): what is free to hire, among records the caller may not read one by one.
      "lend.options",
      // Stage 168 (ADRs 2283, 2286): a public location's own page, and what the records a caller
      // may read are at a location (a price, an age).
      "location.page",
      "location.shown",
      "location.values.at",
      // Stage 44 step 2 (ADR 0642): acceptances are core tables, not records: the host reads and
      // writes them for the caller's own Person and live dependants only.
      "me.agreements.accept",
      // ADR 1900: the host reads the caller's guardians and queues its own email to them.
      "me.agreements.ask",
      "me.agreements.askBusiness",
      "me.agreements.asked",
      "me.agreements.due",
      "me.agreements.get",
      "me.agreements.list",
      "me.agreements.pdf",
      // Stage 48 step 4 (ADR 0711): it reads the host's subscription, order and allowance rows.
      "me.attention",
      // Stage 144 (ADR 2040): a date of birth is a core table: the caller's own or a dependant's.
      "me.birthDate.get",
      "me.birthDate.set",
      // Stage 53 step 7 (ADR 0803): a birthday is in no view the seam reads; the caller's own.
      "me.birthday.get",
      "me.birthday.set",
      // Stage 62 step 1 (ADR 0890): the calendar link is a core table, the caller's own account's.
      "me.calendar",
      "me.calendarFeed.revoke",
      "me.calendarFeed.rotate",
      "me.calendarFeed.status",
      // Stage 178 (ADRs 2382, 2383): the caller's own photo answers and whom to call, and their child's.
      "me.care.update",
      "me.care.view",
      // Stage 51 step 3 (ADR 0783): codes and PINs are core tables, for the caller's own sign-in.
      "me.code",
      // Stage 30 step 5 (ADR 0675): the consent register is a core table: the caller's own and
      // their live dependants' choices only.
      "me.contact.choices",
      "me.contact.setChoices",
      "me.deleteAccount",
      // Stage 56 step 5 (ADR 1730): what the business shared with the caller, by the seam's rule.
      "me.documents.get",
      "me.documents.list",
      "me.door.code",
      "me.door.open",
      // Stage 48 (ADR 0712): the account's address change, its sessions and the Person's emails.
      "me.email.change",
      "me.email.confirm",
      // Stage 163: requests, signatures and birthdays are core tables: the caller's own family only.
      "me.family.add",
      "me.family.askToSign",
      "me.family.keepParent",
      "me.family.remove",
      "me.family.sign",
      "me.family.signIn",
      "me.family.statement",
      "me.family.tooOldAnswer",
      "me.family.tooOldOptions",
      "me.family.view",
      "me.friends",
      "me.friends.link",
      "me.friends.use",
      "me.friends.visit",
      // Getting in (stage 169, ADR 2291): the caller's own holds, plans, documents and debts, from
      // core tables, and the door's code, which only this operation opens.
      "me.getIn",
      "me.getIn.code",
      // Stage 181 (ADR 2410): who they bring, and bringing somebody.
      "me.guests",
      "me.guests.bring",
      "me.guests.cancel",
      "me.guests.check",
      "me.guests.link",
      // Stage 177 (ADR 2372): the checks have no records behind them for the seam to filter, so each
      // reads by whom the caller acts for (health/checks.ts).
      "me.health",
      "me.health.letterForm",
      "me.health.send",
      // Stage 168 (ADR 2282): a home location is a core table, read and written for the caller,
      // or someone they act for, only.
      "me.location.get",
      "me.location.set",
      // On hold (stage 146, ADR 2060): may they, or a live dependant, book now, from core tables.
      "me.may",
      // Stage 188 (ADR 2480): what the business told the caller has changed, from the host's own
      // rows for them; opening one is remembered on the caller's row alone.
      "me.notices.list",
      "me.notices.open",
      "me.perks",
      "me.perks.code",
      "me.phone.alerts",
      // Stage 30 step 3 (ADR 0673): the check's own rows, and the code sent after the commit.
      "me.phone.check",
      // Stage 148 (ADR 2080): alerts on the phone their own app is on.
      "me.phone.register",
      "me.phone.remove",
      "me.phone.startCheck",
      "me.pin.clear",
      "me.pin.set",
      // Stage 48 step 5 (ADR 0710): it reads the installed packs' declarations and the
      // subscriptions the caller pays; their records only through the seam.
      "me.portal",
      // Stage 170 (ADR 2301): the caller's own postcode and proofs are core tables.
      "me.postcode.get",
      "me.postcode.set",
      "me.proof.list",
      "me.proof.send",
      "me.rewards",
      "me.rewards.seen",
      "me.sessions.list",
      "me.sessions.revoke",
      "me.signOut",
      "me.warning.answer",
      "me.warnings",
      // Stage 42 (ADR 0476) and stage 28 (ADR 0444): they read which records show an item.
      "media.play",
      "media.serve",
      // Stage 164 (ADR 2240): the free ones and the misses are counted from core tables, for the
      // caller, or a child they act for, only.
      "misses.mine",
      "misses.preview",
      // What cancelling a one to one would cost, before it is booked (stage 174).
      "misses.terms",
      // Stage 157 (ADR 2170): what something needs, and whether they or their child have it.
      "needs.check",
      // Stage 145 (ADR 2050): the hours and the closed dates; rooms go through the seam.
      "openingHours.now",
      // Stage 34 step 4 (ADR 0693): the host reprices the caller's own pending order with a code.
      "order.applyCode",
      "order.applyGiftCard",
      // Stage 25 (ADR 0428): the host itself starts and changes an order for the caller.
      "order.cancel",
      "order.chargeSavedCard",
      "order.checkout",
      // Stage 37 step 3 (ADRs 0682, 0683): the delivery's core table, and a quote priced as the
      // host prices an order (records read org-wide, the stock counters).
      "order.delivery.get",
      // Stage 183 (ADR 2433): who is coming on the caller's own order, and a guest's link.
      "order.guestLink",
      "order.inApp",
      "order.inAppState",
      "order.letGo",
      "order.onPlan",
      "order.payInApp",
      "order.people",
      // Stage 183 (ADR 2430): what everybody pays, and what members pay, for a list on sale.
      "order.prices",
      // Stage 183 (ADR 2434): the caller gives up a place they booked.
      "order.pullOut",
      "order.pullOutQuote",
      "order.quote",
      "order.removeCode",
      "order.removeGiftCard",
      "order.start",
      // Stage 31a step 8 (ADR 0560): the host makes a drop-in booking held with its order.
      "order.startHeld",
      "order.startInApp",
      // Stage 187 (ADR 2471): what costs nothing, given to its holder as the host's own write.
      "order.takeFree",
      // Stage 155 (ADR 2151): what a checkout would charge, before it opens.
      "order.toPay",
      "order.view",
      // Stage 144 (ADR 2041): which plans and classes fit the caller, or a live dependant.
      // Stage 160 (ADR 2201): amounts waiting for a payment, read for the caller's own Person.
      "owing.get",
      "person.agesFit",
      // Stage 170 (ADR 2300): which plans, prices and offers are for the caller.
      "person.whoFits",
      // Stage 150 (ADR 2100): members' files are core tables; each is judged by the record it is on, through the seam.
      "photo.checkUpload",
      "photo.delete",
      "photo.open",
      "photo.profile.get",
      "photo.profile.remove",
      "photo.serve",
      "photo.takeDown",
      "photo.upload",
      // Stage 43 step 3 (ADR 0581): a practitioner's own account row, read by the principal's id.
      "practitioner.me",
      // Stage 35 step 6 (ADR 0736): the quote read by its token's hash, its acceptance and deposit
      // invoice written by the host (the bill-to read org-wide).
      "quote.accept",
      "quote.decline",
      // Stage 35 step 8 (ADR 1640): the quote read by its link, without an account.
      "quote.view",
      // Stage 172 (ADR 2320): whether the caller is an adult to keep a private record for.
      "record.adultMayKeep",
      // Stage 175 (ADR 2351): a certificate, only of a record the caller may read by the seam.
      "record.certificate",
      // Stage 166 (ADR 2260): whether one of theirs may have a class every week.
      "repeat.may",
      // Stage 158 (ADR 2181): a room's free times read its hours, claims and closures, core tables.
      "rooms.free",
      // Stage 83 step 4 (ADR 1032): a pairing and a screen's device row are core tables, read for
      // the request's own pairing cookie or credential only; a view's read is checked against
      // the installed packs' declarations.
      "screen.current",
      "screen.pairPoll",
      "screen.pairStart",
      // A picture of the library for a slide (issue #851), read org-wide as media.serve reads it.
      "screen.picture",
      "screen.select",
      // Stage 176 (ADR 2362): one row of core_settings, the country, for its crisis line.
      "settings.helpLine",
      // Stage 141 (ADR 2011): one row of core_settings, the phone app's look, and what is offered.
      "settings.memberApp",
      // Stage 100 (ADR 0402, amended 2026-12-22): one row of core_settings, the time zone.
      "settings.timezone",
      // Stage 163 (ADR 2232): the signing its link opened, and the documents due for that child.
      "signing.sign",
      "signing.view",
      // Stage 186 (ADR 2460): it reads who holds which certificate and answers names only.
      "staffing.certificates.shown",
      // Stage 49 step 4 (ADR 0763): free times read open hours, time off and the time and room
      // claims, core tables, and answer only when someone is free.
      "staffing.free",
      // Stage 31a (ADR 0504): it reads a booking whole and its class's rules, as the write does.
      "state.resolve",
      // Stage 32a (ADR 0485): the host calls the payments gatekeeper for the payer.
      "subscription.cancel",
      // Stage 32b (ADR 0530): a member changes their own plan, an upgrade applied once paid.
      "subscription.change",
      // Stage 44 step 7 (ADR 0647): the host reads and writes the cooling off for the payer, and
      // calls the payments gatekeeper to end it.
      "subscription.coolingOff",
      "subscription.coolOff",
      "subscription.inAppState",
      // Stage 161 (ADR 2212): a payer reads their last day and what is still to pay, first.
      "subscription.leaving",
      "subscription.offer.mine",
      // Stage 162 (ADR 2221): a member pauses their own inside the rules they agreed to.
      "subscription.pause",
      "subscription.pauseAsk",
      "subscription.pauseUntil",
      "subscription.pausing",
      // ADR 1750: a payer reads their own paid periods and a failing payment.
      "subscription.payments",
      "subscription.portal",
      // Stage 151 (ADR 2111): what a plan costs at a price the caller may buy, before they do.
      "subscription.quote",
      "subscription.resume",
      "subscription.start",
      "subscription.startInApp",
      "subscription.unpause",
      // Stage 184 (ADRs 2440, 2441): the caller's own count, from records of any pack, and a board
      // of the people who said yes to one.
      "tally.board",
      "tally.mine",
      // The check-in tablet (stage 169, ADR 2293): who a code is, their visit and their booking.
      "visit.arrive",
      // Stage 165 (ADR 2250): writes as the host, after the seam shows the waiter's own booking.
      "waitlist.answer",
      // Stage 31a step 5 (ADR 0520): counts the class's waiters after the seam shows the booking.
      "waitlist.position",
      // Stage 179 (ADR 2392): the settings a pack lets its business's words state, read as words.
      "wording.numbers",
    ]);
    expect(listed.find((op) => op.name === "fixture.myUpdate")).toEqual({
      name: "fixture.myUpdate",
      audiences: ["customer"],
      risk: "write",
    });
  });

  it("an open operation without the flag has no database, write queue, change or activity", async () => {
    const id = a.records[ORDER]?.[0] as string;
    const activities = await count("SELECT count(*) AS n FROM core_activity");
    for (const how of ["db", "write", "recordChange", "postActivity", "loader", "list"]) {
      expect(
        await call("fixture.rawAccess", { how, object: ORDER, id }, outside(a.principal)),
        how,
      ).toEqual({ ok: false, error: { code: "internal", message: "Internal error" } });
    }
    expect(await count("SELECT count(*) AS n FROM core_activity")).toBe(activities);
  });

  it("a hostInternal operation keeps them, and the seam still checks the change it records", async () => {
    const id = a.records[ORDER]?.[0] as string;
    const kept = await call("fixture.bookkeeping", { object: ORDER, id }, outside(a.principal));
    expect(kept).toMatchObject({ ok: true });
    expect((kept as { value: { people: number } }).value.people).toBeGreaterThan(0);
    // A field the customer may not write, recorded by the handler itself: refused in full.
    const hidden = await call(
      "fixture.bookkeeping",
      { object: ORDER, id, field: "internalNote" },
      outside(a.principal),
    );
    expect(hidden).toMatchObject({ ok: false, error: { code: "invalid_input" } });
    const row = await rawSql.first<{ n: string }>(
      `SELECT internal_note AS n FROM ${`x_${ORDER.replace(".", "_")}`} WHERE id = ?`,
      id,
    );
    expect(row?.n).toBe(a.values[ORDER]?.internalNote);
  });

  it("the flag is refused on an extension tool and on an operation that is not open", () => {
    const base = {
      description: "A fixture operation for the hostInternal checks.",
      input: z.object({}),
      output: z.object({}),
      permission: "records:read",
      risk: "read",
      handler: async () => ({}),
    } as const;
    expect(() =>
      defineOperation({
        ...base,
        name: "x.shop.tool",
        audiences: ["customer"],
        hostInternal: true,
      }),
    ).toThrow(/an extension tool can never be hostInternal/);
    expect(() =>
      createRegistry([
        { ...base, name: "x.shop.tool", audiences: ["customer"], hostInternal: true } as never,
      ]),
    ).toThrow(/an extension tool can never be hostInternal/);
    expect(() => defineOperation({ ...base, name: "fixture.closed", hostInternal: true })).toThrow(
      /hostInternal is only for an operation open to customer or public callers/,
    );
  });
});

describe("the audit actor is checked in code (migration 0400 dropped the CHECK)", () => {
  it("a call with an actor that is not one cannot be written", async () => {
    const audits = await count("SELECT count(*) AS n FROM core_audit");
    const forged = context(admin, { actor: "robot" as never });
    expect(await call("person.create", { givenName: "Robot" }, forged)).toMatchObject({
      ok: false,
      error: { code: "internal" },
    });
    expect(await count("SELECT count(*) AS n FROM core_audit")).toBe(audits);
    expect(
      await count(
        "SELECT count(*) AS n FROM core_audit WHERE actor NOT IN ('human','assistant','mcp','automation','extension','customer','public')",
      ),
    ).toBe(0);
  });
});

describe("rate limits in the pipeline (criterion 14)", () => {
  it("a customer is limited per account and per operation, before any work is done", async () => {
    const rateLimit = memoryRateLimit(2);
    const ctx = () => outside(a.principal, { rateLimit });
    expect((await call("fixture.myList", { object: ORDER }, ctx())).ok).toBe(true);
    expect((await call("fixture.myList", { object: ORDER }, ctx())).ok).toBe(true);
    const third = await call("fixture.myList", { object: ORDER }, ctx());
    expect(third).toMatchObject({ ok: false, error: { code: "rate_limited" } });
    // Another operation, and another account, have their own count.
    expect((await call("fixture.whoAmI", {}, ctx())).ok).toBe(true);
    const other = { ...a.principal, customerId: "cus_someone_else" };
    expect((await call("fixture.whoAmI", {}, outside(other, { rateLimit }))).ok).toBe(true);
    // A call to an operation the caller may not make is not counted: it does not exist for them.
    const before = rateLimit.hits(`customer:${a.principal.customerId}:person.list`);
    await call("person.list", {}, ctx());
    expect(rateLimit.hits(`customer:${a.principal.customerId}:person.list`)).toBe(before);
  });
});
