// Subscriptions (stage 32a, ADR 0485): the host's own calls to start one, end one at its period's
// end or keep it going, and open the provider's portal. The provider runs the schedule; nothing
// here charges a card or moves a subscription. Its state changes only when the provider's
// verified event says so (events.ts).
//
// Billing follows the payer (ADR 0487): the payer starts it, cancels or resumes it, and opens the
// portal for the card; what it grants follows the holder, who is the payer in 32a.

import { flag } from "@composable-os/db";
import { AGE_RULES, type Anyway, NEEDS_RULE } from "@composable-os/sdk";
import { enforceAgesPurchase } from "../ages/enforce.ts";
import { enforcePurchase, type GuestAcceptance, pointsOfObjects } from "../agreements/enforce.ts";
import { enforceContactPurchase } from "../care/enforce.ts";
import type { DealBuyer } from "../discounts/deal.ts";
import { ConfigError, ConflictError, NotFoundError, ValidationError } from "../errors.ts";
import { heldBy } from "../family/held-by.ts";
import { enforceSignedPurchase } from "../family/signed.ts";
import { getObject } from "../fields/index.ts";
import type { SubscriptionState } from "../fields/subscription.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { paymentWaits } from "../health/purchase.ts";
import { newId } from "../ids.ts";
import { joiningHome } from "../locations/home-move.ts";
import { enforceNeedsPurchase } from "../needs/enforce.ts";
import type { HandlerContext } from "../operation.ts";
import {
  callSubscriptionGatekeeper,
  paymentsTarget,
  type SubscriptionCheckoutRequest,
} from "../orders/gateway.ts";
import { resolveBuyer } from "../orders/guests.ts";
import { formatMoney, priceLines } from "../orders/orders.ts";
import {
  isAllowedReturnUrl,
  loadOrderTax,
  loadOrderTaxCodes,
  loadReturnOrigins,
  noOrderCurrency,
} from "../orders/settings.ts";
import { subscriptionSetup } from "../orders/subscription-setup.ts";
import { taxCodeOf } from "../orders/tax.ts";
import { holdsPermission, placedAs } from "../principals.ts";
import { letPast } from "../records/anyway.ts";
import { callerOf } from "../records/transitions.ts";
import { loadGeneralSettings } from "../settings.ts";
import { localParts } from "../time/local.ts";
import { enforceMayJoin } from "../warnings/bar.ts";
import { enforceWhoPurchase, WHO_RULES } from "../who-can/enforce.ts";
import { callOutcomeOf, POLICY_DENIED } from "./changes.ts";
import { coolingOffDaysNow, coolOffOpen, endedAtProvider } from "./cooling-off.ts";
import {
  agreedPrice,
  dealTerms,
  freeByOffer,
  type JoiningDeal,
  joiningDeal,
  openHolds,
  refuseCode,
  releaseOwnHolds,
  writeJoiningDeal,
} from "./deals.ts";
import { refuseWithoutBoth } from "./erase.ts";
import { loadSubscriptionRow, type SubscriptionRow } from "./events.ts";
import { feesFor, feesTotal, type JoiningFee } from "./fees.ts";
import { isWaiting, keepWait, waitAtMost } from "./health-wait.ts";
import { forgoLeavingFee, stay } from "./leaving.ts";
import { contractPayments } from "./leaving-terms.ts";
import { holdOfferStatements, prepareOfferTake } from "./offers.ts";
import { type PlanPrice, priceItem } from "./prices.ts";
import { morningOf, startChoice, startOn } from "./start-later.ts";
import {
  decideTrial,
  holdTrialStatement,
  type NoTrial,
  readableInstant,
  type TrialDecision,
} from "./trial.ts";

/** States in which a subscription still runs (and so can be ended at its period's end). */
export const RUNNING: ReadonlySet<SubscriptionState> = new Set(["trialing", "active", "past_due"]);

function requireReturnUrl(url: string, origins: readonly string[]): void {
  if (!isAllowedReturnUrl(url, origins)) {
    throw new ValidationError("The return address is not on this deployment's list of sites", {
      field: "returnUrl",
      rule: "return_origin",
    });
  }
}

export interface StartedSubscription {
  subscriptionId: string;
  url: string;
  amount: number;
  currency: string;
  interval: "week" | "month" | "year";
  intervalCount: number;
  /** Paid on the provider's page now: the price, a shared payment day's first part, or 0. */
  today: number;
  /** Charged once, inside `today` (ADR 2200). */
  fees: JoiningFee[];
  /** The contract's last moment; null with no contract. */
  committedUntil: string | null;
  trialDays: number | null;
  /** Free until this moment (a continuation offer taken), then charged; null otherwise. */
  freeUntil: string | null;
  /** The day it starts, when one was chosen: the first payment is then. */
  startsOn: string | null;
  /** Why the plan's trial was not given: a guest (`sign_in`), or the holder had one (`used`). */
  noTrial: NoTrial | null;
  /** Nothing is charged until a hold on the holder is over (stage 177): then it starts. */
  waits: boolean;
  expiresAt: string | null;
}

/**
 * Opens the provider's page to start a subscription to `plan` for the caller (a signed-in
 * customer), a guest by email, or a person staff name by email, and records the checkout in the
 * calling batch. The host prices it from the plan; the subscription exists once the provider's
 * verified event says so.
 */
export async function startSubscription(
  ctx: HandlerContext,
  input: {
    plan: { object: string; id: string };
    /** The plan's price chosen (ADR 2110); left out, its only one. */
    priceId?: string | undefined;
    returnUrl: string;
    /** Started in the phone app (stage 171): it comes back by the gatekeeper's own page. */
    inApp?: boolean | undefined;
    email?: string | undefined;
    offerId?: string | undefined;
    holderPersonId?: string | undefined;
    /** A visitor's acceptances, carried in the buying call (stage 44 step 3). */
    agreements?: readonly GuestAcceptance[] | undefined;
    /** A code the payer typed (ADR 0693); one that does not apply is refused. */
    code?: string | undefined;
    /** A person on the staff starts it although it is not for the holder (ADRs 2041, 2300). */
    anyway?: Anyway | undefined;
    /** The home location of someone who has none yet (ADR 2282): whose price they pay. */
    location?: string | undefined;
    /** Joining fees staff leave out for this person (ADR 2200), by id. */
    leaveOutFees?: readonly string[] | undefined;
    /** The day it starts, YYYY-MM-DD, within the days the business allows (ADR 2213). */
    startsOn?: string | undefined;
  },
): Promise<StartedSubscription> {
  // The same setup "a plan is on sale" reads (ADR 0459), so the two cannot drift.
  const setup = await subscriptionSetup(ctx.db);
  // A business with no payment account takes no money online: that, before anything else.
  if (!setup.target) await paymentsTarget(ctx.db);
  if (!input.inApp) requireReturnUrl(input.returnUrl, setup.returnOrigins);
  const caller = ctx.principal;
  // A continuation offer is taken by its own person only, signed in as its address (ADR 0491):
  // never a guest who typed it, never staff for someone.
  if (input.offerId !== undefined && caller.kind !== "customer") {
    throw new ValidationError(
      "A continuation offer is taken by its own person, signed in as the address it is for",
      { field: "offerId", rule: "offer_sign_in" },
    );
  }
  let personId: string | null;
  let email: string;
  if (caller.kind === "customer") {
    if (input.email !== undefined) {
      throw new ValidationError("You are signed in: the subscription uses your account's address", {
        field: "email",
      });
    }
    const account = await ctx.db
      .selectFrom("core_customer")
      .select("email")
      .where("id", "=", caller.customerId)
      .executeTakeFirst();
    if (!account) throw new NotFoundError("customer", caller.customerId);
    personId = caller.personId;
    email = account.email;
  } else {
    if (!input.email) {
      throw new ValidationError("A subscription needs the payer's email address", {
        field: "email",
      });
    }
    const buyer = await resolveBuyer(ctx, input.email);
    personId = buyer.personId;
    email = buyer.email;
  }
  if (!personId) {
    throw new ConflictError(
      "That address belongs to more than one person here, so a subscription cannot be started " +
        "for it until staff merge them",
      { rule: "payer" },
    );
  }
  // Who holds what it grants (ADR 0487): the payer, or the child a parent names, or whoever staff
  // name (ADR 2231).
  const holderPersonId =
    (await heldBy(ctx, personId, input.holderPersonId, "holderPersonId")) ?? personId;
  const { currency } = setup;
  if (!currency) {
    throw noOrderCurrency();
  }
  const home = await joiningHome(ctx, holderPersonId, input.location);
  const [plan] = await priceLines(
    ctx.db,
    [{ object: input.plan.object, id: input.plan.id, quantity: 1, priceId: input.priceId }],
    currency,
    ctx.now,
    callerOf(ctx),
    { plans: true, holder: holderPersonId, location: home },
  );
  if (!plan?.recurring) throw new ValidationError("This is not a plan", { rule: "not_for_sale" });
  const { price = null } = plan;
  const { interval, count } = plan.recurring;
  // A price of nothing is one a business set on purpose (ADR 2110); a plan's own field left at 0
  // is not.
  if (plan.unitPrice <= 0 && !price) {
    throw new ValidationError("A plan with nothing to pay cannot be subscribed to", {
      rule: "total",
    });
  }
  // Nobody the business said can't join again joins (stage 180, ADR 2402).
  await enforceMayJoin(ctx, [plan.object], holderPersonId, { visitor: caller.kind === "public" });
  // Nobody starts a plan that is not for their age (stage 144, ADR 2041): the holder's, on the day
  // it starts, never the payer's. A visitor signs in first.
  await enforceAgesPurchase(
    ctx,
    [{ object: plan.object, id: plan.recordId }],
    caller.kind === "public" ? null : holderPersonId,
    letPast(ctx, input.anyway, AGE_RULES),
  );
  // Nor one, or one of its prices, that is for other people (stage 170, ADR 2300).
  await enforceWhoPurchase(
    ctx,
    [{ object: plan.object, id: plan.recordId }, ...priceItem(plan.object, price?.id)],
    caller.kind === "public" ? null : holderPersonId,
    letPast(ctx, input.anyway, WHO_RULES),
  );
  // Nor one that needs a level or skill they do not have (ADR 2171).
  await enforceNeedsPurchase(
    ctx,
    [{ object: plan.object, id: plan.recordId }],
    caller.kind === "public" ? null : holderPersonId,
    letPast(ctx, input.anyway, [...AGE_RULES, NEEDS_RULE]),
  );
  const usual: PlanPrice = price ?? {
    id: null,
    amount: plan.unitPrice,
    every: { interval, count },
    length: null,
    next: null,
    shown: true,
    position: 0,
  };
  // Nor before a parent or guardian signed that they may join (ADR 2232), where that is on.
  await enforceSignedPurchase(ctx, [plan.object], caller.kind === "public" ? null : holderPersonId);
  // Nor a member joining before the emergency contact the business needs (ADR 2383).
  await enforceContactPurchase(ctx, [plan.object], holderPersonId);
  // Nobody starts a membership without the agreements they need (stage 44 step 3, ADR 0644): a
  // continuation offer is a start too (ADR 0491), so a moved member agrees before their first
  // charge here. Asked before the provider's page is opened or handed out again (an open page
  // with its trial, an offer's page), with the guard in this batch; participant documents for the
  // holder, payer documents for the payer. A visitor's acceptances in the call are recorded after
  // the checkout row (below), Person-less until the provider confirms the subscription.
  const id = newId("subscription");
  const agreed = await enforcePurchase(
    ctx,
    pointsOfObjects([plan.object]),
    {
      guest: caller.kind === "public",
      participant: holderPersonId,
      payer: personId,
      location: home,
    },
    input.agreements,
  );
  const guestRows = await agreed.guestRows({ subscriptionCheckout: id, email });
  // Joining can always finish (stage 177, ADR 2373): somebody a health answer holds from everything
  // joins now, and the first payment waits for the day they can train.
  const waits = await paymentWaits(ctx, {
    guest: caller.kind === "public",
    personId: holderPersonId,
    agreements: input.agreements,
  });
  if (agreed.guards.length) ctx.write(...agreed.guards);
  // The payer's provider customer, when they have one already: one card and one portal for them.
  // Only for a caller who has proved who they are: a signed-in customer starting their own, or
  // staff. A guest only typed an address; reusing that address's customer would attach the
  // guest's card and invoices to someone else's billing (review of 32a). A guest always gets a
  // new provider customer from the address (ADR 0487 says which one the portal then opens).
  // Not connected: paymentsTarget says so, as before.
  const target = setup.target ?? (await paymentsTarget(ctx.db));
  const proved = caller.kind === "customer" || caller.kind === "staff";
  const earlier = proved ? await latestCustomerRef(ctx, personId, target.provider) : null;
  // Tax on every period (ADR 0479): only when a human admin turned it on and the plan has a code.
  const taxCode = (await loadOrderTax(ctx.db))
    ? taxCodeOf(getObject(plan.object), await loadOrderTaxCodes(ctx.db))
    : null;
  // One trial per holder per plan object, and only for a holder who proved who they are (ADR
  // 0489): a signed-in customer, or a person on staff with subscriptions:manage. A guest pays from
  // the start. The holder is the payer in 32a (ADR 0487).
  const allowed =
    caller.kind === "customer"
      ? ("yes" as const)
      : caller.kind === "staff"
        ? ctx.actor === "human" &&
          holdsPermission(ctx.user, ctx.permissionGrants, "subscriptions:manage")
          ? ("yes" as const)
          : ("no_permission" as const)
        : ("guest" as const);
  const openedBy =
    caller.kind === "customer"
      ? `customer:${caller.customerId}`
      : caller.kind === "staff"
        ? `staff:${caller.userId}`
        : "public";
  // What is paid once on joining (ADR 2200). Someone moving from another plan of this kind pays
  // none, nor does a member brought over from another system by an offer; a visitor only typed an
  // address, so is new. Only staff leave one out.
  if (input.leaveOutFees?.length && caller.kind !== "staff") {
    throw new ValidationError("Only staff leave out a joining fee", {
      field: "leaveOutFees",
      rule: "staff_only",
    });
  }
  const planObject = getObject(plan.object);
  const fees =
    planObject && input.offerId === undefined
      ? await feesFor(
          ctx.db,
          planObject,
          { planId: plan.recordId, priceId: price?.id ?? null, currency, now: ctx.now },
          {
            personId: caller.kind === "public" ? null : holderPersonId,
            leaveOut: input.leaveOutFees,
            location: home,
          },
        )
      : [];
  // Taking a continuation offer: free until its date, never the plan's trial (ADR 0492).
  const offer = input.offerId
    ? await prepareOfferTake(ctx, {
        offerId: input.offerId,
        personId,
        email,
        plan: { object: plan.object, id: plan.recordId },
        priceId: price?.id ?? null,
        target,
      })
    : null;
  if (offer && "open" in offer) {
    return {
      subscriptionId: offer.open.checkoutId,
      url: offer.open.url,
      amount: offer.open.amount,
      currency,
      interval: offer.open.interval,
      intervalCount: offer.open.intervalCount,
      today: offer.open.freeUntil ? 0 : offer.open.amount,
      fees: [],
      committedUntil: offer.open.committedUntil,
      trialDays: null,
      freeUntil: offer.open.freeUntil,
      startsOn: null,
      noTrial: null,
      waits: await isWaiting(ctx.db, offer.open.checkoutId),
      expiresAt: offer.open.expiresAt,
    };
  }
  // The one deal on it (ADR 2302): the best offer, or the code's; never on a move from another
  // platform, whose price was agreed there. Offers their own unfinished pages hold are theirs to
  // have again: each page is closed below, before this one holds the offer.
  const buyer: DealBuyer = {
    personId: holderPersonId,
    holderId: holderPersonId,
    placedAs: placedAs(caller),
  };
  const definition = getObject(plan.object) as ObjectDefinition;
  const dealOn = async (ownSubscriptions: readonly string[]): Promise<JoiningDeal> =>
    offer
      ? { price: usual, usual, deal: null, forSome: null, code: { given: false } }
      : joiningDeal(ctx, {
          plan: definition,
          planId: plan.recordId,
          price: usual,
          buyer,
          code: input.code,
          currency,
          location: home,
          guesses: ctx.guesses,
          ownSubscriptions,
        });
  let joined = await dealOn((await openHolds(ctx.db, holderPersonId)).map((hold) => hold.id));
  refuseCode(ctx, joined);
  const decision: TrialDecision = offer
    ? { give: false, reason: null }
    : await decideTrial(
        ctx,
        {
          holderPersonId,
          planObject: plan.object,
          planId: plan.recordId,
          priceId: price?.id ?? null,
          discountId: joined.deal?.discountId ?? null,
          fees,
          caller: openedBy,
          allowed,
          target,
        },
        plan.recurring.trialDays,
      );
  if ("open" in decision) {
    const openWaits = await isWaiting(ctx.db, decision.open.checkoutId);
    const openFees = openWaits ? [] : decision.open.fees;
    // The caller's own page for this plan, with its trial, is still open at the provider: that
    // page again, with the terms it was opened with, so a second page cannot give a second trial.
    return {
      subscriptionId: decision.open.checkoutId,
      url: decision.open.url,
      amount: decision.open.amount,
      currency,
      interval: decision.open.interval,
      intervalCount: decision.open.intervalCount,
      today: feesTotal(openFees),
      fees: openFees,
      committedUntil: decision.open.committedUntil,
      trialDays: decision.open.trialDays,
      freeUntil: null,
      startsOn: null,
      noTrial: null,
      waits: openWaits,
      expiresAt: decision.open.expiresAt,
    };
  }
  if (joined.deal) {
    const released = await releaseOwnHolds(ctx, target, holderPersonId);
    joined = await dealOn(released);
    refuseCode(ctx, joined);
  }
  const charged = joined.price;
  const trialDays = decision.give ? plan.recurring.trialDays : null;
  // The cooling-off days in force now (stage 44 step 7, ADR 0647), kept with the checkout: a
  // setting shortened later never shortens this member's window. Null: the plan has none.
  const coolingOffDays = await coolingOffDaysNow(ctx, plan.object);
  const offered = offer && "offerId" in offer ? offer.trialEnd : null;
  const timeZone = (await loadGeneralSettings(ctx.db)).timezone || "UTC";
  if (input.startsOn && input.offerId) {
    throw new ValidationError("A continuation offer starts on its own day", {
      field: "startsOn",
      rule: "start_day",
    });
  }
  const startsAt = input.startsOn
    ? startOn(input.startsOn, startChoice(ctx.now, plan.startWithin ?? 0, timeZone), timeZone)
    : null;
  // Everything agreed now, worked out once and kept with the checkout (ADRs 2111 and 2112).
  const agreedOn = {
    ...agreedPrice(joined),
    trialDays,
    freeUntil: offered,
    payDay: plan.payDay ?? null,
  };
  const terms = dealTerms(agreedOn, {
    ...agreedOn,
    startsAt,
    now: ctx.now,
    timeZone,
    fees: feesTotal(fees),
  });
  const waitsUntil = waits ? waitAtMost(ctx.now) : null;
  // A trial that runs on to the shared payment day is given its date; any other, its days.
  const later = terms.startsLater ? (terms.freeUntil ?? terms.startsLater) : null;
  const trialEnd = later ?? (plan.payDay || freeByOffer(joined) ? terms.freeUntil : offered);
  const leaveTerms = plan.leaveTerms
    ? {
        ...plan.leaveTerms,
        // One that waits pays no part of a period before its first payment.
        payments: contractPayments(charged, waits ? { ...terms, first: null } : terms),
      }
    : null;
  const { next, length } = charged;
  const request: SubscriptionCheckoutRequest = {
    subscriptionId: id,
    amount: charged.amount,
    currency,
    interval,
    intervalCount: count,
    ...(terms.first && !waits
      ? {
          firstPart: {
            ...terms.first,
            description: `${plan.title.slice(0, 160) || id}: to ${terms.first.until.slice(0, 10)}`,
          },
        }
      : {}),
    // One that waits pays its fees with its first payment too (health-wait.ts).
    ...(fees.length && !waits
      ? {
          fees: fees.map((fee) => ({
            ref: fee.id,
            amount: fee.amount,
            description: fee.name.slice(0, 200),
          })),
        }
      : {}),
    description: waits
      ? `${plan.title.slice(0, 100) || id}. Your first payment starts when you can train${
          fees.length ? `, with ${formatMoney(feesTotal(fees), currency)} to join` : ""
        }.`
      : plan.title.slice(0, 200) || id,
    returnUrl: input.returnUrl,
    // The address too: the gatekeeper starts a new customer from it if the earlier one is gone.
    ...(earlier ? { customerRef: earlier } : {}),
    customerEmail: email,
    // The provider is told a date far ahead, and a nearer one once they can train.
    ...(waitsUntil
      ? { trialEnd: waitsUntil }
      : trialEnd
        ? { trialEnd }
        : trialDays
          ? { trialDays }
          : {}),
    idempotencyKey: id,
    ...(taxCode ? { tax: { behavior: "inclusive" as const, taxCode } } : {}),
  };
  const result = await callSubscriptionGatekeeper(
    ctx.integrations,
    target,
    "createSubscriptionCheckout",
    request,
  );
  const opened = result.value as {
    provider?: unknown;
    ref?: unknown;
    url?: unknown;
    expiresAt?: unknown;
  } | null;
  if (!opened || typeof opened.ref !== "string" || typeof opened.url !== "string") {
    throw new ConfigError("The payments gatekeeper did not open a subscription checkout");
  }
  ctx.write(
    ctx.db.insertInto("core_subscription_checkout").values({
      id,
      provider: target.provider,
      ref: opened.ref,
      // The payer, and who holds what it grants: the same Person unless staff named another
      // (ADR 0487; stage 32b).
      payer_person_id: personId,
      holder_person_id: holderPersonId,
      email,
      placed_as: placedAs(caller),
      plan_object: plan.object,
      plan_id: plan.recordId,
      plan_title: plan.title,
      amount: charged.amount,
      currency,
      interval,
      interval_count: count,
      price_id: price?.id ?? null,
      committed_until: waits ? null : terms.committedUntil,
      // When it moves is counted from the start the provider confirms (events.ts), not from now.
      ...(next?.every && length
        ? {
            moves_after_unit: length.unit,
            moves_after: length.count,
            then_price_id: next.id,
            then_amount: next.amount,
            then_interval: next.every.interval,
            then_interval_count: next.every.count,
          }
        : {}),
      first_amount: waits ? null : (terms.first?.amount ?? null),
      first_until: waits ? null : (terms.first?.until ?? null),
      fees: fees.length ? JSON.stringify(fees) : null,
      leave_terms: leaveTerms ? JSON.stringify(leaveTerms) : null,
      pause_terms: plan.pauseTerms ? JSON.stringify(plan.pauseTerms) : null,
      starts_at: terms.startsLater ? morningOf(terms.startsLater, timeZone) : null,
      stops_at: waits ? null : terms.stopsAt,
      trial_days: trialDays,
      trial_end: trialEnd,
      tax_code: taxCode,
      offer_id: offer && "offerId" in offer ? offer.offerId : null,
      cooling_off_days: coolingOffDays,
      created_at: ctx.now,
    }),
    // After the row: a guest's acceptance names a checkout that must exist (migration 0851).
    ...guestRows,
  );
  if (waits) keepWait(ctx, id, { ...agreedOn, startsAt, fees });
  // Read defensively: a moment that is not one is reported as none, never thrown on after the
  // page was opened (the gatekeeper validates it too).
  const expiresAt = readableInstant(opened.expiresAt);
  writeJoiningDeal(ctx, {
    subscriptionId: id,
    planId: plan.recordId,
    holderId: holderPersonId,
    joined,
    expiresAt,
  });
  if (offer && "offerId" in offer) {
    // The offer holds this page; refused by the database if another take held one first, or the
    // offer was taken or withdrawn meanwhile (the whole batch fails: nothing of this start is
    // recorded, and the page is never handed out).
    ctx.write(
      ...holdOfferStatements(ctx, {
        offerId: offer.offerId,
        releaseCheckoutId: offer.releaseCheckoutId,
        version: offer.version,
        checkoutId: id,
        checkoutRef: opened.ref,
        url: opened.url,
        expiresAt,
      }),
    );
  }
  if (trialDays) {
    // Held while the page can be completed; refused by the database if another start took it
    // first (the whole batch fails, so nothing of this start is recorded).
    ctx.write(
      holdTrialStatement(ctx, {
        checkoutId: id,
        checkoutRef: opened.ref,
        holderPersonId,
        planObject: plan.object,
        planId: plan.recordId,
        url: opened.url,
        openedBy,
        amount: charged.amount,
        trialDays,
        expiresAt,
      }),
    );
  }
  return {
    subscriptionId: id,
    url: opened.url,
    amount: charged.amount,
    currency,
    interval,
    intervalCount: count,
    today: waits ? 0 : terms.today,
    fees: waits ? [] : fees,
    committedUntil: waits ? null : terms.committedUntil,
    trialDays,
    freeUntil: waits ? null : later ? terms.freeUntil : trialEnd,
    startsOn: terms.startsLater ? localParts(terms.startsLater, timeZone).date : null,
    noTrial: decision.give ? null : decision.reason,
    waits,
    expiresAt,
  };
}

/**
 * The subscription `id`, for a change its caller asks: a customer's own (as payer) only, through
 * the seam, so another's is not found; staff any. It checks no permission of staff's: the caller
 * does, by its operation's (`subscriptions:manage`), and `subscription.leaving`, which any staff
 * read, leaves out what only that permission may see (leaving-read.ts).
 */
export async function subscriptionForChange(
  ctx: HandlerContext,
  id: string,
): Promise<SubscriptionRow> {
  if (ctx.principal.kind !== "staff") await ctx.records.get("subscription", id);
  return loadSubscriptionRow(ctx.db, id);
}

/**
 * A cooling off under way is finished as one (ADR 0647): an ordinary cancel would end it without
 * its refunds, or as an end that is not the cooling off's. In the host's own cancel functions, so
 * every path that ends a subscription (subscription.cancel, me.deleteAccount) keeps it.
 */
async function refuseWhileCoolingOff(ctx: HandlerContext, row: SubscriptionRow): Promise<void> {
  if (await coolOffOpen(ctx.db, row.id, ctx.now)) {
    throw new ConflictError(
      "A cooling off is under way on this membership: it ends with a full refund of what was " +
        "paid in the period. Wait for it, or finish it from Cooling off; it cannot also be " +
        "cancelled now.",
      { subscription: row.id, rule: "cooling_off_open" },
    );
  }
}

/** What came of asking: sent, waiting for approval, or no clear answer (it may have been sent). */
export type Asked = "sent" | "pending" | "unknown";

/**
 * Asks the provider to end `row` or keep it going, and says what came of it. The gatekeeper
 * answers a refusal in its result and does not throw, so it is read here and thrown: a caller
 * never takes a refused cancel for one that was asked. A cancel refused because the subscription
 * has already ended there (its event late or lost) is one that was done, so the provider is read.
 */
export async function askToEndOrKeep(
  ctx: HandlerContext,
  row: SubscriptionRow,
  method: "cancelSubscription" | "resumeSubscription",
  request: Record<string, unknown>,
  /** Told the approval it waits for. */
  waits?: (approvalId: string | null) => void,
): Promise<Asked> {
  const result = await callSubscriptionGatekeeper(
    ctx.integrations,
    await targetFor(ctx, row),
    method,
    { subscriptionId: row.id, subscriptionRef: row.provider_ref, ...request },
  );
  const { outcome, error, denied } = callOutcomeOf(result);
  if (outcome === "pending") waits?.(result.pending[0]?.actionId ?? null);
  if (outcome !== "refused") return outcome;
  if (denied) {
    throw new ConflictError(POLICY_DENIED, { subscription: row.id, rule: "policy_denied" });
  }
  const ended = method === "cancelSubscription" ? await endedAtProvider(ctx, row) : false;
  if (ended) return "sent";
  // Unread (null): it may have ended, so it is not said that nothing changed.
  const refused = `The payment provider refused it${ended === false ? ", so nothing changed" : ""}`;
  // The provider's own words are for staff.
  throw new ConflictError(ctx.principal.kind === "staff" ? `${refused}: ${error}` : refused, {
    subscription: row.id,
    rule: "provider_refused",
  });
}

/**
 * Asks the provider to end `row` when its paid period ends. The host's own call: the gatekeeper's
 * cancel action is applied at once. The record shows it once the provider's event arrives.
 */
export async function cancelAtPeriodEnd(
  ctx: HandlerContext,
  row: SubscriptionRow,
  reason: string,
): Promise<Asked> {
  await refuseWhileCoolingOff(ctx, row);
  if (!RUNNING.has(row.state)) {
    throw new ConflictError(`A subscription that is ${row.state} cannot be cancelled`, {
      subscription: row.id,
      state: row.state,
    });
  }
  if (flag(row.cancel_at_period_end) || row.cancel_at !== null) {
    throw new ConflictError(
      flag(row.cancel_at_period_end)
        ? "This subscription already ends when its period does"
        : `This subscription is already set to end on ${row.cancel_at?.slice(0, 10)}`,
      { subscription: row.id, cancelAt: row.cancel_at },
    );
  }
  // Nothing of it was ever paid or used while it waits for a health answer: it ends at once.
  const when = (await isWaiting(ctx.db, row.id)) ? "now" : "period_end";
  return askToEndOrKeep(ctx, row, "cancelSubscription", { when, reason });
}

/** States a subscription can be ended from at once: every one but the final two. */
const ENDABLE: ReadonlySet<SubscriptionState> = new Set([
  "incomplete",
  "trialing",
  "active",
  "past_due",
  "unpaid",
  "paused",
]);

/**
 * Asks the provider to end `row` now (staff only, `subscriptions:manage`): nothing more is
 * charged, nothing is refunded, and what it gives stops once the provider's event says it ended.
 */
export async function cancelNow(
  ctx: HandlerContext,
  row: SubscriptionRow,
  reason: string,
  waits?: (approvalId: string | null) => void,
): Promise<Asked> {
  await refuseWhileCoolingOff(ctx, row);
  if (ctx.principal.kind !== "staff") {
    throw new ValidationError("Only staff end a subscription at once; yours ends with its period", {
      field: "now",
    });
  }
  if (!ENDABLE.has(row.state)) {
    throw new ConflictError(`A subscription that is ${row.state} cannot be ended`, {
      subscription: row.id,
      state: row.state,
    });
  }
  const asked = await askToEndOrKeep(
    ctx,
    row,
    "cancelSubscription",
    { when: "now", reason },
    waits,
  );
  // Somebody already leaving: ended now, nothing more is charged, their leaving fee either.
  await forgoLeavingFee(ctx, row.id);
  return asked;
}

/**
 * Keeps `row` going: a request to leave is taken back, or an end that has not come is undone at the
 * provider, whether it was set by the host for a day (ADR 2210) or for the period's end. Null when
 * there was nothing to ask the provider (a request staff had not answered).
 * `mayBeEnding`: the host asked for that end and the provider's event may still be on its way, so
 * one that doesn't read as ending yet is asked for too (asking for one that isn't changes nothing).
 */
export async function resumeSubscription(
  ctx: HandlerContext,
  row: SubscriptionRow,
  options: { mayBeEnding?: boolean } = {},
): Promise<Asked | null> {
  refuseWithoutBoth(row);
  const staying = await stay(ctx, row);
  if (staying.found && !staying.ask) return null;
  const ending = flag(row.cancel_at_period_end);
  // An end date set at the provider another way (its dashboard) is not the host's to undo: taking a
  // date away changes the period and prorates, which is staff's to decide there. Said to the
  // caller, never reported as asked.
  if (!staying.found && RUNNING.has(row.state) && !ending && row.cancel_at !== null) {
    throw new ConflictError(
      `This subscription was set at the payment provider to end on ${row.cancel_at.slice(0, 10)}, ` +
        "which cannot be undone here: staff change it in the provider's dashboard",
      { subscription: row.id, cancelAt: row.cancel_at, rule: "provider_end_date" },
    );
  }
  // Leaving, and the provider has not shown it: undone all the same, in case it was asked.
  if (!staying.found && (!RUNNING.has(row.state) || !(ending || options.mayBeEnding))) {
    throw new ConflictError("This subscription is not set to end", {
      subscription: row.id,
      state: row.state,
    });
  }
  if (ending && row.current_period_end && row.current_period_end <= ctx.now) {
    throw new ConflictError("This subscription's period has ended: start a new one", {
      subscription: row.id,
    });
  }
  if (!RUNNING.has(row.state)) return null;
  // Asked for a day past the paid period, shown or not yet: the date is what is taken away.
  const dated =
    !ending &&
    staying.found &&
    (row.cancel_at !== null ||
      Date.parse(staying.endsAt ?? ctx.now) >
        Date.parse(row.current_period_end ?? ctx.now) + 3_600_000);
  return askToEndOrKeep(ctx, row, "resumeSubscription", dated ? { dated: true } : {});
}

/**
 * The provider's customer portal for the signed-in customer, as payer: their card, billing
 * details and past invoices. Refused when they have never had a subscription the provider knows.
 */
export async function openPortal(ctx: HandlerContext, returnUrl: string): Promise<string> {
  const caller = ctx.principal;
  if (caller.kind !== "customer") {
    throw new ValidationError("The billing portal is a customer's own", { rule: "customer" });
  }
  requireReturnUrl(returnUrl, await loadReturnOrigins(ctx.db));
  const target = await paymentsTarget(ctx.db);
  // A payer with two provider customers (two subscriptions started as a guest) gets the newest's
  // portal (ADR 0487).
  const own = await latestCustomerRef(ctx, caller.personId, target.provider);
  if (!own) throw new NotFoundError("subscription", "billing");
  const result = await callSubscriptionGatekeeper(ctx.integrations, target, "openPortal", {
    customerRef: own,
    returnUrl,
  });
  const portal = result.value as { url?: unknown } | null;
  if (!portal || typeof portal.url !== "string") {
    throw new ConfigError("The payments gatekeeper did not open the portal");
  }
  return portal.url;
}

/**
 * The provider customer of `personId`'s most recently started subscription that has one, or
 * null. One Person can have more than one (each subscription a guest starts makes its own); the
 * newest is the one reused and the one the portal opens (ADR 0487).
 */
async function latestCustomerRef(
  ctx: HandlerContext,
  personId: string,
  provider: string,
): Promise<string | null> {
  const row = await ctx.db
    .selectFrom("core_subscription")
    .select("customer_ref")
    .where("payer_person_id", "=", personId)
    .where("provider", "=", provider)
    .where("customer_ref", "is not", null)
    .orderBy("created_at", "desc")
    .orderBy("id", "desc")
    .executeTakeFirst();
  return row?.customer_ref ?? null;
}

/** The payment account a subscription is on: the deployment's, which must be its provider. */
async function targetFor(ctx: HandlerContext, row: SubscriptionRow) {
  const target = await paymentsTarget(ctx.db);
  if (target.provider !== row.provider) {
    throw new ConfigError(
      `This subscription is with ${row.provider}, and payments now use ${target.provider}`,
    );
  }
  return target;
}
