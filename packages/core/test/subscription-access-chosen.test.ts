// Stage 93 step 19 in the host (ADR 1280): the `subscription` access source naming another
// extension's plan object, with `where` choosing which of its plans give access. A gym's
// membership plan marked "includes online courses" gives its holder every course; a plan not
// marked, and a plan object not installed, give nothing.
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  type ActingUser,
  accessProblems,
  getObject,
  holdsAccess,
  memoryEventSink,
  type PaymentsEvent,
  type ProviderSubscription,
} from "../src/index.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, unique } from "./helpers.ts";
import { type Buyer, CURRENCY, createBuyer, outside, run } from "./order-fixtures.ts";
import { paymentsDouble } from "./payments-double.ts";

const GYM = extId("gymm");
const SCHOOL = extId("schoolo");
const PLAN = `${GYM}.plan`;
const COURSE = `${SCHOOL}.course`;
const RETURN = "https://shop.example.com/account";
const DAY = 86_400_000;

let events: ReturnType<typeof memoryEventSink>;
const payments = paymentsDouble(() => events);
const { runtime } = payments;
let admin: ActingUser;
let included: string;
let notIncluded: string;
let courses: string[];

const as = (buyer: Buyer) => outside(buyer.principal, { integrations: runtime, events });

function read(id: string): ProviderSubscription {
  return {
    provider: "fake",
    ref: `fsub_${id}`,
    customerRef: `fcus_${id}`,
    subscriptionId: id,
    status: "active",
    amount: 4900,
    currency: CURRENCY,
    interval: "month",
    intervalCount: 1,
    cancelAtPeriodEnd: false,
    cancelAt: null,
    trialEnd: null,
    currentPeriodStart: new Date().toISOString(),
    currentPeriodEnd: new Date(Date.now() + 30 * DAY).toISOString(),
    canceledAt: null,
    endedAt: null,
    endReason: null,
    observedAt: new Date().toISOString(),
  };
}

async function member(label: string, planId: string): Promise<Buyer> {
  const buyer = await createBuyer(admin, label);
  const { subscriptionId } = await run<{ subscriptionId: string }>(
    "subscription.start",
    { plan: { object: PLAN, id: planId }, returnUrl: RETURN },
    as(buyer),
  );
  await payments.deliver({
    kind: "subscription",
    provider: "fake",
    eventId: `fevt_${unique("s")}`,
    trigger: "checkout_completed",
    subscription: read(subscriptionId),
    occurredAt: new Date().toISOString(),
  } as Extract<PaymentsEvent, { kind: "subscription" }>);
  return buyer;
}

async function held(who: Buyer): Promise<string[]> {
  const object = getObject(COURSE);
  if (!object) throw new Error("no course object");
  return [
    ...(await holdsAccess({ db: db.query, principal: who.principal }, object, courses)),
  ].sort();
}

beforeAll(async () => {
  admin = await createUser("admin");
  await reconcile(
    manifest(GYM, {
      objects: {
        plan: {
          label: "Plan",
          plural: "Plans",
          titleField: "name",
          fields: {
            name: { type: "text", label: "Name", required: true },
            price: { type: "currency", label: "Price per month", currency: CURRENCY },
            includesOnline: { type: "boolean", label: "Includes online courses" },
          },
          sellable: { price: "price", recurring: { interval: "month" } },
          public: { read: ["name", "price"] },
        },
      },
    }),
  );
  await reconcile(
    manifest(SCHOOL, {
      objects: {
        course: {
          label: "Course",
          plural: "Courses",
          titleField: "title",
          fields: { title: { type: "text", label: "Title", required: true } },
          public: { read: ["title"] },
          access: {
            sources: [
              {
                kind: "subscription",
                options: { plans: PLAN, where: "includesOnline", covers: "all" },
              },
            ],
          },
        },
      },
    }),
  );
  await run(
    "order.settings.update",
    { currency: CURRENCY, returnOrigins: ["https://shop.example.com"] },
    context(admin),
  );
  const create = async (object: string, values: Record<string, unknown>) =>
    ((await run("record.create", { object, values }, context(admin))) as { id: string }).id;
  included = await create(PLAN, { name: "Unlimited and online", price: 49, includesOnline: true });
  notIncluded = await create(PLAN, { name: "Unlimited", price: 39 });
  courses = [
    await create(COURSE, { title: "Front lever at home" }),
    await create(COURSE, { title: "Mobility" }),
  ];
  await payments.connect(admin.id);
});

beforeEach(() => {
  events = memoryEventSink();
});

describe("another extension's plans, the business's choice of them", () => {
  it("gives every course to a member on a chosen plan, and nothing on another", async () => {
    expect(await held(await member("online", included))).toEqual([...courses].sort());
    expect(await held(await member("plain", notIncluded))).toEqual([]);
  });

  it("checks the declaration: a missing plan object gives nothing and is no fault; a wrong field is", () => {
    const course = getObject(COURSE);
    if (!course) throw new Error("no course");
    const problems = (options: Record<string, unknown>) =>
      accessProblems({
        ...course,
        access: { sources: [{ kind: "subscription", options: options as never }] },
      });
    expect(problems({ plans: PLAN, where: "includesOnline", covers: "all" })).toEqual([]);
    expect(problems({ plans: "notinstalled.plan", covers: "all" })).toEqual([]);
    expect(problems({ plans: PLAN, where: "name", covers: "all" })[0]).toMatch(/yes-or-no/);
    expect(problems({ plans: "person", covers: "all" })[0]).toMatch(/same extension/);
  });
});
