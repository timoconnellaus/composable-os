// The host's refusals about the adult with a child (stage 167, ADR 2270), as a pack's tool answers
// them, and what a tool takes to say who comes.
import { z } from "zod";
import { ADULT_RULES, type AdultRuleCode } from "./ages.ts";
import { GEAR_WAYS } from "./bring-words.ts";
import { OpsCallError } from "./runtime.ts";

/** Who comes with a child: someone on file, or a name. */
export const adultInput = z
  .object({
    personId: z
      .string()
      .min(1)
      .max(64)
      .optional()
      .describe("The adult on file: the caller, or another adult linked to that child"),
    name: z.string().trim().min(1).max(80).optional().describe("An adult not on file, by name"),
    gear: z
      .array(z.object({ item: z.string().min(1).max(64), way: z.enum(GEAR_WAYS) }))
      .max(20)
      .optional()
      .describe("How the adult has each thing they need, where they need a place of their own"),
  })
  .strict()
  .refine((adult) => !adult.personId !== !adult.name, "Give personId or name, one of them")
  .describe("The adult coming with a child who is under the age one is needed at");
export type AdultInput = z.infer<typeof adultInput>;

export const tickedInput = z
  .string()
  .max(300)
  .describe("The business's own words they ticked, exactly as given (tick)");

/** The fields of `adultWithFields` a tool writes for what it was given. */
export const adultValues = (input: {
  adult?: AdultInput | undefined;
  ticked?: string | undefined;
}): {
  adult?: string | null;
  adultName?: string | null;
  adultGear?: { items: NonNullable<AdultInput["gear"]> };
  ticked?: string;
} => ({
  ...(input.adult
    ? input.adult.personId
      ? { adult: input.adult.personId }
      : { adult: null, adultName: input.adult.name ?? null }
    : {}),
  ...(input.adult?.gear ? { adultGear: { items: input.adult.gear } } : {}),
  ...(input.ticked ? { ticked: input.ticked } : {}),
});

/** An adult a screen offers: the caller first, then the others linked to that child. */
export const adultChoice = z.object({
  personId: z.string(),
  name: z.string(),
  self: z.boolean().describe("The one asking"),
});

/** What a tool answers beside the refusal, for a screen to act on. */
export const adultRefusal = z
  .object({
    personId: z.string().nullable().describe("Who it is for: the child"),
    name: z.string().nullable(),
    self: z.boolean().describe("They are the one asking"),
    under: z.number().nullable().describe("Under this age an adult comes with them"),
    most: z.number().nullable().describe("How many children one adult can bring"),
    place: z.boolean().describe("The adult needs a place of their own"),
    adults: z.array(adultChoice).describe("Who can come with them; anyone else is named"),
    tick: z.string().nullable().describe("For tick_needed: the words to tick"),
    children: z
      .array(z.object({ bookingId: z.string(), name: z.string() }))
      .describe("For adult_has_children: the children there with them"),
  })
  .describe("For the refusals about the adult with a child, and a tick");
export type AdultRefusal = z.infer<typeof adultRefusal>;

/** The codes a tool refuses with: the host's rules, and an adult leaving a child behind. */
export const ADULT_REFUSALS = [...ADULT_RULES, "adult_has_children"] as const;
export type AdultRefusalCode = AdultRuleCode | "adult_has_children";

/** A host refusal about the adult with a child, as a tool may answer it; null for any other. */
export function adultRefusalOf(
  error: unknown,
): { reason: AdultRefusalCode; message: string; adult: AdultRefusal } | null {
  if (!(error instanceof OpsCallError)) return null;
  const details = (error.details ?? {}) as Record<string, unknown>;
  const reason = ADULT_REFUSALS.find((rule) => rule === details.rule);
  if (!reason) return null;
  const said = (value: unknown) => (typeof value === "string" ? value : null);
  const number = (value: unknown) => (typeof value === "number" ? value : null);
  const list = (value: unknown) =>
    Array.isArray(value) ? (value as Record<string, unknown>[]) : [];
  return {
    reason,
    message: error.message,
    adult: {
      personId: said(details.personId),
      name: said(details.name),
      self: details.self === true,
      under: number(details.under),
      most: number(details.most),
      place: details.place === true,
      adults: list(details.adults).map((one) => ({
        personId: String(one.personId ?? ""),
        name: String(one.name ?? ""),
        self: one.self === true,
      })),
      tick: said(details.tick),
      children: list(details.children).map((one) => ({
        bookingId: String(one.id ?? ""),
        name: String(one.name ?? ""),
      })),
    },
  };
}
