// What the business chose about home locations (stage 168, ADR 2282). Kept apart from home.ts, which
// prices subscriptions, so an operation's schema never waits on that.
import { z } from "zod";

export const PRICE_STARTS = ["next_payment", "payment_after", "keep"] as const;

export const homeSettingsSchema = z.object({
  membersCanMove: z.boolean().describe("Customers change their home location themselves"),
  firstAfterDays: z
    .number()
    .int()
    .min(0)
    .max(365)
    .describe("Days after joining before a customer first moves it; 0: at once"),
  weeksBetween: z
    .number()
    .int()
    .min(0)
    .max(104)
    .describe("Weeks a customer waits after moving it before they move it again; 0: none"),
  priceStarts: z
    .enum(PRICE_STARTS)
    .describe(
      "When someone who moves pays the new location's price: from the next payment, from the one " +
        "after it, or never (they keep the price they have)",
    ),
});
export type HomeSettings = z.infer<typeof homeSettingsSchema>;

export const HOME_DEFAULTS: HomeSettings = {
  membersCanMove: true,
  firstAfterDays: 0,
  weeksBetween: 0,
  priceStarts: "next_payment",
};

/** The one row of `core_settings` holding what the business chose. */
export const HOME_SETTING = "home_location";
