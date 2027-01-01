// My account's dummy data: one gym member, Hannah Okafor, with her two children linked to her, a
// membership, a class pack, a few orders and the places she is signed in. Shared by the web and
// native account blocks, so every picture shows the same person.
import {
  ACCOUNT_HOOKS_CALL,
  type AccountFamily,
  type AccountMe,
  type AccountOperations,
  type AccountPortal,
  type AccountSession,
  type AccountSubscription,
  AGREEMENTS_HOOKS_CALL,
  type AgreementsOperations,
  type AgreementVersion,
  type CareView,
  createAccountHooks,
  createAgreementsHooks,
  type DeletePreview,
  type FamilyView,
  type MyRecord,
  type TooOldOption,
} from "@composable-os/client";
import {
  MEMBERSHIPS_HOOKS_CALL,
  type MembershipsOperations,
} from "@composable-os/pack-memberships/client";
import { at, dayAfter, fakeClient, react } from "../../src/fake.ts";
import { forAnyone, leavingItem } from "./memberships.ts";

type Out<N extends keyof AccountOperations> = AccountOperations[N]["output"];
type AgreementsOut<N extends keyof AgreementsOperations> = AgreementsOperations[N]["output"];
type MembershipsOut<N extends keyof MembershipsOperations> = MembershipsOperations[N]["output"];

const HANNAH = "per_hannah";
const LEO = "per_leo";

export const me: AccountMe = {
  id: HANNAH,
  displayName: "Hannah Okafor",
  givenName: "Hannah",
  familyName: "Okafor",
  primaryEmail: "hannah.okafor@example.com",
  primaryPhone: "07700 900481",
  signInEmail: "hannah.okafor@example.com",
  signInEmailVerified: true,
};

export const birthday: Out<"me.birthday.get"> = { birthday: { day: 14, month: 7 } };

export const family: AccountFamily = {
  self: { personId: HANNAH, name: "Hannah Okafor" },
  dependants: [
    { personId: LEO, name: "Leo Okafor" },
    { personId: "per_maya", name: "Maya Okafor" },
  ],
  guardians: [],
};

/** What she told the gym: yes to the app, no to ads, and for Leo what his coach needs to know. */
export const careView: CareView = {
  asks: { photos: true, emergency: "asked" },
  people: [
    {
      personId: HANNAH,
      firstName: "Hannah",
      self: true,
      child: false,
      mayChange: true,
      photos: { app: true, ads: false },
      contact: null,
      details: null,
    },
    {
      personId: LEO,
      firstName: "Leo",
      self: false,
      child: true,
      mayChange: true,
      photos: { app: true, ads: null },
      contact: { firstName: "Sam", lastName: "Okafor", relation: "Father", phone: "07700 900127" },
      details: {
        allergies: "Peanuts. His adrenaline pen is in the front of his bag.",
        medicine: null,
        collect: "Sam, or his grandmother Ruth",
      },
    },
  ],
};

const NO_SIGN_IN = { may: false, has: false, email: null, from: 13 };

/** Her children: Leo about to be too old for Junior, and Maya, who still has to be signed for. */
export const familyView: FamilyView = {
  mayAdd: true,
  children: [
    {
      personId: LEO,
      firstName: "Leo",
      name: "Leo Okafor",
      age: 12,
      plans: [
        {
          title: "Junior",
          subscriptionId: "sub_leo",
          state: "on",
          endsAt: null,
          yours: true,
          price: {
            amount: 1800,
            currency: "GBP",
            interval: "week",
            intervalCount: 1,
            nextAt: at("09:00", dayAfter(3)),
          },
        },
      ],
      next: {
        title: "Junior Gymnastics",
        startsAt: at("16:00", dayAfter(1)),
        timeZone: "Europe/London",
      },
      signing: { state: "signed", by: "Hannah Okafor" },
      turns18On: null,
      kept: false,
      signIn: { ...NO_SIGN_IN },
      waiting: [],
    },
    {
      personId: "per_maya",
      firstName: "Maya",
      name: "Maya Okafor",
      age: 6,
      plans: [],
      next: null,
      signing: { state: "needed", by: null },
      turns18On: null,
      kept: false,
      signIn: { ...NO_SIGN_IN },
      waiting: [],
    },
  ],
  checking: [],
  tooOld: [
    {
      id: "old_leo",
      subscriptionId: "sub_leo",
      personId: LEO,
      firstName: "Leo",
      planTitle: "Junior",
      age: 13,
      birthday: "2026-03-24",
      what: "ask",
      happensOn: "2026-03-24",
      toPlanTitle: null,
      price: null,
      yours: true,
      answered: false,
      says: "Leo turns 13 on 24 March. That is too old for Junior.",
    },
  ],
  self: {
    signing: { state: "none", by: null },
    turns18On: null,
    parents: [],
    mayChoose: false,
  },
};

export const tooOldOptions: TooOldOption[] = [
  {
    planId: "plan_teens",
    planTitle: "Teens",
    priceId: "price_teens",
    amount: 2200,
    interval: "week",
    intervalCount: 1,
  },
];

/** Where she is signed in; `current` says which one the picture is taken from. */
export function sessions(current: "browser" | "device"): Out<"me.sessions.list"> {
  const items: AccountSession[] = [
    {
      id: "ses_laptop",
      kind: "browser",
      deviceName: null,
      createdAt: at("08:12", "2026-02-16"),
      lastActiveAt: at("09:28"),
      expiresAt: at("08:12", "2026-03-18"),
      current: current === "browser",
    },
    {
      id: "ses_phone",
      kind: "device",
      deviceName: "Hannah's iPhone",
      createdAt: at("19:40", "2026-01-05"),
      lastActiveAt: at("07:05"),
      expiresAt: null,
      current: current === "device",
    },
    {
      id: "ses_ipad",
      kind: "device",
      deviceName: "Family iPad",
      createdAt: at("17:22", "2025-12-27"),
      lastActiveAt: at("20:14", "2026-02-22"),
      expiresAt: null,
      current: false,
    },
    {
      id: "ses_work",
      kind: "browser",
      deviceName: null,
      createdAt: at("12:31", "2026-02-03"),
      lastActiveAt: at("12:48", "2026-02-11"),
      expiresAt: at("12:31", "2026-03-05"),
      current: false,
    },
  ];
  return { items };
}

/** The base sections she has, and the Memberships pack's, as the host lists them. */
export const portal: AccountPortal = {
  paysSubscription: true,
  sections: [
    { key: "calendar", pack: null, label: "Calendar", order: 0, web: null, native: null },
    {
      key: "memberships.memberships",
      pack: "memberships",
      label: "Memberships and passes",
      order: 20,
      web: { block: "memberships-mine", export: "MyMemberships" },
      native: { block: "memberships-native-mine", export: "MyMembershipsScreen" },
    },
    { key: "orders", pack: null, label: "Orders", order: 60, web: null, native: null },
    { key: "guests", pack: null, label: "Bring a friend", order: 62, web: null, native: null },
    { key: "perks", pack: null, label: "Perks", order: 63, web: null, native: null },
    { key: "credit", pack: null, label: "Gym credit", order: 65, web: null, native: null },
    { key: "warnings", pack: null, label: "Warnings", order: 67, web: null, native: null },
    { key: "agreements", pack: null, label: "Agreements", order: 70, web: null, native: null },
    {
      key: "care",
      pack: null,
      label: "Photos and emergencies",
      order: 75,
      web: null,
      native: null,
    },
    { key: "family", pack: null, label: "Family", order: 80, web: null, native: null },
    { key: "changes", pack: null, label: "What's changed", order: 82, web: null, native: null },
    { key: "payment", pack: null, label: "Payment method", order: 85, web: null, native: null },
    { key: "details", pack: null, label: "Your details", order: 90, web: null, native: null },
    {
      key: "calendarLink",
      pack: null,
      label: "Keep my phone calendar up to date",
      order: 91,
      web: null,
      native: null,
    },
    {
      key: "contact",
      pack: null,
      label: "Contact preferences",
      order: 92,
      web: null,
      native: null,
    },
    {
      key: "devices",
      pack: null,
      label: "Sign-in and devices",
      order: 95,
      web: null,
      native: null,
    },
    { key: "delete", pack: null, label: "Delete my account", order: 99, web: null, native: null },
  ],
};

// --- What's changed (stage 188): `me.notices.list` ---------------------------------------------

export const notices: Out<"me.notices.list"> = {
  items: [
    {
      id: "ntc_price",
      title: "Your price is changing",
      words: "Our prices are changing, and we want you to know well before yours does.",
      at: at("08:10"),
      startsOn: null,
      isNew: true,
      price: {
        subscriptionId: "sub_unlimited",
        planObject: "memberships.plan",
        lines: [
          "Your Unlimited price goes from £64.00 to £68.00 every month on Thu 1 Apr. That is the first payment at the new price.",
          "You can leave before Mon 15 Mar with no fee.",
        ],
        from: 6400,
        to: 6800,
        currency: "GBP",
        on: "2027-04-01T00:00:00.000Z",
        leaveBefore: "2027-03-15",
      },
    },
    {
      id: "ntc_hours",
      title: "New opening hours",
      words: "We open at 6 am on weekdays from Mon 4 Jan.",
      at: at("08:10"),
      startsOn: "2027-01-04",
      isNew: false,
      price: null,
    },
  ],
};

// --- Contact preferences (stage 30): `me.contact.choices` ---------------------------------------

const channel = (
  name: "email" | "text" | "push",
  value: "on" | "off" | "yes" | "no",
  extra: { fixed?: boolean; stopped?: boolean } = {},
) => ({
  channel: name,
  value,
  fixed: extra.fixed ?? false,
  stopped: extra.stopped ?? false,
  since: value === "on" || value === "no" ? null : at("08:10"),
});

const bookingLines = (child: boolean) => [
  {
    scope: "bookings.confirmation",
    label: "Booking confirmations",
    description: "When a class is booked, and when a booking is cancelled.",
    purpose: "account" as const,
    essential: true,
    channels: [channel("email", "on", { fixed: true }), channel("push", "on")],
  },
  {
    scope: "bookings.reminder",
    label: "Class reminders",
    description: "A reminder a few hours before a booked class.",
    purpose: "account" as const,
    essential: false,
    channels: [channel("email", child ? "on" : "off"), channel("push", "on")],
  },
  {
    scope: "follow_up",
    label: "Follow-ups",
    description: "A welcome, a check-in when we have not seen you, a request for a review.",
    purpose: "follow_up" as const,
    essential: false,
    channels: [
      channel("email", "on"),
      channel("text", "off", { stopped: true }),
      channel("push", "on"),
    ],
  },
];

export const contactChoices: Out<"me.contact.choices"> = {
  people: [
    {
      personId: HANNAH,
      name: "Hannah Okafor",
      self: true,
      child: false,
      lines: [
        ...bookingLines(false),
        {
          scope: "news_and_offers",
          label: "News and offers",
          description:
            "News, offers and promotions. Only with your yes. A no never stops your reminders, or news of a change to your plan.",
          purpose: "news_and_offers",
          essential: false,
          channels: [channel("email", "yes"), channel("text", "no"), channel("push", "no")],
        },
      ],
    },
    { personId: LEO, name: "Leo Okafor", self: false, child: true, lines: bookingLines(true) },
  ],
};

// --- Orders: `my.list` on order and orderLine, as the seam answers it ----------------------------

const order = (id: string, values: Record<string, unknown>): MyRecord => ({
  object: "order",
  id,
  values: {
    currency: "GBP",
    paid: 0,
    balance: 0,
    refunded: 0,
    pay: "full",
    deposit: null,
    balanceDueAt: null,
    expiresAt: null,
    paidAt: null,
    taxRefunded: 0,
    subscriptionId: null,
    ...values,
  },
});

const line = (
  id: string,
  orderId: string,
  position: number,
  title: string,
  quantity: number,
  unitPrice: number,
): MyRecord => {
  const total = quantity * unitPrice;
  return {
    object: "orderLine",
    id,
    values: {
      orderId,
      position,
      title,
      quantity,
      unitPrice,
      total,
      taxAmount: Math.round(total / 6),
    },
  };
};

const orders: MyRecord[] = [
  order("ord_1046", {
    state: "pending",
    total: 4500,
    balance: 4500,
    taxAmount: 750,
    createdAt: at("09:12"),
    expiresAt: at("09:42"),
  }),
  order("ord_1041", {
    state: "paid",
    total: 8500,
    paid: 8500,
    taxAmount: 1417,
    createdAt: at("18:03", "2026-02-27"),
    paidAt: at("18:04", "2026-02-27"),
  }),
  order("ord_1037", {
    state: "part_paid",
    pay: "deposit",
    total: 32000,
    deposit: 8000,
    paid: 8000,
    balance: 24000,
    balanceDueAt: "2026-06-01T00:00:00.000Z",
    taxAmount: 5333,
    createdAt: at("20:41", "2026-02-19"),
    paidAt: at("20:42", "2026-02-19"),
  }),
  order("ord_1029", {
    state: "paid",
    total: 3400,
    paid: 3400,
    refunded: 1200,
    taxAmount: 567,
    taxRefunded: 200,
    createdAt: at("10:15", "2026-02-07"),
    paidAt: at("10:16", "2026-02-07"),
  }),
  order("ord_1018", {
    state: "expired",
    total: 1200,
    balance: 1200,
    taxAmount: 200,
    createdAt: at("16:50", "2026-01-24"),
    expiresAt: at("17:20", "2026-01-24"),
  }),
];

const lines: MyRecord[] = [
  line("oln_1", "ord_1046", 1, "Intro to Olympic lifting workshop", 1, 4500),
  line("oln_2", "ord_1041", 1, "10-class pack", 1, 8500),
  line("oln_3", "ord_1037", 1, "Summer strength camp, Leo Okafor", 1, 16000),
  line("oln_4", "ord_1037", 2, "Summer strength camp, Maya Okafor", 1, 16000),
  line("oln_5", "ord_1029", 1, "Gym towel", 2, 1100),
  line("oln_6", "ord_1029", 2, "Water bottle", 1, 1200),
  line("oln_7", "ord_1018", 1, "Drop-in class", 1, 1200),
];

/** `my.list`: her orders newest first, or the lines of the orders asked for. */
export function myList(input: AccountOperations["my.list"]["input"]): Out<"my.list"> {
  if (input.object === "orderLine") {
    const ids = Array.isArray(input.filter?.value) ? (input.filter.value as string[]) : [];
    return {
      items: lines.filter((l) => ids.includes(String(l.values.orderId))),
      nextCursor: null,
    };
  }
  return { items: orders, nextCursor: null, currency: "GBP" };
}

// --- Subscriptions ---------------------------------------------------------------------------------

const subscription = (
  values: Pick<AccountSubscription, "id" | "state" | "planObject" | "planId" | "planTitle"> &
    Partial<AccountSubscription>,
): AccountSubscription => ({
  amount: 6500,
  currency: "GBP",
  interval: "month",
  intervalCount: 1,
  trialEnd: null,
  currentPeriodEnd: "2026-03-28T00:00:00.000Z",
  cancelAtPeriodEnd: false,
  cancelAt: null,
  endedAt: null,
  actionUrl: null,
  createdAt: "2025-09-28T10:00:00.000Z",
  holderPersonId: HANNAH,
  ...values,
});

export const unlimited = subscription({
  id: "sub_unlimited",
  state: "active",
  planObject: "memberships.plan",
  planId: "pln_unlimited",
  planTitle: "Unlimited membership",
});

export const subscriptions: Out<"subscription.list"> = {
  nextCursor: null,
  items: [
    unlimited,
    subscription({
      id: "sub_mobility",
      state: "trialing",
      planObject: "courses.plan",
      planId: "cpl_mobility",
      planTitle: "Mobility at home, online course",
      amount: 1200,
      trialEnd: `${dayAfter(7)}T00:00:00.000Z`,
      currentPeriodEnd: `${dayAfter(7)}T00:00:00.000Z`,
      createdAt: at("19:30", "2026-02-23"),
    }),
    subscription({
      id: "sub_juniors",
      state: "active",
      planObject: "memberships.plan",
      planId: "pln_juniors",
      planTitle: "Juniors membership, Leo Okafor",
      amount: 3000,
      currentPeriodEnd: "2026-03-15T00:00:00.000Z",
      cancelAtPeriodEnd: true,
      holderPersonId: LEO,
    }),
    subscription({
      id: "sub_maya",
      state: "past_due",
      planObject: "memberships.plan",
      planId: "pln_juniors",
      planTitle: "Juniors membership, Maya Okafor",
      amount: 3000,
      currentPeriodEnd: "2026-03-01T00:00:00.000Z",
      actionUrl: "https://pay.example.com/confirm/sub_maya",
      holderPersonId: "per_maya",
    }),
    subscription({
      id: "sub_yoga",
      state: "ended",
      planObject: "memberships.plan",
      planId: "pln_yoga",
      planTitle: "Yoga twice a week",
      amount: 4000,
      endedAt: "2025-09-27T00:00:00.000Z",
      createdAt: "2025-03-27T10:00:00.000Z",
    }),
  ],
};

// --- Agreements ------------------------------------------------------------------------------------

const version = (
  id: string,
  documentId: string,
  number: number,
  kind: string,
  title: string,
): AgreementVersion => ({
  id,
  documentId,
  number,
  kind,
  title,
  body: { type: "doc", content: [] },
  tickLabel: "I have read and agree",
  questions: null,
  how: "typed",
  effectiveFrom: "2026-02-01T00:00:00.000Z",
  hash: `sha256-${id}`,
});

export const agreementsDue: AgreementsOut<"me.agreements.due"> = {
  people: [
    {
      personId: HANNAH,
      name: "Hannah Okafor",
      self: true,
      canAgree: true,
      due: [
        {
          documentId: "doc_terms",
          kind: "terms",
          title: "Membership terms",
          reason: "agree_again",
          version: version("ver_terms_4", "doc_terms", 4, "terms", "Membership terms"),
        },
      ],
    },
    {
      personId: LEO,
      name: "Leo Okafor",
      self: false,
      canAgree: true,
      due: [
        {
          documentId: "doc_health",
          kind: "health",
          title: "Health questionnaire",
          reason: "ask_again",
          version: version("ver_health_2", "doc_health", 2, "health", "Health questionnaire"),
        },
      ],
    },
  ],
};

export const agreementsMine: AgreementsOut<"me.agreements.list"> = {
  items: [
    {
      id: "acc_waiver",
      documentId: "doc_waiver",
      title: "Liability waiver",
      kind: "waiver",
      versionId: "ver_waiver_2",
      versionNumber: 2,
      personId: HANNAH,
      by: "self",
      how: "typed",
      channel: "web",
      acceptedAt: at("18:20", "2025-09-28"),
      agentPersonId: null,
      recordedBy: null,
      signedOn: null,
      counts: true,
    },
    {
      id: "acc_terms",
      documentId: "doc_terms",
      title: "Membership terms",
      kind: "terms",
      versionId: "ver_terms_3",
      versionNumber: 3,
      personId: HANNAH,
      by: "self",
      how: "typed",
      channel: "web",
      acceptedAt: at("18:21", "2025-09-28"),
      agentPersonId: null,
      recordedBy: null,
      signedOn: null,
      counts: true,
    },
    {
      id: "acc_leo_waiver",
      documentId: "doc_junior_waiver",
      title: "Junior liability waiver",
      kind: "waiver",
      versionId: "ver_junior_1",
      versionNumber: 1,
      personId: LEO,
      by: "guardian",
      how: "drawn",
      channel: "app",
      acceptedAt: at("07:48", "2025-10-04"),
      agentPersonId: HANNAH,
      recordedBy: null,
      signedOn: null,
      counts: true,
    },
  ],
};

// --- The Memberships pack's section ------------------------------------------------------------------

export const memberships: {
  mine: MembershipsOut<"x.memberships.mine">;
  plans: MembershipsOut<"x.memberships.plans">;
  subscriptions: MembershipsOut<"subscription.list">;
  coolingOff: MembershipsOut<"subscription.coolingOff">;
} = {
  mine: {
    holdings: [
      {
        id: "mem_unlimited",
        kind: "membership",
        title: "Unlimited membership",
        status: "active",
        uses: null,
        per: "month",
        from: "2025-09-28T00:00:00.000Z",
        until: null,
        live: true,
        period: {
          key: "2026-02-28",
          startsAt: "2026-02-28T00:00:00.000Z",
          endsAt: "2026-03-28T00:00:00.000Z",
          used: 2,
          left: null,
        },
        classTypes: [],
        weekdays: [],
        fromMinute: null,
        untilMinute: null,
        covers: [],
        sessionUses: null,
        days: null,
        waits: null,
        startBy: null,
        worksAt: "every",
        locations: [],
        locationNames: null,
      },
      {
        id: "pas_10",
        kind: "pass",
        title: "10-class pack",
        status: "active",
        uses: 10,
        per: "total",
        from: "2026-02-27T00:00:00.000Z",
        until: "2026-05-28T00:00:00.000Z",
        live: true,
        period: {
          key: "total",
          startsAt: "2026-02-27T00:00:00.000Z",
          endsAt: "2026-05-28T00:00:00.000Z",
          used: 3,
          left: 7,
        },
        classTypes: [],
        weekdays: [],
        fromMinute: null,
        untilMinute: null,
        covers: [],
        sessionUses: null,
        days: null,
        waits: null,
        startBy: null,
        worksAt: "every",
        locations: [],
        locationNames: null,
      },
    ],
  },
  plans: {
    currency: "GBP",
    for: { personId: "p_10", name: "Rachel Moore", self: true, age: null },
    plans: [
      {
        id: "pln_offpeak",
        title: "Off-peak",
        summary: "Weekdays before 4pm",
        description: null,
        group: null,
        covers: ["classes"],
        includesOnline: false,
        showAs: "weeks",
        prices: [
          {
            id: "pri_offpeak",
            amount: 45,
            unit: "month",
            count: 1,
            lengthUnit: "none",
            length: null,
            contract: false,
            stops: false,
            next: null,
            ...forAnyone,
          },
        ],
        uses: null,
        ages: null,
        fits: true,
        who: forAnyone.who,
        needs: null,
        per: null,
        trialDays: 7,
        comesWith: null,
        classTypes: [],
        weekdays: ["1", "2", "3", "4", "5"],
        fromMinute: null,
        untilMinute: 960,
        worksAt: "every",
        locations: [],
        locationNames: null,
      },
      {
        id: "pln_unlimited",
        title: "Unlimited membership",
        summary: "Every class, every day",
        description: null,
        group: null,
        covers: ["classes"],
        includesOnline: false,
        showAs: "weeks",
        prices: [
          {
            id: "pri_unlimited",
            amount: 65,
            unit: "month",
            count: 1,
            lengthUnit: "none",
            length: null,
            contract: false,
            stops: false,
            next: null,
            ...forAnyone,
          },
        ],
        uses: null,
        ages: null,
        fits: true,
        who: forAnyone.who,
        needs: null,
        per: null,
        trialDays: 7,
        comesWith: null,
        classTypes: [],
        weekdays: [],
        fromMinute: null,
        untilMinute: null,
        worksAt: "every",
        locations: [],
        locationNames: null,
      },
    ],
  },
  subscriptions: {
    items: [{ ...unlimited, priceId: null, committedUntil: null, movesAt: null, movesTo: null }],
    nextCursor: null,
  },
  coolingOff: {
    items: [
      {
        subscriptionId: "sub_unlimited",
        offered: false,
        why: "window_passed",
        days: 14,
        until: "2025-10-12",
        endsAt: null,
        refund: 0,
        kept: 0,
        currency: "GBP",
        coolOff: null,
      },
    ],
  },
};

// --- Needs your attention (stage 48 step 7): `me.attention` -------------------------------------------

export const attention: Out<"me.attention"> = {
  days: 7,
  items: [
    {
      key: "card_failing:subscription:sub_maya:per_hannah",
      kind: "card_failing",
      person: { id: HANNAH, name: "Hannah Okafor", self: true },
      record: { object: "subscription", id: "sub_maya", title: "Juniors membership, Maya Okafor" },
      at: at("08:00", "2026-02-20"),
      amount: 3000,
      currency: "GBP",
      usesLeft: null,
      link: null,
      payUrl: "https://pay.example.com/invoice",
      stopsBookings: true,
    },
    {
      key: "agree:agreement:agr_waiver:per_leo",
      kind: "agree",
      person: { id: LEO, name: "Leo Okafor", self: false },
      record: { object: "agreement", id: "agr_waiver", title: "Junior classes waiver" },
      at: at("08:00", "2026-03-01"),
      amount: null,
      currency: null,
      usesLeft: null,
      link: null,
      payUrl: null,
      stopsBookings: false,
    },
    {
      key: "balance_due:order:ord_camp:per_hannah",
      kind: "balance_due",
      person: { id: HANNAH, name: "Hannah Okafor", self: true },
      record: { object: "order", id: "ord_camp", title: "Easter climbing camp" },
      at: at("00:00", "2026-03-06"),
      amount: 9000,
      currency: "GBP",
      usesLeft: null,
      link: null,
      payUrl: null,
      stopsBookings: false,
    },
    {
      key: "pass_expiring:memberships.pass:pas_ten:per_hannah",
      kind: "pass_expiring",
      person: { id: HANNAH, name: "Hannah Okafor", self: true },
      record: { object: "memberships.pass", id: "pas_ten", title: "Ten-class pass" },
      at: at("23:59", "2026-03-07"),
      amount: null,
      currency: null,
      usesLeft: 3,
      link: null,
      payUrl: null,
      stopsBookings: false,
    },
    {
      key: "trial_ending:subscription:sub_mobility:per_hannah",
      kind: "trial_ending",
      person: { id: HANNAH, name: "Hannah Okafor", self: true },
      record: { object: "subscription", id: "sub_mobility", title: "Mobility at home" },
      at: at("00:00", "2026-03-08"),
      amount: 1200,
      currency: "GBP",
      usesLeft: null,
      link: null,
      payUrl: null,
      stopsBookings: false,
    },
  ],
};

/** What they pay next, with a late cancel on it, and what they owe (stage 160): `owing.get`. */
export const owing: Out<"owing.get"> = {
  next: [
    {
      subscriptionId: "sub_unlimited",
      title: "Unlimited membership",
      at: "2026-03-28T00:00:00.000Z",
      currency: "GBP",
      plan: 6500,
      charges: [{ id: "pch_1", title: "Late cancel (Bouldering, Tue 24 Feb)", amount: 800 }],
      total: 7300,
    },
  ],
};

// --- Deleting the account (stage 48 step 7): `me.deleteAccount`'s preview ------------------------------

export const deletePreview: DeletePreview = {
  deleted: false,
  subscriptions: [
    {
      id: "sub_unlimited",
      title: "Unlimited membership",
      amount: 6500,
      currency: "GBP",
      interval: "month",
      intervalCount: 1,
      endsAt: "2026-03-28T00:00:00.000Z",
      ending: "period_end",
    },
  ],
  orders: [
    {
      id: "ord_dropin",
      total: 1200,
      currency: "GBP",
      createdAt: at("08:40"),
      lines: ["Drop-in: Saturday bouldering"],
    },
  ],
  leftForStaff: {
    records: [
      { object: "bookings.booking", label: "Bookings", count: 2 },
      { object: "ticketing.ticket", label: "Tickets", count: 1 },
    ],
    partPaidOrders: 1,
    moreUnpaidOrders: 0,
    subscriptions: [],
    dependantsWithoutGuardian: 0,
  },
  eraseDueAt: "2026-04-01T00:00:00.000Z",
  expect: "preview-fingerprint",
};

// --- The hooks, as a client app makes them -----------------------------------------------------------

/** The account hooks over a fake client answering every base section's call. */
export function accountHooks(current: "browser" | "device") {
  return createAccountHooks(
    react,
    fakeClient<AccountOperations>(ACCOUNT_HOOKS_CALL, {
      "me.portal": portal,
      "me.attention": attention,
      "owing.get": owing,
      "me.deleteAccount": deletePreview,
      "me.email.change": { newEmail: "hannah@okafor.example.com", expiresAt: at("09:45") },
      "me.get": me,
      "me.birthday.get": birthday,
      "me.sessions.list": sessions(current),
      "me.notices.list": notices,
      "me.notices.open": { items: [] },
      "me.contact.choices": contactChoices,
      "me.family": family,
      "me.family.view": familyView,
      "me.care.view": careView,
      "me.family.tooOldOptions": { options: tooOldOptions, currency: "GBP" },
      "me.family.statement": ({ personId }) => ({
        statement: `I'm ${personId === LEO ? "Leo" : "Maya"}'s parent or guardian and I agree for them to join.`,
      }),
      "my.list": myList,
      "subscription.list": subscriptions,
    }),
  );
}

/** The agreements hooks, for the Agreements section. */
export function agreementsHooks() {
  return createAgreementsHooks(
    react,
    fakeClient<AgreementsOperations>(AGREEMENTS_HOOKS_CALL, {
      "me.agreements.due": agreementsDue,
      "me.agreements.list": agreementsMine,
      "me.agreements.asked": {
        needsGuardian: false,
        guardians: [],
        ask: null,
        businessAskedAt: null,
        agreed: null,
      },
    }),
  );
}

/** The client the Memberships pack's section is given (its hooks are made by `usePackSections`). */
export const membershipsClient = fakeClient<MembershipsOperations>(MEMBERSHIPS_HOOKS_CALL, {
  // Hannah's own, Leo's class pack, and nothing of Maya's.
  "x.memberships.mine": (input: { personId?: string }) =>
    input.personId === LEO
      ? { holdings: memberships.mine.holdings.filter((h) => h.kind === "pass") }
      : input.personId
        ? { holdings: [] }
        : memberships.mine,
  "x.memberships.plans": memberships.plans,
  "me.family": family,
  "subscription.list": memberships.subscriptions,
  "subscription.coolingOff": memberships.coolingOff,
  "subscription.pausing": { items: [] },
  // No notice asked for: the last day is the end of what is paid.
  "subscription.leaving": {
    items: [
      {
        ...leavingItem,
        id: "sub_unlimited",
        terms: null,
        options: [
          {
            how: "notice",
            lastDay: "2026-03-28",
            endsAt: at("23:59", "2026-03-28"),
            payments: [],
            fee: 0,
            total: 0,
            needsStaff: false,
          },
        ],
      },
    ],
  },
});

/** The app's sign-in, never asked for in a picture: the host answered without `sign_in_again`. */
export const signIn = { requestCode: async () => true, confirm: async () => true };
