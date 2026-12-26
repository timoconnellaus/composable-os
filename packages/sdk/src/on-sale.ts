// What a pack's tool that lists things on sale answers beside each one (stage 170, ADRs 2300 and
// 2302): who it is for and whether that is the person asked about, and what the offer that applies
// by itself makes of its price. Both are the host's answers, read once for the whole list. A pack
// that uses them names `person.whoFits` and `discount.onSale` in its permissions.
import { z } from "zod";
import type { ExtensionContext } from "./contract.ts";
import { WHO_NEEDS } from "./who-words.ts";

/** Who can have something, on everything a list of things on sale answers (ADR 2300). */
export const whoOut = z.object({
  words: z
    .string()
    .nullable()
    .describe('Who it is for: "new people", "people with proof (Senior)"; null: anyone'),
  fits: z.boolean().describe("Whether it is for the person asked about; a visitor signs in first"),
  needs: z
    .enum(WHO_NEEDS)
    .nullable()
    .describe(
      "When it does not fit, what would open it: sign_in, proof (send it), proof_waiting (being " +
        "checked), postcode; null: it is for other people",
    ),
  proofs: z
    .array(z.object({ id: z.string(), name: z.string() }))
    .describe("The kinds of proof it takes"),
});
export type WhoAnswer = z.infer<typeof whoOut>;
const ANYONE: WhoAnswer = { words: null, fits: true, needs: null, proofs: [] };

/** What an offer makes of a price, on each thing on sale a list answers (ADR 2302). */
export const offerOut = z
  .object({
    title: z.string(),
    usual: z.number().describe("Without it, in the minor unit"),
    amount: z.number().describe("With it, in the minor unit"),
    payments: z
      .number()
      .nullable()
      .describe("Of a plan's first payments, then `usual`; null: every one, while it is theirs"),
    gift: z.string().nullable().describe("What is given free with it"),
  })
  .nullable()
  .describe("The offer that applies by itself, if there is one. What is charged is the quote's");
export type OfferAnswer = z.infer<typeof offerOut>;

/** Whose, as the host takes it: only a customer names someone. */
const whose = (ctx: ExtensionContext, who?: string) =>
  ctx.caller?.kind === "customer" && who ? { personId: who } : {};

/** Who each record is for, as the host says. */
export async function whoFor(ctx: ExtensionContext, object: string, ids: string[], who?: string) {
  const by = new Map<string, WhoAnswer>();
  for (let at = 0; at < ids.length; at += 200) {
    const { items } = await ctx.ops.call<{ items: (WhoAnswer & { id: string })[] }>(
      "person.whoFits",
      {
        object,
        ids: ids.slice(at, at + 200),
        ...whose(ctx, who),
      },
    );
    for (const { id: of, words, fits, needs, proofs } of items) {
      by.set(of, { words, fits, needs, proofs });
    }
  }
  return (of: string): WhoAnswer => by.get(of) ?? ANYONE;
}

/** The offer on each thing on sale, as the host says; for a plan, on each of its prices. */
export async function offersOn(
  ctx: ExtensionContext,
  object: string,
  ids: string[],
  who?: string,
  /** The location whose prices they are; left out: the home location of whoever it is for. */
  location?: string,
) {
  const { items } = ids.length
    ? await ctx.ops.call<{
        items: (NonNullable<OfferAnswer> & { id: string; priceId: string | null })[];
      }>("discount.onSale", {
        object,
        ids,
        ...whose(ctx, who),
        ...(location ? { location } : {}),
      })
    : { items: [] };
  const by = new Map(
    items.map(({ id: of, priceId, title, usual, amount, payments, gift }) => [
      priceId ?? of,
      { title, usual, amount, payments, gift },
    ]),
  );
  return (of: string): OfferAnswer => by.get(of) ?? null;
}

/** A promo code, as a tool that buys takes it. */
export const promoCode = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .optional()
  .describe("A promo code, as the buyer typed it");
