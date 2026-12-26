import { type CoreDatabase, flag, jsonColumn } from "@composable-os/db";
import { essentialOf, ROUTINE_DAILY_CAP } from "@composable-os/sdk";
import { sql, type Updateable } from "kysely";
import { CHAT_ALERT, chatAlertKind } from "../chat/alerts.ts";
import { registerRefusal } from "../contact/decide.ts";
import { addressHash, suppressed } from "../contact/suppression.ts";
import { ensureLink, linkToken, personalLinkUrl, withdrawLink } from "../intake/links.ts";
import { notifyStatements } from "../notifications/send.ts";
import { type RoutineKind, routineKinds } from "./kinds.ts";
import {
  type FormLinkPlan,
  LINK_NEEDS_ROUTINE,
  linkFormNow,
  PERSONAL_LINK_PLACEHOLDER,
} from "./links.ts";
import type { Db } from "./records.ts";
import {
  loadRoutineMailSettings,
  type RoutineMailSettings,
  replyToOf,
  siteOriginOf,
} from "./settings.ts";
import { stopLinkOf, stopScopeOf } from "./stop.ts";

// ---------------------------------------------------------------------------------------------
// The integration host's side: the row it sends, and what became of it

export interface RoutineMailRow {
  id: string;
  kind: string;
  routine: boolean;
  /** Not yet turned on (D1): an ordinary send, decided by the policy as before routine mail. */
  ordinary: boolean;
  heldReason: string | null;
  /** Null for a host kind's row (ADR 0670): host code asked for it, not an automation. */
  automationId: string | null;
  runId: string | null;
  extensionId: string;
  message: {
    to: string[];
    subject: string;
    text: string;
    relatedRecords: string[];
    calendar?: unknown;
    /**
     * The one-tap stop of a stoppable email (ADR 0675): the email gatekeeper sets the
     * List-Unsubscribe and List-Unsubscribe-Post headers to it, for the host's routine mail only.
     */
    listUnsubscribe?: string;
    /** The business's own reply address (`replyTo` in the settings, a human admin's). */
    replyTo?: string;
  };
}

/**
 * Asks the register again at the moment of sending (ADR 0675): a choice made, a stop taken or an
 * address suppressed since the row was prepared. Null when it may go, else why not.
 */
async function consentAtSend(
  db: Db,
  row: {
    recipient_person_id: string | null;
    recipient: string;
    recipient_key?: string;
    channel: string;
  },
  kind: RoutineKind | null,
): Promise<string | null> {
  const channel = row.channel === "text" || row.channel === "push" ? row.channel : "email";
  if (kind && row.recipient_person_id) {
    const refused = await registerRefusal(db, {
      person: row.recipient_person_id,
      channel,
      purpose: kind.spec.purpose ?? "account",
      kind: kind.id,
      essential: essentialOf(kind.spec),
    });
    if (refused && !refused.send) return refused.detail;
  }
  if (channel === "email" && row.recipient) {
    if (await suppressed(db, "email", await addressHash(db, row.recipient))) {
      return "the address asked not to be sent to";
    }
  }
  if (channel === "text" && row.recipient_key?.startsWith("text:")) {
    if (await suppressed(db, "text", row.recipient_key.slice(5))) return "the number replied STOP";
  }
  return null;
}

/**
 * A held routine message a person is about to approve (ADR 0675): asked again, because nobody
 * may approve around a stop. Null when it may go; else the row is settled `stopped`, its words
 * cleared, and the reason returned for the approval to be skipped with.
 */
export async function stopHeldRoutineMessage(
  db: Db,
  pendingActionId: string,
  now = new Date().toISOString(),
): Promise<string | null> {
  const row = await db
    .selectFrom("core_routine_mail")
    .select(["id", "kind", "channel", "recipient", "recipient_key", "recipient_person_id"])
    .where("pending_action_id", "=", pendingActionId)
    .executeTakeFirst();
  if (!row) return null;
  // A kind gone since (its pack uninstalled): the register's choices for it cannot be read, but
  // the suppression list still holds.
  const kind = (await routineKinds(db)).find((k) => k.id === row.kind) ?? null;
  const refused = await consentAtSend(db, row, kind);
  if (!refused) return null;
  await db
    .updateTable("core_routine_mail")
    .set({
      status: "stopped",
      routine: 0,
      error: refused,
      updated_at: now,
      subject: null,
      body: null,
      calendar: null,
      recipient: sql<string>`CASE WHEN channel = 'email' THEN recipient ELSE '' END`,
    })
    .where("id", "=", row.id)
    .execute();
  return refused;
}

/**
 * Claims a row to send through `connectionId`; null when it is not one to send there now, `off`
 * when its kind was turned off since it was prepared (F2: settled `off`, nothing sent), `stopped`
 * when the person stopped it (or their address was suppressed) since: settled, nothing sent. The pack
 * switch is read again too (D1), and the daily caps are counted here, in the one statement that
 * claims a routine row (D4): per mailbox (plus-tags and case folded) and for the organisation,
 * so runs claiming at once cannot race past either. Over a cap the row is held for a person.
 */
export async function claimRoutineMail(
  db: Db,
  id: string,
  connectionId: string,
  now = new Date().toISOString(),
  options: {
    /**
     * Whether the approval policy and the deploy floor let routine email go on its own now (the
     * runner's `evaluateGate`): an email carrying a personal link goes only then (ADR 0723).
     */
    sendsOnItsOwn?: boolean;
  } = {},
): Promise<RoutineMailRow | "off" | "stopped" | "failed" | null> {
  let row = await db
    .selectFrom("core_routine_mail")
    .selectAll()
    .where("id", "=", id)
    .executeTakeFirst();
  if (!row || (row.status !== "ready" && row.status !== "sending")) return null;
  // A text or push goes through its own gatekeeper, never the email path (ADR 0670).
  if (row.channel !== "email") return null;
  if (row.connection_id !== connectionId || !row.subject || row.body === null) return null;
  const settings = await loadRoutineMailSettings(db);
  const kinds = await routineKinds(db);
  const kind = kinds.find((k) => k.id === row?.kind);
  if (!kind || !kind.on) {
    await db
      .updateTable("core_routine_mail")
      .set({
        status: "off",
        routine: 0,
        updated_at: now,
        subject: null,
        body: null,
        calendar: null,
      })
      .where("id", "=", id)
      .execute();
    return "off";
  }
  const refused = await consentAtSend(db, row, kind);
  if (refused) {
    await db
      .updateTable("core_routine_mail")
      .set({
        status: "stopped",
        routine: 0,
        error: refused,
        updated_at: now,
        subject: null,
        body: null,
        calendar: null,
      })
      .where("id", "=", id)
      .execute();
    return "stopped";
  }
  if (flag(row.routine) && !kind.packOn) {
    await db
      .updateTable("core_routine_mail")
      .set({ routine: 0, ordinary: 1, updated_at: now })
      .where("id", "=", id)
      .execute();
  } else if (flag(row.routine)) {
    const day = new Date(Date.parse(now) - 86_400_000).toISOString();
    // Receipts (ADR 0724) have a daily cap of their own for the organisation, and do not count
    // toward the cap the rest of routine email needs: a flood of answers from typed addresses
    // never uses up booking confirmations' room.
    const receiptKinds = kinds.filter((k) => k.spec.receipt === true).map((k) => k.id);
    const isReceipt = kind.spec.receipt === true;
    const claimed = await db
      .updateTable("core_routine_mail")
      .set({ status: "sending", claimed_at: now, updated_at: now })
      .where("id", "=", id)
      .where("routine", "=", 1)
      .where((eb) =>
        eb.and([
          eb(
            eb
              .selectFrom("core_routine_mail as o")
              .select((o) => o.fn.countAll<number>().as("n"))
              .where("o.recipient_key", "=", row?.recipient_key ?? "")
              .where("o.routine", "=", 1)
              .where("o.claimed_at", ">", day)
              .where("o.id", "!=", id),
            "<",
            ROUTINE_DAILY_CAP,
          ),
          isReceipt
            ? eb(
                eb
                  .selectFrom("core_routine_mail as o")
                  .select((o) => o.fn.countAll<number>().as("n"))
                  .where("o.channel", "=", "email")
                  .where("o.routine", "=", 1)
                  .where("o.kind", "in", receiptKinds)
                  .where("o.claimed_at", ">", day)
                  .where("o.id", "!=", id),
                "<",
                settings.receiptDailyCap,
              )
            : eb(
                eb
                  .selectFrom("core_routine_mail as o")
                  .select((o) => o.fn.countAll<number>().as("n"))
                  // Emails only: a text has its own caps and the month's limit (ADR 0672).
                  .where("o.channel", "=", "email")
                  .where("o.routine", "=", 1)
                  .where("o.claimed_at", ">", day)
                  .where("o.id", "!=", id)
                  .where((o) =>
                    receiptKinds.length ? o("o.kind", "not in", receiptKinds) : o.lit(true),
                  ),
                "<",
                settings.orgDailyCap,
              ),
        ]),
      )
      .executeTakeFirst();
    if (Number(claimed.numUpdatedRows) === 0 && isReceipt) {
      const mailbox = await db
        .selectFrom("core_routine_mail")
        .select((eb) => eb.fn.countAll<number>().as("n"))
        .where("recipient_key", "=", row.recipient_key)
        .where("routine", "=", 1)
        .where("claimed_at", ">", day)
        .executeTakeFirst();
      if (Number(mailbox?.n ?? 0) < ROUTINE_DAILY_CAP) {
        // Over the organisation's receipts for the day: not sent, never held (a receipt is not
        // worth a person's approval), and the admins told once a day.
        await settleUnsent(
          db,
          id,
          "over_limit",
          `${settings.receiptDailyCap} receipts went out today`,
          now,
        );
        const plan = await notifyStatements(
          db,
          {
            to: [{ role: "admin" }],
            type: "system.message",
            title: "Receipts reached today's limit",
            body:
              `${settings.receiptDailyCap} receipts went out in the last day, so the rest are not ` +
              "sent (Settings → Messages sets the limit). If this is not a busy day, it may be spam.",
            dedupeKey: `routine-mail.receipt-cap:${now.slice(0, 10)}`,
            source: { actor: "system" },
          },
          now,
        );
        for (const statement of plan.statements) {
          await (statement as unknown as { execute(): Promise<unknown> }).execute();
        }
        return "failed";
      }
    }
    if (Number(claimed.numUpdatedRows) === 0) {
      const mailbox = await db
        .selectFrom("core_routine_mail")
        .select((eb) => eb.fn.countAll<number>().as("n"))
        .where("recipient_key", "=", row.recipient_key)
        .where("routine", "=", 1)
        .where("claimed_at", ">", day)
        .executeTakeFirst();
      const overMailbox = Number(mailbox?.n ?? 0) >= ROUTINE_DAILY_CAP;
      const reason = overMailbox
        ? `${row.recipient} has had ${ROUTINE_DAILY_CAP} routine emails today`
        : `the organisation has sent ${settings.orgDailyCap} routine emails today`;
      await db
        .updateTable("core_routine_mail")
        .set({ routine: 0, held_reason: reason, status: "sending", updated_at: now })
        .where("id", "=", id)
        .execute();
      if (!overMailbox) {
        const plan = await notifyStatements(
          db,
          {
            to: [{ role: "admin" }],
            type: "system.message",
            title: "Routine email reached today's limit",
            body:
              `${settings.orgDailyCap} routine emails went out in the last day. The rest wait in ` +
              "Approvals until a person approves them (Settings → Messages sets the limit).",
            dedupeKey: `routine-mail.org-cap:${now.slice(0, 10)}`,
            source: { actor: "system" },
          },
          now,
        );
        for (const statement of plan.statements) {
          await (statement as unknown as { execute(): Promise<unknown> }).execute();
        }
      }
    }
  } else {
    await db
      .updateTable("core_routine_mail")
      .set({ status: "sending", updated_at: now })
      .where("id", "=", id)
      .execute();
  }
  row = await db
    .selectFrom("core_routine_mail")
    .selectAll()
    .where("id", "=", id)
    .executeTakeFirstOrThrow();
  if (!row.subject || row.body === null) return null;
  // The personal link (ADR 0723): made now, for an email the host sends on its own, with a token
  // of its own that is put in the words going out and never written back to the row. An email
  // that would wait for a person (its pack's routine email off, a value held, a cap reached, a
  // policy that reviews routine email) is not sent: its link would sit in the approval.
  let text = row.body;
  if (row.form_link) {
    const made = await personalLinkAtSend(db, row, settings, now, options.sendsOnItsOwn === true);
    if ("unsent" in made) {
      await settleUnsent(db, id, made.unsent, made.why, now);
      return "failed";
    }
    text = row.body.replace(PERSONAL_LINK_PLACEHOLDER, made.url);
  }
  let related: string[] = [];
  try {
    related = (jsonColumn(row.related ?? "[]") as unknown[]).map(String).slice(0, 20);
  } catch {}
  let calendar: unknown;
  try {
    calendar = row.calendar ? jsonColumn(row.calendar) : undefined;
  } catch {}
  const events = Array.isArray(calendar) ? calendar : [];
  const stopScope = stopScopeOf(kind.id, kind.spec);
  // Its header only on one the host decided routine (a held one carries its stop in its words,
  // and the gatekeeper takes the header from the host's routine mail alone), and only the very
  // link its words end with, on the site as it is now and naming this row's Person and kind. A
  // site changed since it was prepared leaves the header off: the email is then an ordinary send,
  // held for a person, never refused and retried (the review of PR #451).
  const listUnsubscribe =
    stopScope && row.recipient_person_id && flag(row.routine)
      ? await stopLinkOf(db, row.body, siteOriginOf(settings.siteOrigin), {
          person: row.recipient_person_id,
          channel: "email",
          scope: stopScope,
        })
      : null;
  return {
    id: row.id,
    kind: row.kind,
    routine: flag(row.routine),
    ordinary: flag(row.ordinary),
    heldReason: row.held_reason,
    automationId: row.automation_id,
    runId: row.run_id,
    extensionId: row.extension_id,
    message: {
      to: [row.recipient],
      subject: row.subject,
      text,
      relatedRecords: related,
      ...(events.length === 1
        ? { calendar: events[0] }
        : events.length
          ? { calendar: events }
          : {}),
      ...(listUnsubscribe ? { listUnsubscribe } : {}),
      ...(replyToOf(settings.replyTo) ? { replyTo: replyToOf(settings.replyTo) as string } : {}),
    },
  };
}

/** Settles a claimed row as not sent (`failed` or `over_limit`), its words and its link plan cleared. */
async function settleUnsent(
  db: Db,
  id: string,
  status: "failed" | "over_limit",
  why: string,
  now: string,
) {
  await db
    .updateTable("core_routine_mail")
    .set({
      status,
      routine: 0,
      error: why.slice(0, 1000),
      updated_at: now,
      subject: null,
      body: null,
      calendar: null,
      form_link: null,
    })
    .where("id", "=", id)
    .execute();
}

/**
 * The personal link of a row being sent (ADR 0723): the link for its plan, made or found, and a
 * new token for this one email; or why it is not sent. Only a row still routine after the caps,
 * under a policy that lets routine email go on its own, carries one.
 */
async function personalLinkAtSend(
  db: Db,
  row: { routine: number; held_reason: string | null; form_link: string | null },
  settings: RoutineMailSettings,
  now: string,
  sendsOnItsOwn: boolean,
): Promise<{ url: string } | { unsent: "failed" | "over_limit"; why: string }> {
  if (!flag(row.routine)) {
    return {
      unsent: "failed",
      why: row.held_reason
        ? `it would wait for a person (${row.held_reason}), and an email with a personal link never does`
        : LINK_NEEDS_ROUTINE,
    };
  }
  if (!sendsOnItsOwn) {
    return {
      unsent: "failed",
      why: "the approval policy reviews routine email, and an email with a personal link never waits for a person",
    };
  }
  let plan: FormLinkPlan;
  try {
    plan = jsonColumn(row.form_link ?? "") as FormLinkPlan;
  } catch {
    return { unsent: "failed", why: "no personal link could be made" };
  }
  const site = siteOriginOf(settings.siteOrigin);
  if (!site || !plan.sentTo) {
    return {
      unsent: "failed",
      why: "a personal link is on the business's site: set it in Settings → Messages",
    };
  }
  const problem = await linkFormNow(db, now, plan.formObject, plan.formId);
  if (problem) return { unsent: "failed", why: problem };
  const link = await ensureLink(db, { ...plan, now });
  if ("refused" in link) {
    return link.refused === "once"
      ? {
          unsent: "over_limit",
          why: `they were sent a link to this form within ${plan.once ?? 0} days`,
        }
      : { unsent: "failed", why: "they were asked about this already" };
  }
  if (!link.live) return { unsent: "failed", why: "they answered it already" };
  return { url: personalLinkUrl(site, await linkToken(db, link.id, plan.sentTo, now)) };
}

/** Records what became of a send; the words are cleared once it is decided. */
export async function settleRoutineMail(
  db: Db,
  id: string,
  outcome:
    | { status: "sent" | "denied" }
    | { status: "waiting"; pendingActionId: string }
    | { status: "failed"; error: string }
    | { status: "ready"; error: string },
  now = new Date().toISOString(),
): Promise<void> {
  const keep = outcome.status === "ready";
  // An email with a personal link that did not go (refused, failed, or put to a person after
  // all): its link is withdrawn, so no token made for it answers anything, it is no
  // `form_to_fill` and it does not count toward the cool-down, unless another email of the same
  // send went out with it (ADR 0723).
  if (outcome.status !== "sent" && outcome.status !== "ready") {
    const row = await db
      .selectFrom("core_routine_mail")
      .select(["form_link", "kind", "record_id"])
      .where("id", "=", id)
      .executeTakeFirst();
    if (row?.form_link) {
      let plan: FormLinkPlan | null = null;
      try {
        plan = jsonColumn(row.form_link) as FormLinkPlan;
      } catch {}
      const others = await db
        .selectFrom("core_routine_mail")
        .select((eb) => eb.fn.countAll<number>().as("n"))
        .where("kind", "=", row.kind)
        .where("record_id", "=", row.record_id)
        .where("channel", "=", "email")
        .where("id", "!=", id)
        .where("status", "in", ["sending", "sent", "delivered"])
        .executeTakeFirst();
      if (plan && Number(others?.n ?? 0) === 0) await withdrawLink(db, plan);
    }
  }
  await db
    .updateTable("core_routine_mail")
    .set({
      status: outcome.status,
      updated_at: now,
      ...(keep ? {} : { form_link: null }),
      ...("pendingActionId" in outcome ? { pending_action_id: outcome.pendingActionId } : {}),
      ...("error" in outcome ? { error: outcome.error.slice(0, 1000) } : {}),
      ...(keep ? {} : { subject: null, body: null, calendar: null }),
      // A text's number or a push's device is not kept once it is decided (ADR 0670).
      ...(keep
        ? {}
        : { recipient: sql<string>`CASE WHEN channel = 'email' THEN recipient ELSE '' END` }),
    })
    .where("id", "=", id)
    .execute();
}

/**
 * Whether any text or push may need the minute step now: one whose quiet hours ended, a push ready
 * or cut off, a text waiting to hear of its push, one ready, not yet put to a person or cut off. One
 * read of the partial indexes the steps themselves use, so a quiet minute asks nothing more.
 */
export async function phoneMessagesDue(db: Db, now = new Date().toISOString()): Promise<boolean> {
  const { rows } = await sql<{ due: unknown }>`SELECT (
      EXISTS (SELECT 1 FROM core_routine_mail
               WHERE status = 'waiting' AND wait_until IS NOT NULL AND wait_until <= ${now})
      OR EXISTS (SELECT 1 FROM core_routine_mail
               WHERE channel = 'push' AND status IN ('ready', 'sending'))
      OR EXISTS (SELECT 1 FROM core_routine_mail
               WHERE after_push_id IS NOT NULL AND status = 'waiting')
      OR EXISTS (SELECT 1 FROM core_routine_mail
               WHERE channel = 'text' AND status IN ('ready', 'held') AND pending_action_id IS NULL)
      OR EXISTS (SELECT 1 FROM core_routine_mail
               WHERE channel = 'text' AND status = 'sending')
    ) AS due`.execute(db);
  return Boolean(rows[0]?.due);
}

/**
 * The end of quiet hours (ADR 0676): texts and pushes that waited for it are `ready` to go again,
 * or `expired` when their moment (`until_at`) passed while they waited (their emails went when
 * they were prepared). Each is decided again first, as an email is when it is claimed (F2): its
 * kind turned off, its pack's routine messages or its channel switched off since: `off`; not
 * routine: `held`, never `ready` (the review of PR #339). Batches of 500 until none is left, at
 * most `rounds` a call; the runner's minute cron calls it. Returns the rows made ready, for their
 * gatekeepers' glue to send, which must decide them again when it claims one.
 */
export async function releaseWaitingRoutineMessages(
  db: Db,
  now = new Date().toISOString(),
  rounds = 10,
): Promise<{ ready: { id: string; channel: "text" | "push" }[]; expired: number }> {
  const out: { id: string; channel: "text" | "push" }[] = [];
  let expired = 0;
  const kinds = new Map((await routineKinds(db)).map((k) => [k.id, k]));
  const set = async (ids: string[], values: Updateable<CoreDatabase["core_routine_mail"]>) => {
    // Chunks well under 100 bound values a statement.
    for (let i = 0; i < ids.length; i += 90) {
      await db
        .updateTable("core_routine_mail")
        .set(values)
        .where("id", "in", ids.slice(i, i + 90))
        .where("status", "=", "waiting")
        .execute();
    }
  };
  for (let round = 0; round < rounds; round += 1) {
    const due = await db
      .selectFrom("core_routine_mail")
      .select(["id", "kind", "channel", "routine", "until_at"])
      .where("status", "=", "waiting")
      .where("wait_until", "is not", null)
      .where("wait_until", "<=", now)
      .where("pending_action_id", "is", null)
      .orderBy("wait_until")
      .limit(500)
      .execute();
    const late: string[] = [];
    const off: string[] = [];
    const held: string[] = [];
    const ready: { id: string; channel: "text" | "push" }[] = [];
    for (const row of due) {
      const kind = row.kind === CHAT_ALERT ? chatAlertKind : kinds.get(row.kind);
      const channel = row.channel === "text" || row.channel === "push" ? row.channel : null;
      if (!channel || !kind?.on || !kind.packOn || !kind.channels[channel]) off.push(row.id);
      else if (row.until_at !== null && row.until_at <= now) late.push(row.id);
      else if (!flag(row.routine)) held.push(row.id);
      else ready.push({ id: row.id, channel });
    }
    const cleared = { subject: null, body: null, recipient: "", updated_at: now };
    await set(late, { status: "expired", ...cleared });
    await set(off, { status: "off", routine: 0, ...cleared });
    await set(held, { status: "held", updated_at: now });
    await set(
      ready.map((r) => r.id),
      { status: "ready", updated_at: now },
    );
    out.push(...ready);
    expired += late.length;
    if (due.length < 500) break;
  }
  return { ready: out, expired };
}

/** Deletes log rows older than the retention setting (D5), in chunks; the daily purge calls it. */
export async function purgeRoutineMail(db: Db, now: string): Promise<{ deleted: number }> {
  const { retentionMonths } = await loadRoutineMailSettings(db);
  const cutoff = new Date(Date.parse(now));
  cutoff.setUTCMonth(cutoff.getUTCMonth() - retentionMonths);
  let deleted = 0;
  for (let round = 0; round < 20; round += 1) {
    const rows = await db
      .selectFrom("core_routine_mail")
      .select("id")
      .where("created_at", "<", cutoff.toISOString())
      .orderBy("created_at")
      .limit(500)
      .execute();
    if (!rows.length) break;
    await db
      .deleteFrom("core_routine_mail")
      .where(
        "id",
        "in",
        rows.map((r) => r.id),
      )
      .execute();
    deleted += rows.length;
    if (rows.length < 500) break;
  }
  return { deleted };
}
