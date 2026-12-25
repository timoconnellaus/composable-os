// Credit and gift cards' dummy data (stage 155): Hannah Okafor from account.ts has $45.00 to spend
// with her gym, some of it from a refund, some from a gift card, and her son Leo has $20.00.
import { CREDIT_HOOKS_CALL, type CreditOperations, createCreditHooks } from "@composable-os/client";
import { at, fakeClient, react } from "../../src/fake.ts";

type Out<N extends keyof CreditOperations> = CreditOperations[N]["output"];

const mine: Out<"credit.mine"> = {
  currency: "AUD",
  giftCards: true,
  people: [
    {
      personId: "per_hannah",
      name: "Hannah Okafor",
      self: true,
      balance: 4500,
      held: 0,
      nextExpiry: { amount: 2000, useBy: "2026-06-30" },
      history: [
        {
          id: "sve_4",
          at: at("10:05", "2026-02-24"),
          amount: -2000,
          words: "Used for Saturday mobility",
          useBy: null,
        },
        {
          id: "sve_3",
          at: at("16:20", "2026-02-10"),
          amount: 2500,
          words: "Added: refund for Spin, Tue 2 Feb",
          useBy: null,
        },
        {
          id: "sve_2",
          at: at("09:00", "2026-01-12"),
          amount: 4000,
          words: "Added: gift card",
          useBy: "2026-06-30",
        },
      ],
    },
    {
      personId: "per_leo",
      name: "Leo Okafor",
      self: false,
      balance: 2000,
      held: 0,
      nextExpiry: null,
      history: [
        {
          id: "sve_5",
          at: at("11:30", "2026-02-20"),
          amount: 2000,
          words: "Added by the team",
          useBy: null,
        },
      ],
    },
  ],
};

const toPay: Out<"order.toPay"> = {
  currency: "AUD",
  due: 8000,
  giftCard: 0,
  credit: 4500,
  card: 3500,
  creditToUse: 4500,
  takesGiftCard: true,
};

/** Every credit hook, answering for Hannah. */
export const creditHooks = createCreditHooks(
  react,
  fakeClient<CreditOperations>(CREDIT_HOOKS_CALL, {
    "credit.mine": mine,
    "giftCard.forSale": {
      currency: "AUD",
      amounts: [2500, 5000, 10000],
      years: 3,
      maxDaysAhead: 365,
    },
    "order.toPay": toPay,
  }),
);
