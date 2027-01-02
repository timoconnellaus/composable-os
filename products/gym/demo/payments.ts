// The demo gym's paid parts, through the pretend payment provider (issue #610): members subscribe
// to the plans (a few of whose next charge then fails, and two of whom pause), members buy from the shop to collect at
// the desk, and some buy workshop tickets. Each is started by staff for the member, as the desk
// does, and paid through the pretend provider as its page's Pay does; the provider's verified
// events then make the membership, the shipment and the tickets, as for a real payment. Run only
// when the demo's payments are the pretend provider (`PAYMENTS_STEP`); with a real provider
// connected they are skipped and the result says so.
import {
  addDays,
  type DemoOptions,
  type DemoStep,
  FAIL_CHARGE_STEP,
  type Find,
  PAYMENTS_STEP,
  type Random,
  ref,
} from "@composable-os/demo-data";
import type { Member } from "./members.ts";
import { PLANS } from "./members.ts";

/** Where a buyer would come back to: never visited (the pretend provider pays in place). */
export const DEMO_RETURN = "https://demo.example.com/thanks";

const collect: Find = {
  $find: {
    key: "delivery:collect",
    object: "shop.delivery",
    where: { kind: "collect", active: true },
    kept: true,
  },
};

/** Everybody's plan, started and paid, so it is their plan that pays for what they book next. */
export function planSteps(list: Member[]): DemoStep[] {
  const steps: DemoStep[] = [{ key: "payments", op: PAYMENTS_STEP, input: {} }];
  // Memberships: a subscription to the member's plan, paid; a few whose next charge fails.
  const start = (m: Member) => {
    const h = m.holding;
    if (h?.kind !== "membership" || h.status === "ended") return;
    const plan = PLANS.find((p) => p.key === h.plan);
    if (!plan) return;
    steps.push({
      key: `subscription:${m.n}`,
      op: "subscription.start",
      input: {
        plan: { object: "memberships.plan", id: ref(`plan:${plan.key}`) },
        priceId: ref(`price:${plan.key}`),
        returnUrl: DEMO_RETURN,
        email: m.email,
      },
      makes: { object: "subscription", idField: "subscriptionId" },
      paid: true,
      pay: true,
      tolerate: ["refused"],
      together: "subscriptions",
    });
  };
  // The plan's free week is for people who join now: those who came before it are paying members.
  const trying = (m: Member) => m.holding?.kind === "membership" && m.holding.status === "trialing";
  for (const m of list) if (!trying(m)) start(m);
  steps.push({
    key: "plan:three:trial",
    op: "record.update",
    input: { object: "memberships.plan", id: ref("plan:three"), values: { trialDays: 7 } },
  });
  for (const m of list) if (trying(m)) start(m);
  return steps;
}

export function paymentSteps(o: DemoOptions, r: Random, list: Member[]): DemoStep[] {
  const steps: DemoStep[] = [];
  // Leo's plan (stage 163): his mother pays for it from her account, and he holds it.
  steps.push({
    key: "subscription:leo",
    op: "subscription.start",
    input: {
      plan: { object: "memberships.plan", id: ref("plan:kids") },
      priceId: ref("price:kids"),
      returnUrl: DEMO_RETURN,
      email: "priya.nair@example.com",
      holderPersonId: ref("family:leo"),
    },
    makes: { object: "subscription", idField: "subscriptionId" },
    paid: true,
    pay: true,
    tolerate: ["refused"],
  });
  // Shop orders to collect at the desk: some waiting to be packed.
  const buyers = list.filter((m) => m.habit === "regular").slice(30, 40);
  const goods = [
    "variant:chalk:Single",
    "variant:tee:S",
    "variant:bottle:750 ml",
    "variant:bands:Light",
    "variant:tee:L",
  ];
  for (const [i, m] of buyers.entries()) {
    const line = goods[i % goods.length] as string;
    steps.push(
      {
        key: `order:${m.n}`,
        op: "order.start",
        input: {
          lines: [{ object: "shop.variant", id: ref(line), quantity: r.int(1, 2) }],
          email: m.email,
          delivery: { object: "shop.delivery", id: collect },
        },
        makes: { object: "order" },
        paid: true,
        tolerate: ["refused"],
      },
      {
        key: `checkout:${m.n}`,
        op: "order.checkout",
        input: { id: ref(`order:${m.n}`), returnUrl: DEMO_RETURN },
        paid: true,
        pay: true,
        tolerate: ["refused"],
      },
    );
  }
  // Workshop tickets.
  const keen = list.filter((m) => m.habit === "regular").slice(40, 49);
  for (const m of keen) {
    steps.push(
      {
        key: `ticketorder:${m.n}`,
        op: "order.start",
        input: {
          lines: [{ object: "ticketing.tickettype", id: ref("tickettype:workshop"), quantity: 1 }],
          email: m.email,
        },
        makes: { object: "order" },
        paid: true,
        tolerate: ["refused"],
      },
      {
        key: `ticketcheckout:${m.n}`,
        op: "order.checkout",
        input: { id: ref(`ticketorder:${m.n}`), returnUrl: DEMO_RETURN },
        paid: true,
        pay: true,
        tolerate: ["refused"],
      },
    );
  }
  // Places at the barbecue: members free, some bringing a friend who pays and signs for themselves.
  const friends = ["Sam Reddy", null, "Jo Tran", null, null, "Alex Costa"];
  for (const [i, m] of keen.slice(0, friends.length).entries()) {
    const friend = friends[i];
    steps.push(
      {
        key: `barbecue:${m.n}`,
        op: "order.start",
        input: {
          lines: [
            {
              object: "ticketing.tickettype",
              id: ref("tickettype:barbecue"),
              people: [{}, ...(friend ? [{ name: friend }] : [])],
            },
          ],
          email: m.email,
        },
        makes: { object: "order" },
        paid: true,
        tolerate: ["refused"],
      },
      {
        key: `barbecuecheckout:${m.n}`,
        op: "order.checkout",
        input: { id: ref(`barbecue:${m.n}`), returnUrl: DEMO_RETURN },
        paid: true,
        pay: true,
        tolerate: ["refused"],
      },
    );
  }
  // Gym credit: a class called off, a prize, a voucher handed in. Together under the limit a member
  // of staff may give in 30 days, so none of it waits for approval.
  const given = [
    { amount: 2000, why: "Saturday class called off at short notice" },
    { amount: 1500, why: "Won the plank challenge" },
    { amount: 1000, why: "Handed in a school fair voucher" },
  ];
  for (const [i, credit] of given.entries()) {
    const m = buyers[i];
    if (!m) continue;
    steps.push({
      key: `credit:${m.n}`,
      op: "credit.give",
      input: { personId: ref(m.key), ...credit },
      paid: true,
      tolerate: ["refused"],
    });
  }
  // An amount waiting for one member's next payment (stage 160): seen on their page, and in their
  // account before it is taken.
  const late = list.find((m) => m.holding?.kind === "membership" && m.holding.status === "active");
  if (late) {
    steps.push({
      key: `charge:${late.n}`,
      op: "charge.add",
      input: { personId: ref(late.key), title: "Late cancel (Spin)", amount: 1000 },
      paid: true,
      tolerate: ["refused"],
    });
  }
  // Last, once their payments' events have had time to arrive: a few members' next charge fails.
  for (const m of list) {
    if (m.holding?.kind !== "membership" || m.holding.status !== "past_due") continue;
    steps.push({
      key: `failed:${m.n}`,
      op: FAIL_CHARGE_STEP,
      input: { subscriptionId: ref(`subscription:${m.n}`) },
      paid: true,
      tolerate: ["refused"],
    });
  }
  // Two members away for 3 weeks from today (stage 162), on a plan with no free week: nobody pauses
  // before their first payment.
  const away = list.filter(
    (m) =>
      m.holding?.kind === "membership" &&
      m.holding.status === "paused" &&
      m.holding.plan !== "three",
  );
  for (const m of away.slice(0, 2)) {
    steps.push({
      key: `paused:${m.n}`,
      op: "subscription.pause",
      input: {
        id: ref(`subscription:${m.n}`),
        backOn: addDays(o.anchor, 21),
        reason: "Away on holiday",
      },
      paid: true,
      tolerate: ["refused"],
    });
  }
  return steps;
}
