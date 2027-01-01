// What `subscription.leaving` and `subscription.leavingRequests` answer (stage 161, ADR 2212).
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import type { HandlerContext } from "../operation.ts";
import type { SubscriptionLeaving } from "../operations/subscription.ts";
import { bookedTitle } from "../person-stops/upcoming.ts";
import { holdsPermission } from "../principals.ts";
import { loadGeneralSettings } from "../settings.ts";
import { localParts } from "../time/local.ts";
import { loadSubscriptionRow, type SubscriptionRow } from "./events.ts";
import {
  bookingsAfter,
  leavingPicture,
  openLeaving,
  pictureFor,
  showsEnd,
  stayingCosts,
} from "./leaving.ts";
import type { ComingPayment, LeaveTerms } from "./leaving-terms.ts";

const OVER = new Set(["ended", "expired", "incomplete"]);

const said = (p: ComingPayment) => ({ at: p.at, amount: p.amount, part: p.part });

/** The terms as they are told: never the days somebody is told before, which is the business's. */
export const termsTold = (terms: LeaveTerms | null) =>
  terms && (terms.notice || terms.early)
    ? {
        notice: terms.notice,
        early: terms.early ? { ...terms.early } : null,
        reasons: terms.reasons,
      }
    : null;

/**
 * Whether the caller may read what was said about leaving: why, the reason that makes it free (an
 * injury, say), its proof and staff's answer. The person themselves, and staff who manage
 * subscriptions; any other staff read the days and the payments only.
 */
export function readsWords(ctx: HandlerContext): boolean {
  if (ctx.principal.kind === "customer") return true;
  return (
    ctx.principal.kind === "staff" &&
    holdsPermission(ctx.user, ctx.permissionGrants, "subscriptions:manage") &&
    (ctx.grantedPermissions?.includes("subscriptions:manage") ?? true)
  );
}

export async function leavingAnswer(
  ctx: HandlerContext,
  row: SubscriptionRow,
  /** The bookings each way out would cancel: read for one subscription only. */
  withBookings: boolean,
): Promise<SubscriptionLeaving> {
  const db = ctx.db as Kysely<CoreDatabase>;
  const zone = (await loadGeneralSettings(db)).timezone || "UTC";
  const picture = await leavingPicture(ctx, row);
  const open = await openLeaving(db, row.id);
  const ending = open?.state === "leaving" || showsEnd(row);
  const options =
    OVER.has(row.state) || ending || open
      ? []
      : await Promise.all(
          picture.options.map(async (option) => ({
            ...option,
            payments: option.payments.map(said),
            ...(withBookings
              ? {
                  bookings: await Promise.all(
                    (await bookingsAfter(ctx, row, option.endsAt)).map(async (b) => ({
                      title: await bookedTitle(ctx, b),
                      startsAt: b.time,
                    })),
                  ),
                }
              : {}),
          })),
        );
  const words = readsWords(ctx);
  const no = open
    ? undefined
    : await db
        .selectFrom("core_subscription_leaving")
        .select(["state", "decided_at", "answer"])
        .where("subscription_id", "=", row.id)
        .orderBy("created_at", "desc")
        .orderBy("id", "desc")
        .limit(1)
        .executeTakeFirst();
  return {
    id: row.id,
    terms: termsTold(picture.terms),
    freeBefore: picture.freeBefore,
    committedUntil: picture.committedUntil,
    stopsAt: row.stops_at,
    startsAt: row.starts_at && row.starts_at > ctx.now ? row.starts_at : null,
    left: picture.left,
    options,
    charges: picture.charges.map(({ title, amount }) => ({ title, amount })),
    endsPause: picture.endsPause,
    leaving: open
      ? {
          id: open.id,
          state: open.state as "asked" | "leaving",
          how: open.how,
          askedAt: open.asked_at,
          lastDay: open.ends_at ? localParts(open.ends_at, zone).date : null,
          fee: Number(open.fee),
          freeReason: words ? open.free_reason : null,
          payments: (picture.toCome ?? []).map(said),
          stayingCosts: stayingCosts(row),
          why: words ? open.why : null,
          proof: words ? open.proof_file : null,
          // Shown by the provider: heard, whatever its answer was.
          asked: ending && showsEnd(row) ? ("sent" as const) : open.call_outcome,
        }
      : null,
    answered:
      no?.state === "declined" && no.decided_at
        ? { at: no.decided_at, answer: words ? no.answer : null }
        : null,
  };
}

/** Everybody waiting for staff's answer, the longest first. */
export async function leavingRequests(ctx: HandlerContext) {
  const db = ctx.db as Kysely<CoreDatabase>;
  const asked = await db
    .selectFrom("core_subscription_leaving as l")
    .leftJoin("core_person as p", "p.id", "l.person_id")
    .selectAll("l")
    .select("p.display_name as person_name")
    .where("l.state", "=", "asked")
    .orderBy("l.asked_at")
    .orderBy("l.id")
    .limit(100)
    .execute();
  const out = [];
  for (const l of asked) {
    const row = await loadSubscriptionRow(db, l.subscription_id);
    const [option] = OVER.has(row.state)
      ? []
      : (await pictureFor(db, row, ctx.now, l.asked_at)).options;
    out.push({
      id: l.id,
      subscriptionId: row.id,
      personId: l.person_id,
      personName: l.person_name,
      planTitle: row.plan_title,
      currency: row.currency,
      askedAt: l.asked_at,
      freeReason: l.free_reason,
      why: l.why,
      proof: l.proof_file,
      lastDay: option?.lastDay ?? null,
      fee: option?.fee ?? 0,
    });
  }
  return out;
}
