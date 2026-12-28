// The plans and passes a member holds at a moment, as guests are judged by them (stage 181, ADR 2410).
import { type Candidate, theirHolders } from "../allowance/records.ts";
import { loadDoorPlans, planKey, planSources, usualPlan } from "../door/settings.ts";
import type { HandlerContext } from "../operation.ts";
import { titleOf } from "../operations/record-defaults.ts";
import { localParts } from "../time/local.ts";
import { orgReader } from "../visibility/index.ts";
import { loadGuestSettings, planRule } from "./settings.ts";

export interface HeldPass {
  object: string;
  id: string;
  /** Which pass it is (`planKey`). */
  plan: string;
  title: string;
  /** Null: no limit. */
  left: number | null;
}

export interface HeldOne extends HeldPass {
  recurring: boolean;
}

/** Whether it is theirs to use at `at`: live, begun and not over. */
function standsAt({ terms, away }: Candidate, at: string, now: string): boolean {
  if (!terms.live || terms.trashed) return false;
  // What starts with their first visit is not judged by days it has not got.
  const moment = at > now ? at : now;
  const day = localParts(moment, terms.zone).date;
  return (
    (!terms.validFrom || terms.validFrom <= moment) &&
    (!terms.validUntil || terms.validUntil > moment) &&
    (!terms.fromDate || terms.fromDate <= day) &&
    (!terms.untilDate || terms.untilDate >= day) &&
    !(away && moment >= away.from && moment < away.until)
  );
}

/** Every plan and pass somebody has at a moment. */
export async function heldAt(
  ctx: HandlerContext,
  memberId: string,
  at: string,
): Promise<HeldOne[]> {
  const sources = planSources();
  if (!sources.length) return [];
  const objects = [...new Map(sources.map((s) => [s.held.name, s.held])).values()];
  const live = (await theirHolders(ctx, objects, memberId)).filter((c) => standsAt(c, at, ctx.now));
  if (!live.length) return [];
  const spent = await ctx.db
    .selectFrom("core_allowance_period")
    .select(["object_type", "record_id", "used"])
    .where(
      "record_id",
      "in",
      live.map((c) => c.id),
    )
    .where("period", "=", "total")
    .execute();
  const out: HeldOne[] = [];
  for (const { object, id, terms, values } of live) {
    const total = terms.per === "total" && terms.uses !== null;
    const used = Number(
      spent.find((p) => p.object_type === object.name && p.record_id === id)?.used ?? 0,
    );
    const left = total ? Math.max(Number(terms.uses) - used, 0) : null;
    if (left === 0) continue;
    for (const source of sources) {
      const plan = values[source.field];
      if (source.held.name !== object.name || typeof plan !== "string" || !plan) continue;
      out.push({
        object: object.name,
        id,
        plan: planKey(source.plan.name, plan),
        title: (await titleOf(orgReader(ctx.db), source.plan.name, plan)) ?? source.plan.label,
        left,
        recurring: source.recurring,
      });
    }
  }
  return out;
}

/** Whether one of them gets its holder in at a location with nothing booked. */
export async function getsInUnbooked(
  ctx: HandlerContext,
  held: readonly HeldOne[],
  location: string,
): Promise<boolean> {
  if (!held.length) return false;
  const set = await loadDoorPlans(ctx.db, location);
  return held.some(({ plan, recurring }) => {
    const { getsIn } = set.get(plan) ?? usualPlan(recurring);
    return getsIn !== "bookings" && getsIn !== "never";
  });
}

/** The passes among them, with how many visits each has left. */
export const heldPasses = async (
  ctx: HandlerContext,
  memberId: string,
  at: { startsAt: string },
): Promise<HeldPass[]> =>
  (await heldAt(ctx, memberId, at.startsAt)).filter((one) => !one.recurring);

/** Whether somebody has a plan or pass now that lets them bring a guest. One read while it is off. */
export async function mayBring(ctx: HandlerContext, memberId: string): Promise<boolean> {
  const settings = await loadGuestSettings(ctx.db);
  if (!settings.on) return false;
  const held = await heldAt(ctx, memberId, ctx.now);
  return held.some((one) => planRule(settings, one.plan).may);
}
