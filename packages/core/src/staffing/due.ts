// The roster's minute-cron work (stage 45 step 3, ADRs 0623 and 0624), run as the host through
// `staffing.due`:
//
// - **Lapsing**: an open offer whose shift starts within the cut-off lapses (the offerer is told it
//   is still theirs; the rosterers are told), and one whose shift is gone, in the Trash or no
//   longer live is cancelled. With nothing open it is one indexed read.
// - **The daily uncovered notice**: once a local day, from 07:00 in the organisation's zone, the
//   rosterers are told every live shift with nobody on it in the uncovered window, if any.
// - **Finish missing** (stage 58, ADR 0850): an entry left open past its shift's end and the
//   setting's hours (or long after its start with no shift) is marked so and its person told to
//   enter their finish. No finish is invented.
// - **The daily summary of time waiting** (stage 58 step 5, ADR 0851): once a local day, from
//   07:00, each approver hears how many time entries wait for them and whose, in one notice, not
//   one per entry. No time, note or reason is in it.
// - **Certificates about to end** (stage 186, ADR 2460): once a local day, from 07:00, whoever
//   holds one that ends within the reminders' days is told, and whoever rosters where they work.
import { type CoreDatabase, jsonColumn } from "@composable-os/db";
import { formatDay } from "@composable-os/sdk/display";
import { type Kysely, sql } from "kysely";
import { ident } from "../extensions/naming.ts";
import { objectTableOf } from "../extensions/schema.ts";
import { listObjects } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import { jsonList } from "../records/common.ts";
import { loadGeneralSettings } from "../settings.ts";
import { localParts } from "../time/local.ts";
import { locationsOf, sharePlace } from "../user-locations.ts";
import { shiftTitle, shiftZone } from "./changes.ts";
import { loadShift } from "./index.ts";
import { endOfferStatement, pastCutoff, whenOf } from "./offers.ts";
import {
  certificateSettings,
  queueNotice,
  rosterers,
  rosterNumbers,
  shiftLink,
  staffName,
  timeSettings,
} from "./rosterers.ts";
import { epochSeconds } from "./sql.ts";
import {
  addDays,
  finishMissing,
  finishNotMissing,
  missingFinishes,
  RANGE_MAX_DAYS,
} from "./time.ts";

/** The most open offers one tick looks at. */
const OFFERS_PER_TICK = 50;
/** The local hour the daily uncovered notice is sent from (guess). */
const DAILY_NOTICE_HOUR = 7;
/** The most uncovered shifts one read returns, per object. */
const UNCOVERED_MAX = 200;

export interface UncoveredShift {
  object: string;
  id: string;
  title: string;
  startsAt: string;
  endsAt: string | null;
}

const column = (object: ObjectDefinition, field: string | undefined) =>
  (field && object.fields.find((f) => f.name === field)?.column) || null;

/**
 * Every live shift with nobody on it starting in [`from`, `until`) (unix seconds), in order of
 * start. Read through each staffed object's index on its person field (an uncovered shift's is
 * empty), so a long covered history is never read.
 */
export async function uncoveredShifts(
  ctx: Pick<HandlerContext, "db">,
  from: number,
  until: number,
): Promise<UncoveredShift[]> {
  const out: UncoveredShift[] = [];
  for (const object of listObjects()) {
    const def = object.staffed;
    const table = def ? objectTableOf(object.name) : undefined;
    const who = def ? column(object, def.who.field) : null;
    const starts = def ? column(object, def.starts) : null;
    const ends = def ? column(object, def.ends) : null;
    const state = column(object, object.states?.field);
    if (!def || !table || !who || !starts || !ends || !state) continue;
    const title = column(object, object.titleField);
    const startSeconds = sql.raw(epochSeconds(ident(starts)));
    const rows = await sql<{
      id: string;
      title: string | null;
      starts: string;
      ends: string | null;
    }>`SELECT id, ${title ? sql.ref(title) : sql`NULL`} AS title, ${sql.ref(starts)} AS starts, ${sql.ref(
      ends,
    )} AS ends FROM ${sql.table(table)} WHERE ${sql.ref(who)} IS NULL AND deleted_at IS NULL AND ${sql.ref(
      state,
    )} IN (${sql.join(def.live.map((s) => sql`${s}`))}) AND ${startSeconds} >= ${from} AND ${startSeconds} < ${until} ORDER BY ${sql.ref(
      starts,
    )}, id LIMIT ${UNCOVERED_MAX}`.execute(ctx.db);
    for (const row of rows.rows) {
      out.push({
        object: object.name,
        id: row.id,
        title: row.title || object.label,
        startsAt: new Date(row.starts).toISOString(),
        endsAt: row.ends ? new Date(row.ends).toISOString() : null,
      });
    }
  }
  return out.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

/** The latest shift start whose offer has closed at `now` (unix seconds). */
const cutoffOf = (now: string, cutoffMinutes: number) =>
  Math.floor(Date.parse(now) / 1000) + cutoffMinutes * 60;

/** Open offers past their cut-off lapse; those whose shift is gone are cancelled. */
async function lapseOffers(
  ctx: HandlerContext,
  cutoffMinutes: number,
): Promise<{ lapsed: number; cancelled: number }> {
  // The offers whose cut-off has come, nearest first, by the index on their shift's start: however
  // many far ones are open, these are read.
  const open = await ctx.db
    .selectFrom("core_staff_offer")
    .selectAll()
    .where("state", "=", "open")
    .where("starts", "<=", cutoffOf(ctx.now, cutoffMinutes))
    .orderBy("starts")
    .orderBy("id")
    .limit(OFFERS_PER_TICK)
    .execute();
  let lapsed = 0;
  let cancelled = 0;
  let told: string[] | null = null;
  for (const offer of open) {
    const s = await loadShift(ctx, offer.object_type, offer.record_id);
    const link = shiftLink(offer.object_type, offer.record_id);
    if (!s || s.deleted || !s.shift.live) {
      ctx.write(endOfferStatement(ctx, offer.id, "cancelled", "The shift is no longer on."));
      cancelled += 1;
      continue;
    }
    if (!pastCutoff(s.shift.starts, ctx.now, cutoffMinutes)) continue;
    ctx.write(endOfferStatement(ctx, offer.id, "lapsed", "Nobody took it before the cut-off."));
    lapsed += 1;
    const title = shiftTitle(s.object, s.values);
    const when = await whenOf(ctx, s.shift.starts, shiftZone(s.object, s.values));
    if (offer.from_account) {
      await queueNotice(ctx, {
        to: [offer.from_account],
        title: `Nobody took your shift: ${title}`,
        body: `Nobody took ${title}, ${when}, before the offer closed. It is still yours to work.`,
        link,
      });
    }
    told ??= await rosterers(ctx.db);
    const who = s.shift.account ? await staffName(ctx.db, s.shift.account) : null;
    await queueNotice(ctx, {
      to: told.filter((r) => r !== offer.from_account),
      title: `An offered shift was not taken: ${title}`,
      body: who
        ? `Nobody took ${title}, ${when}, before the offer closed. ${who} is still on it.`
        : `Nobody took ${title}, ${when}, before the offer closed. It still has nobody on it.`,
      link,
    });
  }
  return { lapsed, cancelled };
}

/** Once a local day, from DAILY_NOTICE_HOUR: the rosterers hear of every uncovered shift ahead. */
async function dailyUncovered(ctx: HandlerContext, uncoveredDays: number): Promise<number> {
  if (!listObjects().some((o) => o.staffed)) return 0;
  const { timezone } = await loadGeneralSettings(ctx.db);
  const nowMs = Date.parse(ctx.now);
  const local = localParts(nowMs, timezone);
  if (local.hour < DAILY_NOTICE_HOUR) return 0;
  const ran = await ctx.db
    .selectFrom("core_staff_run")
    .select("last_date")
    .where("name", "=", "uncovered")
    .executeTakeFirst();
  if (ran && ran.last_date >= local.date) return 0;
  ctx.write(
    ctx.db
      .insertInto("core_staff_run")
      .values({ name: "uncovered", last_date: local.date })
      .onConflict((oc) => oc.column("name").doUpdateSet({ last_date: local.date })),
  );
  const now = Math.floor(nowMs / 1000);
  const shifts = await uncoveredShifts(ctx, now, now + uncoveredDays * 86_400);
  if (!shifts.length) return 0;
  const lines: string[] = [];
  for (const s of shifts.slice(0, 30)) {
    lines.push(`${s.title}, ${await whenOf(ctx, Date.parse(s.startsAt) / 1000, timezone)}`);
  }
  if (shifts.length > 30) lines.push(`and ${shifts.length - 30} more`);
  await queueNotice(ctx, {
    to: await rosterers(ctx.db),
    title: `${shifts.length} shift${shifts.length === 1 ? " has" : "s have"} nobody on ${shifts.length === 1 ? "it" : "them"} in the next ${uncoveredDays} days`,
    body: lines.join("\n"),
    dedupeKey: `staffing.uncovered.${local.date}`,
  });
  return shifts.length;
}

/** The run's name in core_staff_run for the certificates' reminders. */
const CERTIFICATES_RUN = "certificates";
/** The most certificates one day's reminders read. */
const REMINDERS_MAX = 500;

/** In `reminded`: whoever rosters was told that the new one is waiting to be checked. */
const RENEWAL_TOLD = -1;

/**
 * The checked certificates in date on `today` that end by `last`, with who holds them, but for one
 * whose renewal somebody has checked. `renewed`: its holder has added the new one, which counts
 * for nothing until it is checked.
 */
async function endingCertificates(db: Kysely<CoreDatabase>, today: string, last: string) {
  // One of the same certificate that ends later, checked or not.
  const newer = sql`FROM core_staff_certificate AS newer
    WHERE newer.account_id = h.account_id AND newer.certificate_id = h.certificate_id
      AND (newer.until_date IS NULL OR newer.until_date > h.until_date)`;
  return db
    .selectFrom("core_staff_certificate as h")
    .innerJoin("core_certificate as c", "c.id", "h.certificate_id")
    .innerJoin("core_user as u", "u.id", "h.account_id")
    .select(["h.id", "h.account_id", "h.until_date", "h.reminded", "c.name", "u.name as holder"])
    .select(["u.email", sql<boolean>`EXISTS (SELECT 1 ${newer})`.as("renewed")])
    .where("h.until_date", ">=", today)
    .where("h.until_date", "<=", last)
    .where("h.checked_at", "is not", null)
    .where("c.removed_at", "is", null)
    .where("u.deactivated_at", "is", null)
    .where(sql<boolean>`NOT EXISTS (SELECT 1 ${newer} AND newer.checked_at IS NOT NULL)`)
    .orderBy("h.until_date")
    .orderBy("h.id")
    .limit(REMINDERS_MAX)
    .execute();
}

/**
 * Once a local day, from DAILY_NOTICE_HOUR (stage 186, ADR 2460): each certificate that ends within
 * a reminder's days not yet sent is told to its holder, and to whoever rosters where they work, in
 * one notice each however many end. A holder who has added the new one is not reminded; whoever
 * rosters is told it waits to be checked, as soon as it does and again at each reminder. A person
 * only: no AI lists them.
 */
async function certificateReminders(ctx: HandlerContext): Promise<number> {
  const { timezone } = await loadGeneralSettings(ctx.db);
  const local = localParts(Date.parse(ctx.now), timezone);
  if (local.hour < DAILY_NOTICE_HOUR || (await ranToday(ctx.db, CERTIFICATES_RUN, local.date))) {
    return 0;
  }
  ctx.write(
    ctx.db
      .insertInto("core_staff_run")
      .values({ name: CERTIFICATES_RUN, last_date: local.date })
      .onConflict((oc) => oc.column("name").doUpdateSet({ last_date: local.date })),
  );
  const { remindDays } = await certificateSettings(ctx.db);
  const first = remindDays[0];
  if (!first) return 0;
  const ending = (await endingCertificates(ctx.db, local.date, addDays(local.date, first))).flatMap(
    (row) => {
      const until = row.until_date as string;
      const sent = remindedOf(row.reminded);
      // Every reminder whose day has come, sent as one: a certificate added late has two at once.
      const due = remindDays.filter((d) => until <= addDays(local.date, d) && !sent.includes(d));
      if (row.renewed && !sent.includes(RENEWAL_TOLD)) due.push(RENEWAL_TOLD);
      return due.length ? [{ ...row, until, sent: [...sent, ...due] }] : [];
    },
  );
  if (!ending.length) return 0;
  const told = await rosterers(ctx.db);
  const places = await locationsOf(ctx.db, [...told, ...ending.map((e) => e.account_id)]);
  for (const one of ending) {
    ctx.write(
      ctx.db
        .updateTable("core_staff_certificate")
        .set({ reminded: JSON.stringify(one.sent) })
        .where("id", "=", one.id),
    );
    if (one.renewed) continue;
    await queueNotice(ctx, {
      to: [one.account_id],
      title: `Your ${one.name} runs out on ${formatDay(one.until, { year: false })}`,
      body: "Add the new one under Your certificates.",
      humanOnly: true,
      dedupeKey: `staffing.certificate.${one.id}.${local.date}`,
    });
  }
  for (const rosterer of told) {
    const theirs = ending.filter(
      (e) => e.account_id !== rosterer && sharePlace(places, rosterer, e.account_id),
    );
    if (!theirs.length) continue;
    const line = (e: (typeof theirs)[number]) =>
      `${e.holder || e.email}'s ${e.name} runs out on ${formatDay(e.until)}${
        e.renewed ? ". The new one is waiting to be checked" : ""
      }`;
    const only = theirs.length === 1 ? theirs[0] : undefined;
    await queueNotice(ctx, {
      to: [rosterer],
      title: only ? line(only) : `${theirs.length} certificates run out soon`,
      body: only
        ? only.renewed
          ? "Check it before the old one ends."
          : "They have been reminded to add the new one."
        : [
            ...theirs.slice(0, 30).map(line),
            ...(theirs.length > 30 ? [`and ${theirs.length - 30} more`] : []),
          ].join("\n"),
      humanOnly: true,
      dedupeKey: `staffing.certificates.${local.date}`,
    });
  }
  return ending.length;
}

const remindedOf = (stored: unknown): number[] => {
  const list = jsonColumn(stored);
  return Array.isArray(list) ? list.filter((d): d is number => typeof d === "number") : [];
};

/** Whether the daily run `name` has run on the local date `today`. */
async function ranToday(db: Kysely<CoreDatabase>, name: string, today: string): Promise<boolean> {
  const ran = await db
    .selectFrom("core_staff_run")
    .select("last_date")
    .where("name", "=", name)
    .executeTakeFirst();
  return Boolean(ran && ran.last_date >= today);
}

/**
 * Whether the certificates' reminders are due: none written while nobody holds one that ends. A
 * daily notice need not be asked about every minute, so only an hour's first five are (more than
 * one, for a tick that is missed): an idle host's minutes cost a read less.
 */
async function certificatesDue(db: Kysely<CoreDatabase>, nowIso: string): Promise<boolean> {
  if (new Date(nowIso).getUTCMinutes() >= 5) return false;
  const any = await db
    .selectFrom("core_staff_certificate")
    .select("id")
    .where("until_date", "is not", null)
    .limit(1)
    .executeTakeFirst();
  if (!any) return false;
  const { timezone } = await loadGeneralSettings(db);
  const local = localParts(Date.parse(nowIso), timezone);
  return local.hour >= DAILY_NOTICE_HOUR && !(await ranToday(db, CERTIFICATES_RUN, local.date));
}

/** The run's name in core_staff_run for the daily summary of time waiting. */
const WAITING_RUN = "time_waiting";
/** The most people one summary names; the rest are counted. */
const WAITING_NAMED = 10;

/**
 * The first local date the daily summary counts: the waiting entries Time to approve shows by
 * default (the last RANGE_MAX_DAYS days), read through the index on their local date.
 */
const waitingFrom = (today: string) => addDays(today, -(RANGE_MAX_DAYS - 1));

/** Waiting entries per person dated from `from`. */
async function waitingByAccount(
  db: Kysely<CoreDatabase>,
  from: string,
): Promise<{ account: string; n: number }[]> {
  const rows = await db
    .selectFrom("core_time_entry")
    .select(["account_id as account", (eb) => eb.fn.countAll<number>().as("n")])
    .where("local_date", ">=", from)
    .where("state", "=", "waiting")
    .groupBy("account_id")
    .execute();
  return rows.map((r) => ({ account: r.account, n: Number(r.n) }));
}

/**
 * Once a local day, from DAILY_NOTICE_HOUR: each approver (whoever rosters, decision 12) is told
 * how many entries wait and whose, other than their own (an admin who is the only approver is told
 * their own too: they may approve it). One notice each, never one per entry; no time, note or
 * reason. Nothing when nothing waits.
 */
async function dailyWaiting(ctx: HandlerContext): Promise<number> {
  const { timezone } = await loadGeneralSettings(ctx.db);
  const local = localParts(Date.parse(ctx.now), timezone);
  if (local.hour < DAILY_NOTICE_HOUR) return 0;
  const ran = await ctx.db
    .selectFrom("core_staff_run")
    .select("last_date")
    .where("name", "=", WAITING_RUN)
    .executeTakeFirst();
  if (ran && ran.last_date >= local.date) return 0;
  ctx.write(
    ctx.db
      .insertInto("core_staff_run")
      .values({ name: WAITING_RUN, last_date: local.date })
      .onConflict((oc) => oc.column("name").doUpdateSet({ last_date: local.date })),
  );
  const waiting = await waitingByAccount(ctx.db, waitingFrom(local.date));
  if (!waiting.length) return 0;
  const approvers = await rosterers(ctx.db);
  if (!approvers.length) return 0;
  const roles = await ctx.db
    .selectFrom("core_user")
    .select(["id", "role"])
    .where("id", "in", jsonList(approvers))
    .execute();
  const admin = new Set(roles.filter((r) => r.role === "admin").map((r) => r.id));
  const names = new Map<string, string>();
  for (const w of waiting) names.set(w.account, await staffName(ctx.db, w.account));
  // Most first, then by name: the same order every morning.
  waiting.sort(
    (a, b) => b.n - a.n || (names.get(a.account) ?? "").localeCompare(names.get(b.account) ?? ""),
  );
  for (const approver of approvers) {
    const alone = approvers.length === 1 && admin.has(approver);
    const theirs = waiting.filter((w) => alone || w.account !== approver);
    const total = theirs.reduce((n, w) => n + w.n, 0);
    if (!total) continue;
    const named = theirs
      .slice(0, WAITING_NAMED)
      .map((w) => `${names.get(w.account) ?? "Someone"} (${w.n})`);
    const more = theirs.length - named.length;
    const parts = more ? [...named, `${more} more ${more === 1 ? "person" : "people"}`] : named;
    const from =
      parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
    await queueNotice(ctx, {
      to: [approver],
      title: `${total} time ${total === 1 ? "entry waits" : "entries wait"} for approval`,
      body: `From ${from}. ${total === 1 ? "Approve it, or send it back" : "Approve them, or send them back"}, in Time to approve.`,
      humanOnly: true,
      dedupeKey: `staffing.timeWaiting.${local.date}`,
    });
  }
  return waiting.reduce((n, w) => n + w.n, 0);
}

/** Whether an open time entry's finish is missing now: only when one has been open an hour. */
async function finishMissingDue(db: Kysely<CoreDatabase>, nowIso: string): Promise<boolean> {
  const now = Math.floor(Date.parse(nowIso) / 1000);
  const open = await db
    .selectFrom("core_time_entry")
    .select("id")
    .where("ends", "is", null)
    .where(finishNotMissing())
    .where("starts", "<=", now - 3600)
    .limit(1)
    .executeTakeFirst();
  if (!open) return false;
  const { finishMissingHours } = await timeSettings(db);
  return (await missingFinishes(db, now, finishMissingHours, 1)).length > 0;
}

/**
 * Whether the daily summary of time waiting is due: from DAILY_NOTICE_HOUR, not yet run today,
 * and either the business records time or an entry waits (one indexed probe). A business that
 * does not record time writes nothing.
 */
async function waitingSummaryDue(db: Kysely<CoreDatabase>, nowIso: string): Promise<boolean> {
  const { timezone } = await loadGeneralSettings(db);
  const local = localParts(Date.parse(nowIso), timezone);
  if (local.hour < DAILY_NOTICE_HOUR) return false;
  const ran = await db
    .selectFrom("core_staff_run")
    .select("last_date")
    .where("name", "=", WAITING_RUN)
    .executeTakeFirst();
  if (ran && ran.last_date >= local.date) return false;
  const waits = await db
    .selectFrom("core_time_entry")
    .select("id")
    .where("local_date", ">=", waitingFrom(local.date))
    .where("state", "=", "waiting")
    .limit(1)
    .executeTakeFirst();
  return waits !== undefined || (await timeSettings(db)).recordsTime;
}

/**
 * Whether the minute cron has roster work now (read outside any operation, so a quiet minute
 * writes nothing, not even an audit row): an open offer past its cut-off or whose shift is gone,
 * the daily notice due, or an open time entry whose finish is missing.
 */
export async function staffingWorkDue(db: Kysely<CoreDatabase>, nowIso: string): Promise<boolean> {
  if (await finishMissingDue(db, nowIso)) return true;
  if (await waitingSummaryDue(db, nowIso)) return true;
  if (await certificatesDue(db, nowIso)) return true;
  if (!listObjects().some((o) => o.staffed)) return false;
  const due = await db
    .selectFrom("core_staff_offer")
    .select("id")
    .where("state", "=", "open")
    .where("starts", "<=", cutoffOf(nowIso, (await rosterNumbers(db)).cutoffMinutes))
    .limit(1)
    .executeTakeFirst();
  if (due) return true;
  const { timezone } = await loadGeneralSettings(db);
  const local = localParts(Date.parse(nowIso), timezone);
  if (local.hour < DAILY_NOTICE_HOUR) return false;
  const ran = await db
    .selectFrom("core_staff_run")
    .select("last_date")
    .where("name", "=", "uncovered")
    .executeTakeFirst();
  return !ran || ran.last_date < local.date;
}

/** The minute cron's roster work, in the caller's batch. */
export async function staffingDue(ctx: HandlerContext): Promise<{
  lapsed: number;
  cancelled: number;
  uncovered: number;
  finishMissing: number;
  waiting: number;
  certificates: number;
}> {
  const numbers = await rosterNumbers(ctx.db);
  const { lapsed, cancelled } = await lapseOffers(ctx, numbers.cutoffMinutes);
  const uncovered = await dailyUncovered(ctx, numbers.uncoveredDays);
  const missing = await finishMissing(ctx, (await timeSettings(ctx.db)).finishMissingHours);
  const waiting = await dailyWaiting(ctx);
  const certificates = await certificateReminders(ctx);
  return { lapsed, cancelled, uncovered, finishMissing: missing, waiting, certificates };
}
