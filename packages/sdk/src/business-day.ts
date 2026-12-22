// The business's own day. A pack's tool or automation runs on a server whose clock
// is UTC, and a day there is not the business's: at nine in the morning in Sydney it is still
// yesterday in UTC. So a pack never cuts a date off an instant (`toISOString().slice(0, 10)`):
// it asks for the organisation's time zone, which is in its general settings, and reads the
// date in it.
//
//   const today = await businessDay(ctx);                 // "2026-12-23"
//   const zone = await businessZone(ctx);
//   const reported = dateIn(fault.createdAt, zone);       // the day an instant fell on
//
// The pack lists "settings.get" in `permissions.operations` (and an automation's step in its
// `calls`). `dateIn`, `todayIn` and `addDays` are the display helpers', exported beside these
// (index.ts), which screens use too, so a tool and the screen beside it agree on what day it is.
import type { ExtensionContext } from "./contract.ts";
import { dateIn, isTimeZone } from "./display.ts";

/** The operation that answers the organisation's time zone: list it in `permissions.operations`. */
export const BUSINESS_ZONE_OPERATION = "settings.get";

/**
 * The organisation's time zone (an IANA name, from its general settings); `UTC` when it names
 * none, or one this runtime does not know.
 */
export async function businessZone(ctx: Pick<ExtensionContext, "ops">): Promise<string> {
  const { timezone } = await ctx.ops.call<{ timezone?: string | null }>(
    BUSINESS_ZONE_OPERATION,
    {},
  );
  return isTimeZone(timezone) ? timezone : "UTC";
}

/**
 * The business's date (`YYYY-MM-DD`) at a moment, now when none is given: today as the people
 * who work there would say it.
 */
export async function businessDay(
  ctx: Pick<ExtensionContext, "ops">,
  at: string | Date = new Date(),
): Promise<string> {
  return dateIn(at, await businessZone(ctx));
}
