// Credit and gift cards for a client app (stage 155, ADRs 2150 to 2152): the headless entry of the
// credit blocks (`web-pay`, `web-account-credit`, `web-gift-card`, `native-account-credit`). It
// holds no rules: what someone has, what of an order it pays, what is left for the card and whether
// a code works are the host's answers. Amounts are in the currency's minor unit.
import { say } from "@composable-os/sdk/messages";
import { accountErrorWords } from "./account.ts";
import { formatDay, formatMinor } from "./display.ts";
import type { ClientHolding, PackClient, UseMutation, UseQuery } from "./hooks.ts";
import { packHooks } from "./hooks.ts";

/** One thing that went into or out of someone's credit. */
export interface CreditLine {
  id: string;
  at: string;
  /** Positive when it was put in, negative when it went out. */
  amount: number;
  words: string;
  /** The last day an amount put in can be used (YYYY-MM-DD). */
  useBy: string | null;
}

/** One person's credit: the customer's own, or a child's they act for. */
export interface PersonCredit {
  personId: string;
  name: string;
  self: boolean;
  balance: number;
  /** Kept for an order that is not paid yet. */
  held: number;
  nextExpiry: { amount: number; useBy: string } | null;
  history: CreditLine[];
}

/** `credit.mine`. */
export interface MyCredit {
  currency: string | null;
  people: PersonCredit[];
  giftCards: boolean;
}

/** `order.toPay`: what paying for an order now would take. */
export interface ToPay {
  currency: string;
  due: number;
  giftCard: number;
  credit: number;
  card: number;
  creditToUse: number;
  takesGiftCard: boolean;
}

/** An order that is being paid: a guest's comes with its token. */
export interface PayingOrder {
  id: string;
  token?: string | null | undefined;
}

type OrderRef = { id: string; token?: string };

/** The operations the credit hooks call, as the generated client types them. */
export type CreditOperations = {
  "credit.mine": { kind: "query"; input: Record<string, never>; output: MyCredit };
  "giftCard.add": {
    kind: "mutation";
    input: { code: string; forPersonId?: string };
    output: { amount: number; currency: string };
  };
  "giftCard.forSale": {
    kind: "query";
    input: Record<string, never>;
    output: { currency: string | null; amounts: number[]; years: number; maxDaysAhead: number };
  };
  "giftCard.buy": {
    kind: "mutation";
    input: {
      amount: number;
      toName: string;
      toEmail: string;
      fromName: string;
      message?: string;
      sendOn?: string;
      email?: string;
    };
    output: {
      orderId: string;
      total: number;
      currency: string;
      sendOn: string;
      token: string | null;
    };
  };
  "order.toPay": {
    kind: "query";
    input: OrderRef & { amount?: number; credit?: boolean };
    output: ToPay;
  };
  "order.applyGiftCard": {
    kind: "mutation";
    input: OrderRef & { code: string };
    output: { id: string; giftCard?: number };
  };
  "order.removeGiftCard": { kind: "mutation"; input: OrderRef; output: { id: string } };
  "order.checkout": {
    kind: "mutation";
    input: OrderRef & { returnUrl: string; amount?: number; credit?: boolean };
    output: { url: string; amount: number; credit: number };
  };
};

// --- Words (display only) ----------------------------------------------------------------------------

/** What credit is called here, in the product's words: "Gym credit". Read when drawn. */
export const creditName = (): string => say("{Term:business} credit");

/** The same inside a sentence: "gym credit". */
export const creditNameInline = (): string => say("{term:business} credit");

/** The rule under a balance: it is for spending here. */
export const CREDIT_NOT_CASH_WORDS = "It can't be swapped for cash.";

/** An amount that went in or out, with its sign: "+$20.00", "−$20.00". */
export function signedMoney(amount: number, currency: string): string {
  return `${amount < 0 ? "−" : "+"}${formatMinor(Math.abs(amount), currency)}`;
}

/** What is under a balance: what is kept for an unpaid order and what runs out next. */
export function creditNotes(credit: PersonCredit, currency: string): string[] {
  return [
    ...(credit.held > 0
      ? [`${formatMinor(credit.held, currency)} is kept for an order you haven't paid yet.`]
      : []),
    ...(credit.nextExpiry
      ? [
          `${formatMinor(credit.nextExpiry.amount, currency)} runs out after ${formatDay(credit.nextExpiry.useBy)}.`,
        ]
      : []),
  ];
}

/** What the pay button says: what the card is charged, or that credit covers it. */
export function payButtonWords(toPay: ToPay): string {
  return toPay.card > 0 ? `Pay ${formatMinor(toPay.card, toPay.currency)} by card` : "Pay now";
}

/** Whether there is anything to decide before the payment page: with nothing, it opens at once. */
export function hasPayChoice(toPay: ToPay): boolean {
  return toPay.takesGiftCard || toPay.giftCard > 0 || toPay.creditToUse > 0;
}

/**
 * Why a gift card or a payment didn't go through, in words the person can use: the host's own
 * where it says what to do next (a code that doesn't work, too many tries, credit just used).
 */
export function creditErrorWords(error: unknown): string {
  const e = error !== null && typeof error === "object" ? (error as Record<string, unknown>) : null;
  const said = e?.code === "conflict" || e?.code === "invalid_input" || e?.code === "rate_limited";
  return said && typeof e?.message === "string" && e.message ? e.message : accountErrorWords(error);
}

// --- Hooks ---------------------------------------------------------------------------------------

/** The operations each hook calls (ADR 0453). */
export const CREDIT_HOOKS_CALL = {
  useCredit: ["credit.mine"],
  useAddGiftCard: ["giftCard.add"],
  useGiftCardsForSale: ["giftCard.forSale"],
  useBuyGiftCard: ["giftCard.buy"],
  useToPay: ["order.toPay"],
  useOrderGiftCard: ["order.applyGiftCard", "order.removeGiftCard"],
  usePayOrder: ["order.checkout"],
} as const;

/**
 * Hooks for a React or React Native app:
 * `const credit = createCreditHooks({ useQuery, useMutation }, api)`, with the customer's or the
 * public's generated client. The hooks it cannot back are not there.
 */
export function createCreditHooks<C extends ClientHolding>(
  react: { useQuery: UseQuery; useMutation: UseMutation },
  client: C,
) {
  return packHooks(client, CREDIT_HOOKS_CALL, (api: PackClient<CreditOperations>) =>
    allCreditHooks(react, api),
  );
}

const refOf = (order: PayingOrder): OrderRef => ({
  id: order.id,
  ...(order.token ? { token: order.token } : {}),
});

function allCreditHooks(
  { useQuery, useMutation }: { useQuery: UseQuery; useMutation: UseMutation },
  api: PackClient<CreditOperations>,
) {
  return {
    /** Their own credit and each child's they act for. */
    useCredit() {
      return useQuery(api.query("credit.mine", {}));
    },
    /** Add a gift card to their credit, or a child's. The code is not kept in the app's cache. */
    useAddGiftCard() {
      return useMutation({ ...api.mutation("giftCard.add"), gcTime: 0 });
    },
    /** What gift cards are sold for; no amounts when they are not sold. */
    useGiftCardsForSale() {
      return useQuery(api.query("giftCard.forSale", {}));
    },
    /** Start an order for a gift card; then pay for it as any order. */
    useBuyGiftCard() {
      return useMutation({ ...api.mutation("giftCard.buy"), gcTime: 0 });
    },
    /** What paying for an order now would take, with their credit or without. */
    useToPay(order: PayingOrder, options: { credit: boolean; amount?: number | undefined }) {
      const { queryKey, queryFn } = api.query("order.toPay", {
        ...refOf(order),
        ...(options.amount === undefined ? {} : { amount: options.amount }),
        ...(options.credit ? {} : { credit: false }),
      });
      // Asked afresh each time the step opens: someone's credit moves.
      return useQuery({ queryKey, queryFn, gcTime: 0 });
    },
    /** Use a gift card's code on an order, and take it off again. */
    useOrderGiftCard() {
      const use = useMutation({ ...api.mutation("order.applyGiftCard"), gcTime: 0 });
      const takeOff = useMutation(api.mutation("order.removeGiftCard"));
      return {
        busy: use.isPending || takeOff.isPending,
        use: (order: PayingOrder, code: string) => use.mutateAsync({ ...refOf(order), code }),
        takeOff: (order: PayingOrder) => takeOff.mutateAsync(refOf(order)),
      };
    },
    /** Pay: opens the provider's page, or pays at once when credit covers it all. */
    usePayOrder() {
      const checkout = useMutation(api.mutation("order.checkout"));
      return {
        busy: checkout.isPending,
        pay: (
          order: PayingOrder,
          to: { returnUrl: string; credit: boolean; amount?: number | undefined },
        ) =>
          checkout.mutateAsync({
            ...refOf(order),
            returnUrl: to.returnUrl,
            ...(to.amount === undefined ? {} : { amount: to.amount }),
            ...(to.credit ? {} : { credit: false }),
          }),
      };
    },
  };
}

/** Every hook of this entry. A block takes the ones it calls. */
export type CreditHooks = ReturnType<typeof allCreditHooks>;
