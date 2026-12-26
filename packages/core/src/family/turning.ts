// A child who turns 18 (stage 163, ADR 2234): their parent's access ends that day, by itself, unless
// the grown child says it may stay. The seam reads the birthday (`core_person_link_open`), so
// nothing here has to run on time for a parent to stop reading; this tells the family beforehand and
// on the day, and writes the end on the link for its history. Who pays does not change: a plan a
// parent pays for carries on until one of them changes it.
import { sql } from "kysely";
import { loadAgeSettings } from "../ages/settings.ts";
import { businessDayAt } from "../ages/store.ts";
import { paperCopyAddress } from "../agreements/copy.ts";
import { ForbiddenError, NotFoundError } from "../errors.ts";
import type { HandlerContext } from "../operation.ts";
import { SYSTEM_USER } from "../users.ts";
import { GUARDIAN_LINK } from "../visibility/guardians.ts";
import { birthdayAt, queueFamilyMail, TURNED_18 } from "./mail.ts";

export const ADULT = 18;
const LINKS_A_SWEEP = 50;

/** The host's step: tells families whose child is nearly 18, and ends the links of those who are. */
export async function sweepTurning(
  ctx: HandlerContext,
): Promise<{ told: number; ended: number; mails: string[] }> {
  const { db } = ctx;
  const { tellWeeks } = await loadAgeSettings(db);
  const today = await businessDayAt(db, ctx.now);
  const until = new Date(Date.parse(`${today}T00:00:00Z`) + tellWeeks * 7 * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const rows = await db
    .selectFrom("core_person_link as l")
    .innerJoin("core_person_birth_date as b", "b.person_id", "l.dependant_id")
    .innerJoin("core_person as d", "d.id", "l.dependant_id")
    .innerJoin("core_person as g", "g.id", "l.guardian_id")
    .select(["l.id", "l.guardian_id", "l.dependant_id", "l.told_at", "b.birth_date"])
    .where("l.kind", "=", GUARDIAN_LINK)
    .where("l.ended_at", "is", null)
    .where("l.kept_at", "is", null)
    .where("d.deleted_at", "is", null)
    .where("g.deleted_at", "is", null)
    // One day wide of it for 29 February.
    .where("b.birth_date", "<=", birthdayAt(until, -ADULT))
    .where((eb) =>
      eb.or([eb("l.told_at", "is", null), eb("b.birth_date", "<=", birthdayAt(today, -ADULT))]),
    )
    .orderBy("b.birth_date")
    .orderBy("l.id")
    .limit(LINKS_A_SWEEP)
    .execute();
  const out = { told: 0, ended: 0, mails: [] as string[] };
  for (const row of rows) {
    const birthday = birthdayAt(row.birth_date, ADULT);
    const grown = birthday <= today;
    if (!grown && (row.told_at !== null || birthday > until)) continue;
    ctx.write(
      grown
        ? db
            .updateTable("core_person_link")
            .set({ ended_at: ctx.now, ended_by: SYSTEM_USER.id, end_reason: TURNED_18 })
            .where("id", "=", row.id)
            .where("ended_at", "is", null)
            .where("kept_at", "is", null)
        : db
            .updateTable("core_person_link")
            .set({ told_at: ctx.now })
            .where("id", "=", row.id)
            .where("told_at", "is", null),
    );
    if (grown) out.ended += 1;
    else out.told += 1;
    const parent = await paperCopyAddress(db, row.guardian_id);
    const child = await paperCopyAddress(db, row.dependant_id);
    for (const [personId, to] of [
      [row.guardian_id, parent],
      // An address the parent and the child share says it once, to the parent.
      [row.dependant_id, child === parent ? null : child],
    ] as const) {
      if (!to) continue;
      out.mails.push(
        queueFamilyMail(ctx, {
          what: grown ? "turned_18" : "turning_18",
          childId: row.dependant_id,
          personId,
          subjectId: row.id,
          to,
        }),
      );
    }
  }
  return out;
}

/**
 * The grown child says whether a parent may keep seeing and booking for them: from the weeks before
 * their 18th birthday, and any time after. It may open a link their birthday closed, never one staff
 * or anyone else ended.
 */
export async function keepParent(
  ctx: HandlerContext,
  childId: string,
  guardianId: string,
  keep: boolean,
): Promise<void> {
  const { db } = ctx;
  const link = await db
    .selectFrom("core_person_link as l")
    .innerJoin("core_person as g", "g.id", "l.guardian_id")
    .select(["l.id", "l.ended_at"])
    .where("l.guardian_id", "=", guardianId)
    .where("l.dependant_id", "=", childId)
    .where("l.kind", "=", GUARDIAN_LINK)
    .where("g.deleted_at", "is", null)
    .where((eb) => eb.or([eb("l.ended_at", "is", null), eb("l.end_reason", "=", TURNED_18)]))
    .orderBy(sql`l.ended_at IS NOT NULL`)
    .orderBy("l.created_at", "desc")
    .limit(1)
    .executeTakeFirst();
  if (!link) throw new NotFoundError("person", guardianId);
  if (!(await nearlyGrown(ctx, childId))) {
    throw new ForbiddenError("You can choose this when you are nearly 18.", {
      rule: "family_not_grown",
    });
  }
  ctx.write(
    keep
      ? db
          .updateTable("core_person_link")
          .set({ kept_at: ctx.now, ended_at: null, ended_by: null, end_reason: null })
          .where("id", "=", link.id)
      : db
          .updateTable("core_person_link")
          .set({
            kept_at: null,
            // Said no after the birthday: it ends now, by the same rule.
            ...((await isGrown(ctx, childId))
              ? {
                  ended_at: link.ended_at ?? ctx.now,
                  ended_by: SYSTEM_USER.id,
                  end_reason: TURNED_18,
                }
              : {}),
          })
          .where("id", "=", link.id),
  );
  ctx.postActivity({
    subject: keep ? "Guardian kept after 18" : "Guardian not kept after 18",
    payload: { kind: "person_link", action: keep ? "kept" : "ended", linkId: link.id },
    links: [
      { object: "person", id: guardianId },
      { object: "person", id: childId },
    ],
  });
}

async function eighteenth(ctx: HandlerContext, personId: string): Promise<string | null> {
  const row = await ctx.db
    .selectFrom("core_person_birth_date")
    .select("birth_date")
    .where("person_id", "=", personId)
    .executeTakeFirst();
  return row ? birthdayAt(row.birth_date, ADULT) : null;
}

/** 18 today or before, on the business's own day. No date held: not known to be. */
export async function isGrown(ctx: HandlerContext, personId: string): Promise<boolean> {
  const day = await eighteenth(ctx, personId);
  return day !== null && day <= (await businessDayAt(ctx.db, ctx.now));
}

/** 18, or inside the weeks before it that the family is told in. */
export async function nearlyGrown(ctx: HandlerContext, personId: string): Promise<boolean> {
  const day = await eighteenth(ctx, personId);
  if (!day) return false;
  const { tellWeeks } = await loadAgeSettings(ctx.db);
  const soon = new Date(Date.parse(ctx.now) + tellWeeks * 7 * 86_400_000).toISOString();
  return day <= (await businessDayAt(ctx.db, soon));
}
