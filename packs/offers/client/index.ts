// The Offers pack's headless entry (stage 170, ADR 2302; ADR 0418): the offer editor's form as
// plain functions, and hooks over the typed client, no markup. It holds no rules: who qualifies,
// what is charged and the limits are the host's (ADR 0693).
import {
  type ClientHolding,
  type PackClient,
  packHooks,
  type UseMutation,
  type UseQuery,
} from "@composable-os/client";
import type { z } from "@composable-os/sdk";
import type { discounts, endDiscount, pauseDiscount, saveOffer } from "../tools.ts";
import { type Example, PASSTYPE, PLAN } from "./offer-form.ts";

export * from "./offer-form.ts";

type Io<T extends { input: z.ZodType; output: z.ZodType }> = {
  input: z.input<T["input"]>;
  output: z.output<T["output"]>;
};
type Listed = { id: string; values: Record<string, unknown> };

/** The operations this entry calls, as the generated client types them. */
export type OffersOperations = {
  "x.offers.discounts": { kind: "query" } & Io<typeof discounts>;
  "x.offers.saveOffer": { kind: "mutation" } & Io<typeof saveOffer>;
  "x.offers.pauseDiscount": { kind: "mutation" } & Io<typeof pauseDiscount>;
  "x.offers.endDiscount": { kind: "mutation" } & Io<typeof endDiscount>;
  // The plans, their prices and the passes, where Memberships is there.
  "record.list": {
    kind: "query";
    input: { object: string; sort?: { field: string; direction?: "asc" | "desc" }; limit?: number };
    output: { items: Listed[]; nextCursor: string | null };
  };
  "proof.kinds": {
    kind: "query";
    input: { closed?: boolean };
    output: { items: { id: string; name: string }[] };
  };
};

/** The client of every operation this entry calls (ADR 0453). */
export type OffersClient = PackClient<OffersOperations>;

const PRICE = "memberships.price";
const EVERY = ["week", "month", "year"] as const;

/** The plans that have a price, each with its first: what the preview shows an offer on. */
export function planExamples(plans: readonly Listed[], prices: readonly Listed[]): Example[] {
  return plans.flatMap((plan) => {
    const price = prices.find(
      (one) => one.values.plan === plan.id && Number(one.values.amount) > 0,
    )?.values;
    const interval = EVERY.find((unit) => unit === price?.unit);
    return price && interval
      ? [
          {
            id: plan.id,
            title: String(plan.values.title ?? ""),
            price: Number(price.amount),
            every: { interval, count: Number(price.count ?? 1) || 1 },
          },
        ]
      : [];
  });
}

/** The operations each hook calls. Staff only: a buyer hears of an offer beside a price. */
export const OFFERS_HOOKS_CALL = {
  useOffers: ["x.offers.discounts"],
  useSaveOffer: ["x.offers.saveOffer"],
  usePauseOffer: ["x.offers.pauseDiscount"],
  useEndOffer: ["x.offers.endDiscount"],
  usePlans: ["record.list"],
  usePlanPrices: ["record.list"],
  usePasses: ["record.list"],
  useProofKinds: ["proof.kinds"],
} as const;

/** Hooks for a React app: `createOffersHooks({ useQuery, useMutation }, api)`. */
export function createOffersHooks<C extends ClientHolding>(
  react: { useQuery: UseQuery; useMutation: UseMutation },
  client: C,
) {
  return packHooks(client, OFFERS_HOOKS_CALL, (api: OffersClient) => allOffersHooks(react, api));
}

function allOffersHooks(
  react: { useQuery: UseQuery; useMutation: UseMutation },
  api: OffersClient,
) {
  const { useQuery, useMutation } = react;
  const list = (object: string, field: string, enabled: boolean) => ({
    ...api.query("record.list", { object, sort: { field, direction: "asc" }, limit: 200 }),
    enabled,
  });
  return {
    /** Every offer, with how many used it and what they paid after. */
    useOffers() {
      return useQuery(api.query("x.offers.discounts", {}));
    },
    /** Save the whole offer, on sale or as a draft. */
    useSaveOffer() {
      return useMutation(api.mutation("x.offers.saveOffer"));
    },
    usePauseOffer() {
      return useMutation(api.mutation("x.offers.pauseDiscount"));
    },
    useEndOffer() {
      return useMutation(api.mutation("x.offers.endDiscount"));
    },
    /** The plans by name; asked for only where the business has them (`sold`). */
    usePlans(enabled: boolean) {
      return useQuery(list(PLAN, "title", enabled));
    },
    usePlanPrices(enabled: boolean) {
      return useQuery(list(PRICE, "position", enabled));
    },
    usePasses(enabled: boolean) {
      return useQuery(list(PASSTYPE, "title", enabled));
    },
    /** The kinds of proof the business takes. */
    useProofKinds() {
      return useQuery(api.query("proof.kinds", {}));
    },
  };
}

/** Every hook of this entry. A block takes the ones it calls: `Pick<OffersHooks, "useOffers">`. */
export type OffersHooks = ReturnType<typeof allOffersHooks>;
