// Orders in cos-runner (stage 25, ADR 0429): the payments adapter's dependencies, and the minute
// cron's orders step (expire pending orders past their time, apply verified payment events their
// first delivery did not, and tell staff of subscriptions with no event: stage 32a).
import {
  applyPendingPaymentEvents,
  confirmCreditOrders,
  invoke,
  jobsEventSink,
  ordersWorkDue,
  type PaymentEventDeps,
  parseFloor,
  runCoolOffSweep,
  runFamilySweep,
  runOwingHour,
  runPauseReleases,
  runPlanPriceSweep,
  runRefundsDue,
  runUnsettledGuests,
  runWarningSweep,
  SYSTEM_USER,
  sendGiftCards,
  sweepSubscriptions,
} from "@composable-os/core";
import { jobScopeOf } from "@composable-os/db/job-scopes";
import { appOrigin } from "../notifications/deliver.ts";
import { integrationRuntime } from "./runtime.ts";

/** What applying a payment event needs here: the database, events, the integration host. */
export function paymentEventDeps(env: Env, clock?: () => Date): PaymentEventDeps {
  return {
    crm: env.DB,
    integrations: integrationRuntime(env),
    events: jobsEventSink(jobScopeOf(env)),
    floor: parseFloor(env.APPROVAL_FLOOR),
    appOrigin: appOrigin(env),
    ...(clock ? { clock } : {}),
  };
}

/** The minute of each hour the subscription sweep's unindexed reads run in (an hour's first tick). */
export const SUBSCRIPTION_SWEEP_MINUTE = 0;

/**
 * Plan prices are looked at every 5 minutes, in the minutes ending in 2 and 7: a move is asked for
 * days ahead, and what a plan paid upfront gave stops by its own `until`, so neither waits on this.
 */
const PLAN_PRICE_SWEEP_EVERY = 5;
const PLAN_PRICE_SWEEP_MINUTE = 2;
/** Birthdays, once an hour (stage 163): what they change is told weeks before and falls on a day. */
const FAMILY_SWEEP_MINUTE = 7;

/** The minute cron's orders step. With nothing due it is indexed reads that return nothing, and no write. */
export async function runOrdersTick(env: Env, at: Date) {
  const deps = paymentEventDeps(env, () => at);
  const events = await applyPendingPaymentEvents(deps);
  // Through the pipeline only when there is work: a quiet minute is one read and no audit row.
  const due = await ordersWorkDue(deps.crm.query, at.toISOString());
  const expired = due.expire
    ? await invoke(
        "order.expireDue",
        {},
        {
          actor: "automation",
          user: SYSTEM_USER,
          origin: { surface: "system", automationId: "system.orders" },
          db: deps.crm,
          clock: () => at,
          // Open payment pages of held places are closed first (stage 171, ADR 2311).
          ...(deps.integrations ? { integrations: deps.integrations } : {}),
          ...(deps.events ? { events: deps.events } : {}),
          ...(deps.floor ? { floor: deps.floor } : {}),
        },
      )
    : { expired: [] };
  // Credit and gift cards (stage 155): what ran out, gift cards to send, and the confirmation of
  // an order credit paid in full, which no payment event sends.
  if (due.sweep) {
    await invoke(
      "credit.sweep",
      {},
      {
        actor: "automation",
        user: SYSTEM_USER,
        origin: { surface: "system", automationId: "system.credit" },
        db: deps.crm,
        clock: () => at,
        ...(deps.events ? { events: deps.events } : {}),
        ...(deps.floor ? { floor: deps.floor } : {}),
      },
    );
  }
  const giftCards = due.cards
    ? await sendGiftCards({
        db: deps.crm.query,
        integrations: deps.integrations,
        clock: () => at,
      })
    : null;
  if (due.confirm) await confirmCreditOrders(deps);
  // Subscriptions with no event (stage 32a): past due too long every minute (an indexed read);
  // events not arriving, and offers whose plan has gone, once an hour: no index holds their
  // reads, so each reads the whole table (docs/cloudflare-costs.md). Each looks at a one-day
  // window, a page at a time, and tells staff once (its dedupe key).
  const subscriptions = await sweepSubscriptions(deps.crm, at.toISOString(), {
    unindexed: at.getUTCMinutes() === SUBSCRIPTION_SWEEP_MINUTE,
  });
  // Money owed too long, and amounts whose plan ended before a payment took them (stage 160): hourly.
  const owing =
    at.getUTCMinutes() === SUBSCRIPTION_SWEEP_MINUTE
      ? await runOwingHour(deps)
      : { told: 0, moved: 0 };
  // Refunds the host owes (ADR 0560): a paid drop-in cancelled in time or by the gym. Each is
  // asked for as the gatekeeper's `payments.refund`, which waits for a person to approve.
  const refunds = await runRefundsDue(deps.crm, {
    integrations: deps.integrations,
    floor: deps.floor,
    events: deps.events,
    clock: () => at,
  });
  // Cooling offs whose call to the provider was lost or never made (stage 44 step 7, ADR 0647):
  // the provider read first, asked again while the period is open, else admins told once.
  const coolingOff = await runCoolOffSweep(deps.crm, {
    integrations: deps.integrations,
    floor: deps.floor,
    events: deps.events,
    clock: () => at,
  });
  // Bookings inside a pause the provider has now (stage 162): an indexed read when there are none.
  await runPauseReleases(deps.crm, {
    integrations: deps.integrations,
    floor: deps.floor,
    events: deps.events,
    clock: () => at,
  });
  // Prices that move by themselves, and plans paid upfront whose time is over (ADRs 2111, 2113).
  const planPrices =
    at.getUTCMinutes() % PLAN_PRICE_SWEEP_EVERY === PLAN_PRICE_SWEEP_MINUTE
      ? await runPlanPriceSweep(deps.crm, {
          integrations: deps.integrations,
          floor: deps.floor,
          events: deps.events,
          clock: () => at,
        })
      : { asked: 0, ended: 0 };
  // Too old for a plan, and 18th birthdays (stage 163, ADRs 2233, 2234).
  const families =
    at.getUTCMinutes() === FAMILY_SWEEP_MINUTE
      ? await runFamilySweep(deps.crm, {
          integrations: deps.integrations,
          floor: deps.floor,
          events: deps.events,
          clock: () => at,
        })
      : { told: 0, ended: 0 };
  // Memberships the business ends, once their day has come, and payments a suspension keeps
  // stopped (stage 180, ADRs 2400 and 2402): hourly.
  const endings =
    at.getUTCMinutes() === SUBSCRIPTION_SWEEP_MINUTE
      ? await runWarningSweep(deps.crm, {
          integrations: deps.integrations,
          floor: deps.floor,
          events: deps.events,
          clock: () => at,
        })
      : { ended: 0, waiting: 0, payments: 0 };
  // Paid guest drop-ins nobody said whose by the time booking closed: one call each (ADR 0560).
  const unsettled = await runUnsettledGuests(deps.crm, {
    floor: deps.floor,
    events: deps.events,
    clock: () => at,
  });
  return {
    events,
    expired: expired.expired.length,
    giftCards: giftCards?.sent ?? 0,
    subscriptions,
    owing,
    refunds,
    coolingOff,
    planPrices,
    families,
    endings,
    unsettled,
  };
}
