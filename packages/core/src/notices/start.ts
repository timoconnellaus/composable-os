// Sending a notice (stage 188, ADR 2480): who hears is worked out as it goes, one row each, and the
// minute's step (send.ts) sends them and follows what came of it (follow.ts).
import type { CoreDatabase } from "@composable-os/db";
import { jsonColumn } from "@composable-os/db";
import type { Insertable, Kysely, Selectable } from "kysely";
import { paperCopyAddress } from "../agreements/copy.ts";
import { isMinor, peopleFacts } from "../agreements/due.ts";
import { visitAddress } from "../guests/told.ts";
import { newId } from "../ids.ts";
import type { HandlerContext } from "../operation.ts";
import { loadTimezone } from "../settings.ts";
import { type Audience, type Hearer, hearersOf } from "./audience.ts";
import { judgeRiders, type RiseAnswer, type RiseRow, ridersOf } from "./rise.ts";

type Db = Kysely<CoreDatabase>;
export type NoticeRow = Selectable<CoreDatabase["core_notice"]>;
export type NoticePersonRow = Selectable<CoreDatabase["core_notice_person"]>;
type NewPerson = Insertable<CoreDatabase["core_notice_person"]>;

export const NOTICE_CHANNELS = ["app", "email", "text"] as const;
export type NoticeChannel = (typeof NOTICE_CHANNELS)[number];

export const channelsOf = (notice: Pick<NoticeRow, "channels">) =>
  jsonColumn(notice.channels) as NoticeChannel[];

const ROWS_A_WRITE = 200;

/** The key of one send to one person; a later send has its own. */
export const sendKey = (row: { id: string; sends: number | string | bigint }) =>
  `notice:${row.id}:${row.sends}`;

/** Queues a person's sends on the channels a notice goes by. A guest's is always the email. */
export async function queueSends(
  ctx: HandlerContext,
  channels: readonly NoticeChannel[],
  person: { id: string; personId: string; sends: number; visitId?: string | null | undefined },
): Promise<void> {
  if (!channels.includes("email") && !person.visitId) return;
  const address = person.visitId
    ? await visitAddress(ctx.db, person.visitId)
    : await paperCopyAddress(ctx.db, person.personId);
  if (!address) return;
  const id = newId("noticeMail");
  ctx.write(
    ctx.db.insertInto("core_notice_mail").values({
      id,
      recipient_id: person.id,
      to_address: address,
      state: "queued",
      send_key: sendKey(person),
      next_at: ctx.now,
      created_at: ctx.now,
    }),
  );
}

export const queuedOn = (
  channels: readonly NoticeChannel[],
  now: string,
  visitId?: string | null | undefined,
) =>
  ({
    app_state: channels.includes("app") && !visitId ? "queued" : null,
    text_state: channels.includes("text") && !visitId ? "queued" : null,
    next_at: now,
  }) as const;

async function writePeople(
  ctx: HandlerContext,
  channels: readonly NoticeChannel[],
  rows: NewPerson[],
): Promise<void> {
  for (let i = 0; i < rows.length; i += ROWS_A_WRITE) {
    ctx.write(ctx.db.insertInto("core_notice_person").values(rows.slice(i, i + ROWS_A_WRITE)));
  }
  for (const row of rows) {
    if (row.state === "queued") {
      const { id, person_id: personId, visit_id: visitId } = row;
      await queueSends(ctx, channels, { id, personId, sends: 1, visitId });
    }
  }
}

/** The row a membership's answer makes: told now, looked at again later, or left out. */
export const rowOf = (
  answer: RiseAnswer,
  channels: readonly NoticeChannel[],
  now: string,
): Pick<NewPerson, "state" | "reason" | "facts" | "app_state" | "text_state" | "next_at"> =>
  answer.tell === "now"
    ? {
        state: "queued",
        reason: null,
        facts: JSON.stringify(answer.facts),
        ...queuedOn(channels, now),
      }
    : {
        state: answer.tell === "later" ? "waiting" : "left_out",
        reason: answer.reason,
        facts: null,
        app_state: null,
        text_state: null,
        next_at: answer.tell === "later" ? answer.again : null,
      };

/** Everyone a price's notice is about, one for each membership on it. */
async function startRise(ctx: HandlerContext, notice: NoticeRow, rise: RiseRow): Promise<number> {
  const channels = channelsOf(notice);
  const { timezone } = await loadTimezone(ctx.db);
  const subs = await ridersOf(ctx.db, rise);
  const answers = await judgeRiders(ctx.db, rise, subs, ctx.now, timezone);
  const holders = subs.flatMap((s) => (s.holder_person_id ? [s.holder_person_id] : []));
  const facts = await peopleFacts(ctx.db, holders, ctx.now);
  const rows: NewPerson[] = [];
  for (const sub of subs) {
    const answer = answers.get(sub.id);
    if (!answer?.payer) continue;
    const holder = sub.holder_person_id;
    const held = holder && holder !== answer.payer ? facts.get(holder) : undefined;
    rows.push({
      id: newId("noticePerson"),
      notice_id: notice.id,
      person_id: answer.payer,
      about_id: held && isMinor(held) ? holder : null,
      subscription_id: sub.id,
      created_at: ctx.now,
      ...rowOf(answer, channels, ctx.now),
    });
  }
  await writePeople(ctx, channels, rows);
  return rows.filter((r) => r.state === "queued").length;
}

/** Writes who hears a notice, and queues their sends. Returns how many are told now. */
export async function startNotice(
  ctx: HandlerContext,
  notice: NoticeRow,
  rise: RiseRow | null,
): Promise<number> {
  if (rise) return startRise(ctx, notice, rise);
  const channels = channelsOf(notice);
  const audience = jsonColumn(notice.audience) as Audience;
  const { hearers, noParent } = await hearersOf(ctx.db, audience, ctx.now);
  await writePeople(ctx, channels, [
    ...hearers.map((h) => ({
      id: newId("noticePerson"),
      notice_id: notice.id,
      person_id: h.personId,
      about_id: h.aboutId,
      visit_id: h.visitId ?? null,
      subscription_id: null,
      state: "queued" as const,
      created_at: ctx.now,
      ...queuedOn(channels, ctx.now, h.visitId),
    })),
    // Kept, so staff see who still has to be told another way. Never sent to.
    ...noParent.map((child) => ({
      id: newId("noticePerson"),
      notice_id: notice.id,
      person_id: child,
      subscription_id: null,
      state: "not_told" as const,
      reason: "no_parent",
      created_at: ctx.now,
    })),
  ]);
  return hearers.length;
}

export async function loadRise(db: Db, noticeId: string): Promise<RiseRow | null> {
  return (
    (await db
      .selectFrom("core_price_rise")
      .selectAll()
      .where("notice_id", "=", noticeId)
      .executeTakeFirst()) ?? null
  );
}

export type { Hearer };
