// The `subscription` access source (stage 32a, build step 3, ADR 0488): a customer holds access
// to a record while they hold a running subscription to a plan that covers it. Registered with
// `registerAccessSource`, so the seam's one question (`holdsAccess`), the `holders` flag and
// `media.play` read it with no change (ADR 0477).
//
// Declared on the object it gives access to:
//   access: { sources: [{ kind: "subscription", options: { plans: "courses.plan", covers: "all" } }] }
//
// - `plans`: the plan object, declaring `sellable.recurring`. Every record
//   of it gives the access (a second course plan later covers the same). A plan object of another
//   extension (Memberships' plans for Courses, ADR 1280) gives nothing while that extension is not
//   installed.
// - `where` (optional): a yes-or-no field of the plan; only plans with it on give the access (the
//   membership plans a business chose to include online programs, ADR 1280).
// - `covers: "all"`: every live record of the object, including ones added later. The only cover
//   in 32a; a list of records is left for later.
//
// Access follows the subscription's HOLDER (ADR 0487), never its payer. It is read from the host's
// own record, which only the provider's verified events move:
// - on trial, active, or past due for at most PAST_DUE_GRACE_DAYS (the provider is retrying a
//   failed renewal: decision 4, the member keeps everything while it retries);
// - active or trialing with no event since its period ended: still (a webhook outage must not
//   lock out paying members; sweep.ts tells staff the events are not arriving);
// - set to end at its period's end (or on a date set at the provider): until that moment and not
//   a minute after, even before the provider's event saying it ended arrives;
// - nothing while it is incomplete, unpaid or paused, and nothing once it has ended or expired.
import type { CoreDatabase } from "@composable-os/db";
import { type Kysely, type RawBuilder, sql } from "kysely";
import { liveViewOf } from "../extensions/schema.ts";
import { getObject } from "../fields/index.ts";
import type { AccessSource, ObjectDefinition } from "../fields/types.ts";
import { viewColumnOf } from "../records/columns.ts";
import { jsonList } from "../records/common.ts";
import { type AccessQuery, registerAccessSource } from "../visibility/access.ts";
import { orgReader, visibleSource } from "../visibility/index.ts";
import { PAST_DUE_GRACE_DAYS } from "./sweep.ts";

const SUBSCRIPTION_ACCESS_KIND = "subscription";

/** The states in which a subscription gives what it covers (decision 4). */
export const GIVING_STATES = ["trialing", "active", "past_due"] as const;

const optionsOf = (source: AccessSource): Record<string, unknown> =>
  ("options" in source ? (source.options ?? {}) : {}) as Record<string, unknown>;

/** The plan object a source names (ADR 0488; another extension's, ADR 1280). */
function plansOf(source: AccessSource): string[] {
  const plans = optionsOf(source).plans;
  return typeof plans === "string" && plans ? [plans] : [];
}

function problems(object: ObjectDefinition, source: AccessSource): string[] {
  const options = optionsOf(source);
  const out: string[] = [];
  for (const key of Object.keys(options)) {
    if (key !== "plans" && key !== "covers" && key !== "where")
      out.push(`a subscription source has no option "${key}"`);
  }
  if (options.covers !== "all") out.push('covers must be "all" (every live record)');
  const plans = plansOf(source);
  if (!plans.length) {
    out.push("plans must name the plan object");
    return out;
  }
  const where = options.where;
  if (where !== undefined && (typeof where !== "string" || !where)) {
    out.push("where must name a yes-or-no field of the plan");
  }
  for (const name of plans) {
    const plan = getObject(name);
    const ownExtension = object.extension !== undefined && name.startsWith(`${object.extension}.`);
    if (!plan) {
      // Another extension's plan gives nothing until that extension is installed (ADR 1280).
      if (ownExtension || !object.extension) {
        out.push(`plans "${name}" must be another object of the same extension`);
      }
      continue;
    }
    if (plan.name === object.name || !plan.extension || !object.extension) {
      out.push(`plans "${name}" must be another object of the same extension`);
    } else if (!plan.sellable?.recurring) {
      out.push(`plans "${name}" must be a plan: an object whose sellable declares recurring`);
    } else if (typeof where === "string" && where) {
      const field = plan.fields.find((f) => f.name === where);
      if (!field || field.fieldType !== "boolean") {
        out.push(`where "${where}" must be a yes-or-no field of ${name}`);
      }
    }
  }
  return out;
}

/** Whether `personId` holds a subscription (or has paid upfront) to `planObject` that gives access at `now`. */
function givingSubscriptionSql(
  personId: string,
  planObject: string,
  now: string,
): RawBuilder<{ id: string; plan_id: string }> {
  // And a plan paid once, upfront (ADR 2113): the paid order's line, until its time is over. Bought
  // for a child, it is the child's (ADR 2231).
  return sql<{ id: string; plan_id: string }>`(SELECT id, plan_id FROM core_subscription
    WHERE holder_person_id = ${personId}
      AND plan_object = ${planObject}
      AND state IN (${sql.join(GIVING_STATES.map((s) => sql`${s}`))})
      AND NOT (cancel_at_period_end AND current_period_end IS NOT NULL AND current_period_end <= ${now})
      AND NOT (cancel_at IS NOT NULL AND cancel_at <= ${now})
      AND NOT (state = 'past_due' AND failing_since IS NOT NULL AND failing_since <= ${pastDueLapsesBefore(now)})
    LIMIT 20)
    UNION ALL
    (SELECT o.id, l.record_id AS plan_id FROM core_order_line l JOIN core_order o ON o.id = l.order_id
    WHERE coalesce(o.for_person_id, o.person_id) = ${personId}
      AND l.price_id IS NOT NULL
      AND l.object_type = ${planObject}
      AND o.state IN ('paid', 'partly_refunded')
      AND o.period_end > ${now}
    LIMIT 20)`;
}

/**
 * Past due gives access while the provider retries, but not for ever: only until it has been
 * failing PAST_DUE_GRACE_DAYS (sweep.ts tells staff when it lapses). A webhook outage on an active
 * subscription never cuts access; only a recorded failure this long does.
 */
function pastDueLapsesBefore(now: string): string {
  return new Date(Date.parse(now) - PAST_DUE_GRACE_DAYS * 86_400_000).toISOString();
}

async function holders(query: AccessQuery, source: AccessSource): Promise<ReadonlySet<string>> {
  if (problems(query.object, source).length) return new Set();
  const where = optionsOf(source).where;
  let giving = false;
  for (const name of plansOf(source)) {
    const plan = getObject(name);
    // A plan object not installed gives nothing (ADR 1280).
    if (!plan) continue;
    const rows = await givingSubscriptionSql(query.personId, name, query.now).execute(query.db);
    if (!rows.rows.length) continue;
    if (typeof where !== "string" || !where) {
      giving = true;
      break;
    }
    // Only the plans the business chose: the plan record's yes-or-no field is on (ADR 1280).
    const field = plan.fields.find((f) => f.name === where);
    const column = field ? viewColumnOf(field) : null;
    if (!column) continue;
    const ids = rows.rows.map((r) => String(r.plan_id));
    // Read as the org: whether a plan includes the object is the business's setting, not the
    // caller's record (ADR 0244, ADR 1280).
    // The access query's db is untyped; the org reader wants the core one (same connection).
    const db = query.db as unknown as Kysely<CoreDatabase>;
    const chosen = await db
      .selectFrom(visibleSource(orgReader(db), plan))
      .select("id")
      .where("id", "in", ids)
      .where(sql.ref(column), "=", true)
      .limit(1)
      .execute();
    if (chosen.length) {
      giving = true;
      break;
    }
  }
  if (!giving) return new Set();
  // covers "all": every live record of the object, and only those. The ids are checked against
  // the object's live rows (its published ones, for an object the public reads as published), so
  // a trashed, unpublished or made-up id is never answered "held" (review of 32a).
  const object = query.object;
  const view =
    object.publishable && object.public && object.extension
      ? liveViewOf(object.name)
      : object.source;
  const live = await sql<{
    id: string;
  }>`SELECT id FROM ${sql.table(view)} WHERE id IN ${jsonList(query.ids)}`.execute(query.db);
  return new Set(live.rows.map((r) => String(r.id)));
}

registerAccessSource(SUBSCRIPTION_ACCESS_KIND, { holders, problems });
