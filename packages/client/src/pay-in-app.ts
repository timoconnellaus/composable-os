// Paying by card in the phone app (stage 171, ADRs 2310 to 2312): the headless entry of the
// `native-pay` block. The app opens the payment provider's own page in a browser sheet, the page
// the website opens, or charges the card somebody has with the business already. It holds no
// rules and assumes nothing: a sheet that was closed, a lost signal and a bank that answers late all
// look the same from here, so after each the host is asked how the order stands. Amounts are in the
// currency's minor unit.
import type { ToPay } from "./credit.ts";
import { formatClock, formatMinor } from "./display.ts";
import type { ClientHolding, PackClient, UseMutation, UseQuery } from "./hooks.ts";
import { packHooks } from "./hooks.ts";
import type { OrderLineExtras } from "./who.ts";

/** A card somebody has with the business already: its brand, as the provider names it, and its end. */
export interface SavedCard {
  brand: string;
  last4: string;
}

/** `order.inApp`: whether people pay in the app here, their card, and what one thing costs. */
export interface InAppOffer {
  on: boolean;
  card: SavedCard | null;
  price: number | null;
  currency: string | null;
}

/** How an order stands: still to pay, on its way through, paid, or its time ran out. */
export type InAppOrderState = "to_pay" | "paying" | "paid" | "gone";

/** The operations the hooks call, as the generated client types them. */
export type PayInAppOperations = {
  "order.inApp": {
    kind: "query";
    input: { of?: { object: string; values: Record<string, unknown> } };
    output: InAppOffer;
  };
  "order.payInApp": {
    kind: "mutation";
    input: { id: string; savedCard?: boolean; credit?: boolean };
    output: {
      next: "page" | "card" | "paying" | "paid";
      url: string | null;
      amount: number;
      currency: string;
      credit: number;
      expiresAt: string | null;
    };
  };
  "order.chargeSavedCard": {
    kind: "mutation";
    input: { id: string; amount: number };
    output: { status: "paid" | "declined" | "pending" };
  };
  "order.inAppState": {
    kind: "query";
    input: { id: string };
    output: { state: InAppOrderState; expiresAt: string | null };
  };
  "order.letGo": { kind: "mutation"; input: { id: string }; output: { id: string } };
  "order.toPay": {
    kind: "query";
    input: { id: string; credit?: boolean };
    output: ToPay;
  };
  "subscription.startInApp": {
    kind: "mutation";
    input: { plan: { object: string; id: string }; priceId?: string };
    output: { subscriptionId: string; url: string };
  };
  "order.startInApp": {
    kind: "mutation";
    input: {
      lines: ({
        object: string;
        id: string;
        quantity?: number;
        priceId?: string;
      } & OrderLineExtras)[];
      forPersonId?: string;
    };
    output: { id: string; total: number; expiresAt: string | null };
  };
  "subscription.inAppState": {
    kind: "query";
    input: { id: string };
    output: { state: InAppOrderState; waits: boolean };
  };
};

/**
 * The app's way to show a page of the payment provider's in a browser sheet over itself: `open`
 * answers once the person is back in the app, however they came back; `close` puts it away, where
 * the phone lets an app do that.
 */
export interface PaySheet {
  open: (url: string) => Promise<void>;
  close: () => void;
}

/** What came of paying. `words` is what to say on the screen they are back on. */
export type PayOutcome =
  /** `waits`: a plan joined, and nothing is charged until its holder can train (stage 177). */
  | { result: "paid"; waits?: true }
  /** The provider has the payment, and the host has not heard yet. Never "it failed". */
  | { result: "paying"; waits?: true }
  /** Nothing was taken; what they were buying is still held. */
  | { result: "to_pay"; words: string }
  /** The time to pay ran out, or the host does not sell it in the app any more. */
  | { result: "gone"; words: string }
  /** The host could not be reached, so nobody knows. */
  | { result: "unknown"; words: string };

/** The brand as people write it: "visa" is "Visa". */
const BRANDS: Record<string, string> = {
  visa: "Visa",
  mastercard: "Mastercard",
  amex: "American Express",
  eftpos_au: "eftpos",
  discover: "Discover",
  jcb: "JCB",
  diners: "Diners Club",
  unionpay: "UnionPay",
};

/** "Visa ending 4242". */
export const savedCardWords = (card: SavedCard): string =>
  `${BRANDS[card.brand] ?? "Card"} ending ${card.last4}`;

/** What the button says: "Pay $24.00", or that credit covers it all. */
export const payNowWords = (toPay: Pick<ToPay, "card" | "currency">): string =>
  toPay.card > 0 ? `Pay ${formatMinor(toPay.card, toPay.currency)}` : "Pay with credit";

/** "Held for you until 5:12 pm". */
export const heldUntilWords = (expiresAt: string): string =>
  `Held for you until ${formatClock(expiresAt)}`;

/** How many minutes a place is held for, from the host's own moment it ends. */
export const minutesHeld = (
  expiresAt: string | null | undefined,
  now = Date.now(),
): number | null =>
  expiresAt ? Math.max(1, Math.round((Date.parse(expiresAt) - now) / 60_000)) : null;

export const PAY_WORDS = {
  paying: "Paying…",
  declined: "That card didn't work. Try another.",
  closed: "You haven't paid yet. It's still held for you.",
  price: "The price has changed. Check it and pay again.",
  offline: "We can't tell if your payment went through. Check your connection and look again.",
  late: "Your payment is going through. You don't need to pay again.",
} as const;

/** "We held your place for 10 minutes and it's gone. Try again." */
export const holdGoneWords = (minutes: number | null): string =>
  minutes === null
    ? "The time to pay ran out. Try again."
    : `We held your place for ${minutes} minutes and it's gone. Try again.`;

const ruleOf = (error: unknown): { rule: string | null; message: string | null } => {
  const e = error !== null && typeof error === "object" ? (error as Record<string, unknown>) : {};
  const details =
    e.details !== null && typeof e.details === "object"
      ? (e.details as Record<string, unknown>)
      : {};
  return {
    rule: typeof details.rule === "string" ? details.rule : null,
    message: typeof e.message === "string" && typeof e.code === "string" ? e.message : null,
  };
};

/** The rules of the host's that mean it cannot be paid for here any more. */
const OVER = new Set(["hold_gone", "online_only", "in_app_off"]);

/** How long to wait before each time the host is asked again, once they are back in the app. */
const HEAR_AGAIN_MS = [1000, 1500, 2500, 4000, 6000];
/** How often it is asked while the page is up, so a paid one closes by itself. */
const WHILE_OPEN_MS = 4000;

// Every platform this runs on has setTimeout; ECMAScript itself does not declare it.
const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    (globalThis as unknown as { setTimeout(fn: () => void, ms: number): unknown }).setTimeout(
      resolve,
      ms,
    );
  });

/** What `payFor` calls: the host, through the app's client. */
export interface PayCalls {
  pay: (input: {
    id: string;
    savedCard: boolean;
    credit: boolean;
  }) => Promise<PayInAppOperations["order.payInApp"]["output"]>;
  charge: (input: { id: string; amount: number }) => Promise<{
    status: "paid" | "declined" | "pending";
  }>;
  state: (id: string) => Promise<{ state: InAppOrderState; waits?: boolean }>;
  /** How long a wait takes; a test's takes none. */
  wait?: (ms: number) => Promise<void>;
}

/**
 * Asks the host how an order stands until it is settled: `paid`, `gone` or still `to_pay`. One on
 * its way through is asked about a few times more, then left as `paying`: the host books it by
 * itself when it hears.
 */
export async function hearHowItWent(
  calls: Pick<PayCalls, "state" | "wait">,
  id: string,
  { closed = PAY_WORDS.closed, minutes = null }: { closed?: string; minutes?: number | null } = {},
): Promise<PayOutcome> {
  let last: InAppOrderState | null = null;
  let waits: { waits?: true } = {};
  for (const ms of [0, ...HEAR_AGAIN_MS]) {
    if (ms) await (calls.wait ?? wait)(ms);
    try {
      const now = await calls.state(id);
      last = now.state;
      waits = now.waits ? { waits: true } : {};
    } catch {
      last = null;
    }
    if (last === "paid") return { result: "paid", ...waits };
    if (last === "gone") return { result: "gone", words: holdGoneWords(minutes) };
    if (last === "to_pay") return { result: "to_pay", words: closed };
  }
  return last === "paying"
    ? { result: "paying", ...waits }
    : { result: "unknown", words: PAY_WORDS.offline };
}

/** Keeps the page up until they are back, or until the host knows how it went. */
async function whileOpen(
  calls: Pick<PayCalls, "state" | "wait">,
  id: string,
  sheet: PaySheet,
  url: string,
) {
  let back = false;
  const closed = sheet.open(url).finally(() => {
    back = true;
  });
  const watched = (async () => {
    while (!back) {
      await (calls.wait ?? wait)(WHILE_OPEN_MS);
      if (back) return;
      const now = await calls.state(id).catch(() => null);
      if (now && now.state !== "to_pay") {
        sheet.close();
        return;
      }
    }
  })();
  await Promise.race([closed, watched]);
}

/**
 * Pays for an order of theirs: with `card`, by one charge to the card they have, for the `amount`
 * they were shown and never another; without it, on the provider's page in the sheet.
 */
export async function payFor(
  calls: PayCalls,
  sheet: PaySheet,
  order: { id: string; minutes?: number | null },
  how: { savedCard: boolean; credit: boolean; amount: number },
): Promise<PayOutcome> {
  const minutes = order.minutes ?? null;
  let charged = false;
  try {
    const opened = await calls.pay({
      id: order.id,
      savedCard: how.savedCard,
      credit: how.credit,
    });
    if (opened.next === "paid") return { result: "paid" };
    if (opened.next === "paying") return hearHowItWent(calls, order.id, { minutes });
    if (opened.next === "card") {
      if (opened.amount !== how.amount) return { result: "to_pay", words: PAY_WORDS.price };
      charged = true;
      const { status } = await calls.charge({ id: order.id, amount: opened.amount });
      if (status === "declined") return { result: "to_pay", words: PAY_WORDS.declined };
      return hearHowItWent(calls, order.id, { closed: PAY_WORDS.declined, minutes });
    }
    if (!opened.url) return { result: "to_pay", words: PAY_WORDS.closed };
    await whileOpen(calls, order.id, sheet, opened.url);
    return hearHowItWent(calls, order.id, { minutes });
  } catch (error) {
    const { rule, message } = ruleOf(error);
    if (rule === "hold_gone") return { result: "gone", words: holdGoneWords(minutes) };
    if (rule && OVER.has(rule) && message) return { result: "gone", words: message };
    if (rule && message) return { result: "to_pay", words: message };
    // No answer at all. A charge may have gone through all the same: the host is asked.
    const heard = await hearHowItWent(calls, order.id, { minutes });
    return heard.result === "to_pay" && !charged
      ? { result: "to_pay", words: "We couldn't open the payment page. Try again in a moment." }
      : heard;
  }
}

// --- Hooks ---------------------------------------------------------------------------------------

/** The operations each hook calls (ADR 0453). */
export const PAY_IN_APP_HOOKS_CALL = {
  useOffer: ["order.inApp"],
  useHeld: ["order.inAppState"],
  useInAppToPay: ["order.toPay"],
  usePayFor: ["order.payInApp", "order.chargeSavedCard", "order.inAppState", "order.letGo"],
  useStartInApp: ["order.startInApp"],
  useJoinInApp: ["subscription.startInApp", "subscription.inAppState"],
} as const;

/**
 * Hooks for a React Native app: `const pay = createPayInAppHooks({ useQuery, useMutation }, api)`,
 * with the customer's generated client.
 */
export function createPayInAppHooks<C extends ClientHolding>(
  react: { useQuery: UseQuery; useMutation: UseMutation },
  client: C,
) {
  return packHooks(client, PAY_IN_APP_HOOKS_CALL, (api: PackClient<PayInAppOperations>) =>
    allPayInAppHooks(react, api),
  );
}

function allPayInAppHooks(
  { useQuery, useMutation }: { useQuery: UseQuery; useMutation: UseMutation },
  api: PackClient<PayInAppOperations>,
) {
  return {
    /** Whether they can pay here, the card they have, and what `of` would cost them; null: not asked. */
    useOffer(of?: { object: string; values: Record<string, unknown> } | null) {
      return useQuery({ ...api.query("order.inApp", of ? { of } : {}), enabled: of !== null });
    },
    /** How an order that is held stands, and until when it is held. */
    useHeld(id: string) {
      const { queryKey, queryFn } = api.query("order.inAppState", { id });
      return useQuery({ queryKey, queryFn, gcTime: 0 });
    },
    /** What the card pays of an order now, with their credit used first or not. */
    useInAppToPay(id: string, credit: boolean) {
      const { queryKey, queryFn } = api.query("order.toPay", {
        id,
        ...(credit ? {} : { credit: false }),
      });
      return useQuery({ queryKey, queryFn, gcTime: 0 });
    },
    /** Pay an order, look again at one, and give one up. */
    usePayFor() {
      const pay = useMutation(api.mutation("order.payInApp"));
      const charge = useMutation(api.mutation("order.chargeSavedCard"));
      const letGo = useMutation(api.mutation("order.letGo"));
      const calls: PayCalls = {
        pay: (input) => pay.mutateAsync(input),
        charge: (input) => charge.mutateAsync(input),
        state: (id) => api.query("order.inAppState", { id }).queryFn(),
      };
      return {
        pay: (
          sheet: PaySheet,
          order: { id: string; minutes?: number | null },
          how: { savedCard: boolean; credit: boolean; amount: number },
        ) => payFor(calls, sheet, order, how),
        lookAgain: (order: { id: string; minutes?: number | null }) =>
          hearHowItWent(calls, order.id, { minutes: order.minutes ?? null }),
        letGo: (id: string) => letGo.mutateAsync({ id }),
      };
    },
    /** Start an order for something on sale (a pass, a plan paid once); then pay for it. */
    useStartInApp() {
      return useMutation(api.mutation("order.startInApp"));
    },
    /** Start a plan on the provider's page: its first payment and contract are the page's too. */
    useJoinInApp() {
      const start = useMutation(api.mutation("subscription.startInApp"));
      const state = (id: string) => api.query("subscription.inAppState", { id }).queryFn();
      return {
        busy: start.isPending,
        /** Throws what the host refused before the page opened (an agreement, an age). */
        async join(
          sheet: PaySheet,
          plan: PayInAppOperations["subscription.startInApp"]["input"],
        ): Promise<PayOutcome> {
          let id: string | null = null;
          try {
            const started = await start.mutateAsync(plan);
            id = started.subscriptionId;
            await whileOpen({ state }, id, sheet, started.url);
          } catch (error) {
            // Refused before a page opened: what must be agreed to first is the screen's to ask.
            if (!id) throw error;
          }
          return hearHowItWent({ state }, id, { closed: "You haven't joined yet." });
        },
      };
    },
  };
}

/** Every hook of this entry. A block takes the ones it calls. */
export type PayInAppHooks = ReturnType<typeof allPayInAppHooks>;

/** What a screen that sells takes from the app: the hooks, and the sheet the page opens in. */
export interface PayInApp {
  hooks: PayInAppHooks;
  sheet: PaySheet;
}
