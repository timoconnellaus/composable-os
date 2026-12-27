// Paying by card in the made-up gym's app (stage 171): Priya has a Visa with the gym, one thing is
// held for them for ten minutes, and it costs $24.00. Nothing here is charged.
import {
  createPayInAppHooks,
  PAY_IN_APP_HOOKS_CALL,
  type PayInApp,
  type PayInAppOperations,
  type PaySheet,
} from "@composable-os/client";
import { type Answers, at, fakeClient, react } from "../../src/fake.ts";

export const payAnswers: Answers<PayInAppOperations> = {
  "order.inApp": (input) => ({
    on: true,
    card: { brand: "visa", last4: "4242" },
    price: input.of ? 2_400 : null,
    currency: "AUD",
  }),
  "order.inAppState": { state: "to_pay", expiresAt: at("09:40") },
  "order.toPay": {
    currency: "AUD",
    due: 2_400,
    giftCard: 0,
    credit: 0,
    card: 2_400,
    creditToUse: 0,
    takesGiftCard: false,
  },
  "order.payInApp": (input) => ({
    next: input.savedCard ? "card" : "page",
    url: input.savedCard ? null : "https://pay.example/page",
    amount: 2_400,
    currency: "AUD",
    credit: 0,
    expiresAt: at("09:40"),
  }),
  "order.chargeSavedCard": { status: "paid" },
  "order.letGo": (input) => ({ id: input.id }),
  "order.startInApp": { id: "ord_new", total: 2_400, expiresAt: null },
  "subscription.startInApp": { subscriptionId: "sub_new", url: "https://pay.example/plan" },
  "subscription.inAppState": { state: "paid", waits: false },
};

/** A payment page nobody sees: closed as soon as it is opened. */
const closed: PaySheet = { open: async () => {}, close: () => {} };

/** What the app gives a screen that sells, with some answers changed. */
export const payInApp = (
  answers: Answers<PayInAppOperations> = {},
  sheet: PaySheet = closed,
): PayInApp => ({
  hooks: createPayInAppHooks(
    react,
    fakeClient<PayInAppOperations>(PAY_IN_APP_HOOKS_CALL, { ...payAnswers, ...answers }),
  ),
  sheet,
});
