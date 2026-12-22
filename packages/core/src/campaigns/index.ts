// Campaigns (stage 103 step 7, ADR 1370 decision 13): one text a person writes once for many
// people. The host's own, kept apart from whatever worked out who the people are.
//
// - Who a campaign goes to is the caller's list of people (a pack's tool reads its own records:
//   a pipeline, a step, a source). Whether the text may go to each is decided here, person by
//   person, by the decision a follow-up's text asks (`followUpDecision` with no answering text):
//   the words filled and two texts at most, the number, a STOP, the person's yes to offers by
//   text, quiet hours, and the limit shared with follow-ups.
// - A person the text may not go to is left out and listed with why. Nothing waits: a campaign
//   is not sent later to someone who was over the limit.
// - `sendCampaign` writes the campaign and every person's row, then sends a first batch; the
//   minute's step (`runCampaignsDue`) sends what is left, a bounded number a minute.
// - A campaign is not sent in quiet hours: the person sending is told when they end.
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import {
  type FollowUpDecision,
  type FollowUpReason,
  type FollowUpSettings,
  followUpDecision,
  IN_TRASH,
  loadFollowUpSettings,
  reserveOutreach,
  settleStuckOutreach,
} from "../follow-ups/index.ts";
import { newId } from "../ids.ts";
import type { IntegrationRuntime } from "../integrations/runtime.ts";
import { deliverText } from "../texts/send.ts";

type Db = Kysely<CoreDatabase>;

/** The most people one campaign names. */
export const CAMPAIGN_MAX_PEOPLE = 500;
/** How many texts the request that sends a campaign sends itself; the minute's step sends the rest. */
export const CAMPAIGN_FIRST_BATCH = 25;
/** How many texts of campaigns one minute sends. */
export const CAMPAIGN_MINUTE_BATCH = 50;

export const CAMPAIGN_REASONS = [
  "left_out",
  "no_consent",
  "said_no",
  "stopped_texts",
  "no_number",
  "texts_off",
  "not_set_up",
  "too_long",
  "missing_detail",
  "child",
  "over_limit",
  "failed",
] as const;
export type CampaignReason = (typeof CAMPAIGN_REASONS)[number];

/** What the host answers for one person a campaign names. */
export type CampaignAnswer =
  | {
      goes: true;
      body: string;
      segments: number;
      decided: Extract<FollowUpDecision, { send: true }>;
    }
  | { goes: false; quietUntil: string }
  | { goes: false; reason: CampaignReason; detail: string };

/** The reasons a follow-up is refused that a campaign can meet. */
const fromFollowUp = (reason: FollowUpReason): CampaignReason =>
  (CAMPAIGN_REASONS as readonly string[]).includes(reason) ? (reason as CampaignReason) : "failed";

/**
 * Whether a campaign's text may go to one person now, and as what words. Quiet hours are answered
 * apart: they hold the whole campaign, not one person.
 */
export async function campaignAnswer(
  db: Db,
  text: { personId: string; words: string; userId: string | null },
  now: string,
  settings?: FollowUpSettings,
): Promise<CampaignAnswer> {
  const decided = await followUpDecision(
    db,
    { personId: text.personId, words: text.words, answers: false, ownerId: text.userId },
    now,
    settings,
  );
  if (decided.send) {
    return { goes: true, body: decided.body, segments: decided.segments, decided };
  }
  if ("reason" in decided) {
    return { goes: false, reason: fromFollowUp(decided.reason), detail: decided.detail };
  }
  if (decided.why === "quiet_hours") return { goes: false, quietUntil: decided.wait };
  return {
    goes: false,
    reason: "over_limit",
    detail:
      decided.why === "day"
        ? "they have had a text from a follow-up or a campaign today"
        : "they have had this week's texts from follow-ups and campaigns",
  };
}

interface SendDeps {
  db: Db;
  integrations: IntegrationRuntime | undefined;
}

async function settle(
  db: Db,
  key: { campaignId: string; personId: string },
  from: "pending" | "sending",
  values: {
    outcome: "pending" | "sent" | "left_out" | "failed";
    reason?: CampaignReason | null;
    detail?: string | null;
    text_id?: string | null;
  },
  now: string,
) {
  await db
    .updateTable("core_campaign_recipient")
    .set({
      outcome: values.outcome,
      reason: values.reason ?? null,
      detail: values.detail?.slice(0, 500) ?? null,
      text_id: values.text_id ?? null,
      settled_at: values.outcome === "pending" ? null : now,
    })
    .where("campaign_id", "=", key.campaignId)
    .where("person_id", "=", key.personId)
    .where("outcome", "=", from)
    .execute();
}

/**
 * Sends up to `limit` texts of campaigns that are still to go, oldest campaign first (of one
 * campaign, with `campaignId`). Every check is asked again at this moment. Each row is claimed
 * first, so two runs send one text. Quiet hours stop the run and leave the rest for later.
 */
export async function runCampaignsDue(
  deps: SendDeps,
  now = new Date().toISOString(),
  limit = CAMPAIGN_MINUTE_BATCH,
  campaignId?: string,
): Promise<{ sent: number; leftOut: number; failed: number }> {
  const out = { sent: 0, leftOut: 0, failed: 0 };
  const { db } = deps;
  // The minute's step also settles what a host that stopped left sending.
  if (!campaignId) await settleStuckOutreach(db, now);
  let pending = db
    .selectFrom("core_campaign_recipient as r")
    .innerJoin("core_campaign as c", "c.id", "r.campaign_id")
    .select(["r.campaign_id", "r.person_id", "c.name", "c.words", "c.sent_by"])
    .where("r.outcome", "=", "pending")
    .orderBy("c.seq")
    .orderBy("r.person_id")
    .limit(limit);
  if (campaignId) pending = pending.where("r.campaign_id", "=", campaignId);
  const rows = await pending.execute();
  if (!rows.length) return out;
  const settings = await loadFollowUpSettings(db);
  for (const row of rows) {
    const key = { campaignId: row.campaign_id, personId: row.person_id };
    const claimed = await db
      .updateTable("core_campaign_recipient")
      // While it is sending, `settled_at` is when it was claimed: a host that stops leaves it
      // for `settleStuckOutreach`.
      .set({ outcome: "sending", settled_at: now })
      .where("campaign_id", "=", key.campaignId)
      .where("person_id", "=", key.personId)
      .where("outcome", "=", "pending")
      .executeTakeFirst();
    if (!Number(claimed.numUpdatedRows)) continue;
    const answer = await campaignAnswer(
      db,
      { personId: row.person_id, words: row.words, userId: row.sent_by },
      now,
      settings,
    );
    if (!answer.goes && "quietUntil" in answer) {
      await settle(db, key, "sending", { outcome: "pending" }, now);
      break;
    }
    if (!answer.goes) {
      // Moved to the Trash since the campaign was sent: it did not go, and is not a choice of theirs.
      const failed = answer.detail === IN_TRASH;
      await settle(
        db,
        key,
        "sending",
        { outcome: failed ? "failed" : "left_out", reason: answer.reason, detail: answer.detail },
        now,
      );
      if (failed) out.failed += 1;
      else out.leftOut += 1;
      continue;
    }
    const textId = newId("textMessage");
    const text = {
      id: textId,
      personId: row.person_id,
      userId: row.sent_by,
      body: answer.body,
      segments: answer.segments,
      source: "campaign" as const,
      sourceRef: row.campaign_id,
      sourceLabel: row.name,
    };
    // The limit is held as the row is written: another send that reached the person in this
    // moment leaves them out here.
    const room = await reserveOutreach(
      db,
      { ...text, numberHash: answer.decided.standing.numberHash },
      settings.weekLimit,
      now,
    );
    if (!room) {
      await settle(
        db,
        key,
        "sending",
        {
          outcome: "left_out",
          reason: "over_limit",
          detail: "another text reached them at the same moment",
        },
        now,
      );
      out.leftOut += 1;
      continue;
    }
    const result = await deliverText(
      { db, integrations: deps.integrations },
      { ...text, existing: true },
      answer.decided.standing,
      now,
    );
    if (result.status === "sent") {
      await settle(db, key, "sending", { outcome: "sent", text_id: textId }, now);
      out.sent += 1;
      continue;
    }
    const detail =
      result.status === "refused"
        ? result.refusal.detail
        : (("error" in result ? result.error : null) ?? "the text did not go");
    await settle(db, key, "sending", { outcome: "failed", reason: "failed", detail }, now);
    out.failed += 1;
  }
  return out;
}

export type CampaignSent =
  | { status: "quiet_hours"; until: string }
  | { status: "sent"; id: string; sent: number; pending: number; leftOut: number; failed: number };

/**
 * A person sends a campaign. Each person named is decided now and written with the campaign:
 * left out with why, or to go. A first batch goes at once and the minute's step sends the rest.
 * In quiet hours nothing is written.
 */
export async function sendCampaign(
  deps: SendDeps,
  campaign: { name: string; words: string; people: readonly string[]; leaveOut: readonly string[] },
  userId: string,
  now = new Date().toISOString(),
): Promise<CampaignSent> {
  const { db } = deps;
  const settings = await loadFollowUpSettings(db);
  const left = new Set(campaign.leaveOut);
  const people = [...new Set(campaign.people)];
  const rows: {
    person_id: string;
    outcome: "pending" | "left_out";
    reason: CampaignReason | null;
    detail: string | null;
  }[] = [];
  for (const personId of people) {
    if (left.has(personId)) {
      rows.push({ person_id: personId, outcome: "left_out", reason: "left_out", detail: null });
      continue;
    }
    const answer = await campaignAnswer(
      db,
      { personId, words: campaign.words, userId },
      now,
      settings,
    );
    if (answer.goes) {
      rows.push({ person_id: personId, outcome: "pending", reason: null, detail: null });
    } else if ("quietUntil" in answer) {
      return { status: "quiet_hours", until: answer.quietUntil };
    } else {
      rows.push({
        person_id: personId,
        outcome: "left_out",
        reason: answer.reason,
        detail: answer.detail.slice(0, 500),
      });
    }
  }
  const id = newId("campaign");
  await db
    .insertInto("core_campaign")
    .values({
      id,
      name: campaign.name,
      words: campaign.words,
      sent_by: userId,
      sent_at: now,
      created_at: now,
    })
    .execute();
  if (rows.length) {
    await db
      .insertInto("core_campaign_recipient")
      .values(
        rows.map((row) => ({
          campaign_id: id,
          ...row,
          settled_at: row.outcome === "left_out" ? now : null,
        })),
      )
      .execute();
  }
  const first = await runCampaignsDue(deps, now, CAMPAIGN_FIRST_BATCH, id);
  const toGo = rows.filter((row) => row.outcome === "pending").length;
  return {
    status: "sent",
    id,
    sent: first.sent,
    pending: toGo - first.sent - first.leftOut - first.failed,
    leftOut: rows.length - toGo + first.leftOut,
    failed: first.failed,
  };
}
