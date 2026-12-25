// A child asks a parent or guardian to agree (stage 44, ADR 1900), and the emails it sends.
//
// - The ask (`core_agreement_ask`): a minor's own request, made signed in, naming the documents
//   that stopped them. One is open at a time for a person. The host works out who is asked: every
//   parent or guardian linked to them now with an address it holds. No caller names one, and an ask
//   opens nothing: a guardian still agrees through `me.agreements.accept`, which checks the link.
// - It is done when none of those documents is due any more, however that came about (the guardian
//   in the app, at the desk, a paper form): `settleAgreementAsks`, right after each of these and
//   every minute. The child is then told, once.
// - The emails (`sendAgreementAskMail`) are the host's own mail, sent as an agreement's copy is
//   (copy.ts): one sender per row, one idempotency key per send, never tried again when the outcome
//   is unknown. An email to a guardian goes only while they are linked and the ask is open, asked
//   in the statement that claims it.
//
// A document's title is the most these emails say of it: never a question or an answer.
import { type CoreDatabase, jsonColumn } from "@composable-os/db";
import { formatDayTime } from "@composable-os/sdk/display";
import { type Kysely, sql } from "kysely";
import { getObject } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { newId } from "../ids.ts";
import type { IntegrationRuntime } from "../integrations/runtime.ts";
import { resolveChannelTarget } from "../notifications/channels.ts";
import { loadDeliverySettings } from "../notifications/preferences.ts";
import type { CustomerPrincipal } from "../principals.ts";
import { jsonList } from "../records/common.ts";
import { ERASED } from "../records/erase-subject.ts";
import { GUARDIAN_LINK } from "../visibility/guardians.ts";
import { orgReader } from "../visibility/index.ts";
import { recordAccess } from "../visibility/records.ts";
import {
  adminNotice,
  askAgainAt,
  businessName,
  type CopyDeps,
  type CopyError,
  type CopyRun,
  errorCategory,
  errorText,
  firstNameOf,
  later,
  MAX_ATTEMPTS,
  OPEN_STATES,
  oneLine,
  paperCopyGuardians,
  QUEUE_FULL_WAIT_MS,
  retryAt,
  STALE_MS,
  SWEEP,
} from "./copy.ts";
import {
  agreementsDue,
  type DueDocument,
  isMinor,
  NO_PERSON,
  peopleFacts,
  personFacts,
} from "./due.ts";

type Db = Kysely<CoreDatabase>;

/** They may ask again two hours after the first time, then once a day. */
export const ASK_AGAIN_MS = 2 * 60 * 60_000;
export const ASK_DAILY_MS = 24 * 60 * 60_000;

/** The moment from which an ask may be sent again. */
export function askAgainFrom(ask: { asked_at: string; again_at: string | null }): string {
  return ask.again_at
    ? later(new Date(ask.again_at), ASK_DAILY_MS)
    : later(new Date(ask.asked_at), ASK_AGAIN_MS);
}

/** What is due now for a Person who does not agree for themselves, at every point. */
export async function dueForChild(db: Db, personId: string, now: string): Promise<DueDocument[]> {
  return (await agreementsDue(db, { point: null, participant: personId, payer: null, now })).due;
}

/** Where the host's email goes from, or why there is nowhere. */
async function emailChannel(db: Db) {
  const settings = await loadDeliverySettings(db);
  return settings.email
    ? resolveChannelTarget(db, "email", settings.email)
    : { problem: "no email channel is set in Settings, Notification delivery" };
}

/**
 * Each parent or guardian linked to a child now who may agree for them (not one under 18
 * themselves), and whether an email can reach them.
 */
export async function guardiansToAsk(
  db: Db,
  childId: string,
): Promise<{ personId: string; name: string; to: string | null }[]> {
  const linked = await paperCopyGuardians(db, childId);
  const facts = await peopleFacts(
    db,
    linked.map((g) => g.personId),
  );
  const guardians = linked.filter((g) => !isMinor(facts.get(g.personId) ?? NO_PERSON));
  if (!guardians.some((g) => g.to)) return guardians;
  const channel = await emailChannel(db);
  return "problem" in channel ? guardians.map((g) => ({ ...g, to: null })) : guardians;
}

// --- What an ask was about ------------------------------------------------------------------------

export interface AskAbout {
  title: string;
  startsAt: string;
  zone: string | null;
  /** Whether it can still be taken: on, not started, and places left. */
  open: "yes" | "full" | "no";
}

/** The field an object's records start at, and the one naming the zone it is said in. */
function startFields(
  object: ObjectDefinition,
): { starts: string; zone?: string | undefined } | null {
  if (object.staffed) return { starts: object.staffed.starts, zone: object.staffed.zone };
  if (object.occupies) return { starts: object.occupies.starts };
  return null;
}

/** Whether `object` is something with a time, which is all an ask may be about. */
export const canBeAskedAbout = (object: string): boolean => {
  const definition = getObject(object);
  return Boolean(definition?.titleField && startFields(definition));
};

/**
 * The record an ask was about, as the child who asked may read it; null when they cannot (any
 * more), or it has no time. Its state is the host's to know.
 */
export async function askAbout(
  db: Db,
  child: CustomerPrincipal,
  about: { object: string; id: string } | null,
  now: string,
): Promise<AskAbout | null> {
  const definition = about ? getObject(about.object) : undefined;
  const fields = definition ? startFields(definition) : null;
  if (!about || !definition?.titleField || !fields) return null;
  const mine = recordAccess({ db, principal: child });
  try {
    const record = (await mine.get(about.object, about.id)).values;
    const title = record[definition.titleField];
    const startsAt = record[fields.starts];
    if (typeof title !== "string" || !title || typeof startsAt !== "string") return null;
    const zone = fields.zone ? record[fields.zone] : null;
    const state = definition.states?.field;
    const live = definition.staffed?.live ?? definition.occupies?.live;
    let open: AskAbout["open"] = startsAt > now ? "yes" : "no";
    if (open === "yes" && state && live) {
      const all = (await recordAccess(orgReader(db)).get(about.object, about.id)).values;
      if (!live.includes(String(all[state] ?? definition.states?.initial))) open = "no";
    }
    if (open === "yes" && definition.capacity) {
      const places = await mine.capacity(about.object, about.id);
      if (places.status === "sold_out") open = "full";
    }
    return {
      title: oneLine(title, 120),
      startsAt,
      zone: typeof zone === "string" && zone ? zone : null,
      open,
    };
  } catch {
    // Gone, or not theirs to read any more: the email leaves it out.
    return null;
  }
}

/** The child's own active account, which an email to them goes to; never another address. */
async function childAccount(
  db: Db,
  personId: string,
): Promise<{ principal: CustomerPrincipal; email: string } | null> {
  const row = await db
    .selectFrom("core_customer")
    .select(["id", "email"])
    .where("person_id", "=", personId)
    .where("status", "=", "active")
    .where("link_state", "=", "linked")
    .executeTakeFirst();
  return row?.email
    ? { principal: { kind: "customer", customerId: row.id, personId }, email: row.email }
    : null;
}

// --- Done ----------------------------------------------------------------------------------------

/**
 * Closes the open asks whose documents are no longer due, and queues the email telling the child:
 * those of `personId` (someone just agreed for them), or the ones looked at longest ago (the
 * minute cron). Gives the ids of the emails queued.
 */
export async function settleAgreementAsks(
  db: Db,
  now: string,
  personId?: string,
): Promise<string[]> {
  let query = db
    .selectFrom("core_agreement_ask")
    .select(["id", "person_id", "kind", "documents"])
    .where("done_at", "is", null)
    .orderBy("checked_at")
    .limit(SWEEP);
  if (personId) query = query.where("person_id", "=", personId);
  const mails: string[] = [];
  for (const ask of await query.execute()) {
    const facts = await personFacts(db, ask.person_id, now);
    const wanted = new Set(jsonColumn<string[]>(ask.documents));
    const minor = isMinor(facts);
    let done = false;
    if (facts.exists && !facts.inTrash) {
      // Of age now, they agree for themselves: nobody is asked, and there is nothing to tell.
      done =
        !minor || (ask.kind === "business" && (await guardiansToAsk(db, ask.person_id)).length > 0);
      if (!done) {
        const due = await dueForChild(db, ask.person_id, now);
        done = ask.kind === "business" ? !due.length : !due.some((d) => wanted.has(d.documentId));
      }
    }
    if (!done) {
      await db
        .updateTable("core_agreement_ask")
        .set({ checked_at: now })
        .where("id", "=", ask.id)
        .execute();
      continue;
    }
    const account = ask.kind === "guardian" && minor ? await childAccount(db, ask.person_id) : null;
    if (!account) {
      await db
        .updateTable("core_agreement_ask")
        .set({ done_at: now, checked_at: now })
        .where("id", "=", ask.id)
        .where("done_at", "is", null)
        .execute();
      continue;
    }
    // One statement: only whoever closes the ask queues the email, so it is sent once.
    const mail = newId("agreementAskMail");
    const { rows } = await sql<{ id: string }>`
      WITH done AS (
        UPDATE core_agreement_ask SET done_at = ${now}, checked_at = ${now}
        WHERE id = ${ask.id} AND done_at IS NULL RETURNING id, person_id)
      INSERT INTO core_agreement_ask_mail
        (id, ask_id, what, person_id, to_address, state, send_key, next_at, created_at)
      SELECT ${mail}, done.id, 'told', done.person_id, ${account.email}, 'queued',
        ${mailKey(mail)}, ${now}, ${now} FROM done
      RETURNING id`.execute(db);
    mails.push(...rows.map((r) => r.id));
  }
  return mails;
}

/** The gatekeeper's idempotency key of one email. */
export const mailKey = (mailId: string) => `agreement-ask:${mailId}`;

/**
 * After something was agreed for `personId`: closes their ask if that was the last of it and
 * sends the email. True when the child is told (sent, or on its way). A failure never fails the
 * call that recorded the acceptance: the minute cron looks again.
 */
export async function settleAsksNow(deps: CopyDeps, personId: string): Promise<boolean> {
  try {
    const now = (deps.clock?.() ?? new Date()).toISOString();
    const mails = await settleAgreementAsks(deps.db, now, personId);
    if (!mails.length) return false;
    const run = await sendAgreementAskMail(deps, { mailIds: mails });
    // It waits until the business sets up its email: nobody has been told.
    if (run.notSetUp) return false;
    const going = await deps.db
      .selectFrom("core_agreement_ask_mail")
      .select("id")
      .where("id", "in", mails)
      .where("state", "in", ["queued", "sending", "sent"])
      .executeTakeFirst();
    return Boolean(going);
  } catch (error) {
    console.error(
      "agreement ask not settled now; the minute cron tries again",
      error instanceof Error ? error.name : "error",
    );
    return false;
  }
}

/** Sends an ask's emails right after the commit that queued them; the minute cron does the rest. */
export async function sendAsksNow(deps: CopyDeps, askId: string): Promise<void> {
  try {
    const rows = await deps.db
      .selectFrom("core_agreement_ask_mail")
      .select("id")
      .where("ask_id", "=", askId)
      .where("state", "=", "queued")
      .execute();
    await sendAgreementAskMail(deps, { mailIds: rows.map((r) => r.id) });
  } catch (error) {
    console.error(
      "agreement ask not sent now; the minute cron tries again",
      error instanceof Error ? error.name : "error",
    );
  }
}

// --- The emails ----------------------------------------------------------------------------------

/** A link from the email's guardian to the child who asked, live as the seam reads it. */
const liveLink = (mail: string) => sql`EXISTS (SELECT 1 FROM core_agreement_ask k
    JOIN core_person_link l ON l.dependant_id = k.person_id AND l.guardian_id = ${sql.raw(mail)}.person_id
      AND l.kind = ${GUARDIAN_LINK} AND l.ended_at IS NULL
    JOIN core_person g ON g.id = l.guardian_id AND g.deleted_at IS NULL
    JOIN core_person d ON d.id = l.dependant_id AND d.deleted_at IS NULL
    WHERE k.id = ${sql.raw(mail)}.ask_id AND k.done_at IS NULL)`;

/** What one email says, made when it is sent; null when there is nothing to say any more. */
export async function askMessage(
  db: Db,
  mailId: string,
  now: string,
): Promise<{ subject: string; text: string } | null> {
  const mail = await db
    .selectFrom("core_agreement_ask_mail as m")
    .innerJoin("core_agreement_ask as k", "k.id", "m.ask_id")
    .select(["m.what", "k.person_id", "k.documents", "k.about_object", "k.about_id"])
    .where("m.id", "=", mailId)
    .executeTakeFirst();
  if (!mail) return null;
  const [business, account] = await Promise.all([
    businessName(db),
    childAccount(db, mail.person_id),
  ]);
  const about =
    account && mail.about_object && mail.about_id
      ? await askAbout(db, account.principal, { object: mail.about_object, id: mail.about_id }, now)
      : null;
  const what = about
    ? `${about.title}, ${formatDayTime(about.startsAt, { weekday: "short", zone: about.zone ?? business.timezone })}`
    : null;
  if (mail.what === "told") {
    // Something published since, or that they did not ask for, would still stop them.
    const still = await dueForChild(db, mail.person_id, now);
    if (still.length) {
      return {
        subject: "There is still something to agree to",
        text: [
          `What you asked for at ${business.name} is agreed to. A parent or guardian still needs to agree to this for you:`,
          "",
          ...still.map((d) => `- ${oneLine(d.title, 200)}`),
          "",
          "Sign in to the app or the website to ask them.",
        ].join("\n"),
      };
    }
    if (about?.open === "full") {
      return {
        subject: "Your agreements are done",
        text: `${what}, is now full. Your agreements at ${business.name} are saved, so you can book another time.`,
      };
    }
    if (about?.open === "yes") {
      return {
        subject: "You can book now",
        text: `Your agreements at ${business.name} are done. You can book ${what}.\n\nNo place is held until you book.`,
      };
    }
    return {
      subject: "Your agreements are done",
      text: `Your agreements at ${business.name} are done and saved.`,
    };
  }
  const wanted = new Set(jsonColumn<string[]>(mail.documents));
  const due = (await dueForChild(db, mail.person_id, now)).filter((d) => wanted.has(d.documentId));
  if (!due.length) return null;
  const child = await firstNameOf(db, mail.person_id);
  const Child = child || "Your child";
  return {
    subject: oneLine(`${Child} needs you to agree`, 150),
    text: [
      `${Child} asked you, as their parent or guardian, to agree to this for them at ${business.name}:`,
      "",
      ...due.map((d) => `- ${oneLine(d.title, 200)}`),
      "",
      ...(about && about.open !== "no"
        ? [`They want to book ${what}. No place is held until they book.`, ""]
        : []),
      "Sign in to the app or the website with this email address, and open My agreements.",
      "",
      `If you are not ${child ? `${child}'s` : "their"} parent or guardian, reply to this email or tell ${business.name}.`,
    ].join("\n"),
  };
}

/**
 * Cancels the emails to a guardian that must not go any more: their link to the child ended, or
 * the ask is done. One held for a person's approval is turned down first, so nobody releases it.
 */
async function cancelStaleAsks(db: Db, at: string): Promise<void> {
  const stale = sql`m.what = 'ask' AND m.state IN ('queued', 'sending', 'waiting')
    AND NOT ${liveLink("m")}`;
  await db.executeQuery(
    sql`UPDATE core_pending_action SET
        input = ${JSON.stringify(ERASED)}, reason = ${ERASED}, preview = '[]',
        simulated = ${JSON.stringify({ output: null, records: [] })},
        status_reason = CASE WHEN status = 'pending'
          THEN 'Rejected: the parent or guardian is not being asked any more'
          ELSE status_reason END,
        decided_at = CASE WHEN status = 'pending' THEN ${at} ELSE decided_at END,
        status = CASE WHEN status = 'pending' THEN 'rejected' ELSE status END
      WHERE id IN (SELECT m.pending_action_id FROM core_agreement_ask_mail m
        WHERE m.pending_action_id IS NOT NULL AND ${stale})`.compile(db),
  );
  await db.executeQuery(
    sql`UPDATE core_agreement_ask_mail SET state = 'cancelled', next_at = NULL, claimed_at = NULL,
        pending_action_id = NULL, error = NULL
      WHERE id IN (SELECT m.id FROM core_agreement_ask_mail m WHERE ${stale})`.compile(db),
  );
}

/** Whether an ask is open or an email is still to go: the one read of an idle minute. */
async function anythingOpen(db: Db): Promise<boolean> {
  const { rows } = await sql<{ open: boolean }>`SELECT
    EXISTS (SELECT 1 FROM core_agreement_ask WHERE done_at IS NULL)
    OR EXISTS (SELECT 1 FROM core_agreement_ask_mail WHERE state IN ('queued', 'sending', 'waiting'))
    AS open`.execute(db);
  return Boolean(rows[0]?.open);
}

/**
 * Sends the emails that are due: `mailIds` (right after they were queued), or what the minute cron
 * finds, after closing the asks that are done.
 */
export async function sendAgreementAskMail(
  deps: CopyDeps,
  options: { mailIds?: readonly string[] } = {},
): Promise<CopyRun> {
  const run: CopyRun = { sent: 0, waiting: 0, failed: 0, retrying: 0, notSetUp: null };
  const db = deps.db;
  const now = deps.clock?.() ?? new Date();
  const at = now.toISOString();
  if (options.mailIds && !options.mailIds.length) return run;
  if (!options.mailIds) {
    if (!(await anythingOpen(db))) return run;
    await settleAgreementAsks(db, at);
  }
  await cancelStaleAsks(db, at);

  const due: string[] = [];
  for (const state of OPEN_STATES) {
    if (due.length >= SWEEP) break;
    let query = db
      .selectFrom("core_agreement_ask_mail")
      .select("id")
      .where("state", "=", state)
      .where("next_at", "<=", at)
      .orderBy("next_at")
      .limit(SWEEP - due.length);
    if (options.mailIds) query = query.where("id", "in", jsonList(options.mailIds));
    for (const row of await query.execute()) due.push(row.id);
  }
  if (!due.length) return run;

  const call = deps.integrations?.callAsHost?.bind(deps.integrations);
  if (!call) {
    run.notSetUp = "the integration host is not reachable here";
    return run;
  }
  const channel = await emailChannel(db);
  if ("problem" in channel) {
    run.notSetUp = channel.problem;
    await adminNotice(db, at, {
      title: "Emails to parents and guardians are waiting",
      body:
        "No email channel is set, so emails asking a parent or guardian to agree for their child " +
        "wait. Set one in Settings, Notification delivery; they go out once it is set.",
      dedupeKey: "agreement-ask:no-channel",
    });
    return run;
  }

  for (const id of due) {
    const { rows } = await sql<{ send_key: string; attempts: number; to_address: string }>`
      UPDATE core_agreement_ask_mail
      SET state = 'sending', claimed_at = ${at}, next_at = ${later(now, STALE_MS)},
        attempts = attempts + 1
      WHERE id = ${id} AND state IN ('queued', 'sending', 'waiting') AND next_at <= ${at}
        AND (what = 'told' OR ${liveLink("core_agreement_ask_mail")})
      RETURNING send_key, attempts, to_address`.execute(db);
    const claimed = rows[0];
    if (!claimed) continue;
    const attempts = Number(claimed.attempts);
    const settle = async (set: {
      state: "queued" | "sent" | "waiting" | "failed" | "cancelled";
      error?: CopyError | null;
      attempts?: number;
      next_at: string | null;
      send_key?: string;
      pending_action_id?: string | null;
      sent_at?: string | null;
    }) => {
      await db
        .updateTable("core_agreement_ask_mail")
        .set({ claimed_at: null, ...set })
        .where("id", "=", id)
        .where("state", "=", "sending")
        .execute();
    };
    const message = await askMessage(db, id, at);
    if (!message) {
      await settle({ state: "cancelled", next_at: null });
      continue;
    }
    let result: Awaited<ReturnType<NonNullable<IntegrationRuntime["callAsHost"]>>>;
    try {
      result = await call({
        connectionId: channel.target.connectionId,
        resource: channel.target.resource,
        method: "send",
        args: [
          {
            to: [claimed.to_address],
            subject: message.subject,
            text: message.text,
            idempotencyKey: claimed.send_key,
          },
        ],
        purpose: "agreements",
      });
    } catch (error) {
      const category = errorCategory(errorText(error));
      if (category === "queue_full") {
        await settle({
          state: "queued",
          error: category,
          next_at: later(now, QUEUE_FULL_WAIT_MS),
          attempts: attempts - 1,
        });
        run.retrying += 1;
      } else if (category === "invalid" || category === "turned_down" || attempts >= MAX_ATTEMPTS) {
        await settle({ state: "failed", error: category, next_at: null });
        run.failed += 1;
      } else {
        await settle({ state: "queued", error: category, next_at: retryAt(attempts, now) });
        run.retrying += 1;
      }
      continue;
    }
    const pending = result.pending[0];
    const failed = result.failed?.[0];
    const receipt = result.value as { status?: unknown } | null;
    if (result.applied.length || receipt?.status === "sent") {
      await settle({ state: "sent", sent_at: at, error: null, next_at: null });
      run.sent += 1;
    } else if (result.denied?.length) {
      await settle({ state: "failed", error: "floor_denied", next_at: null });
      run.failed += 1;
    } else if (pending) {
      await settle({
        state: "waiting",
        pending_action_id: pending.actionId,
        error: null,
        next_at: askAgainAt(attempts, now),
      });
      run.waiting += 1;
    } else if (failed?.outcome === "retryable" && attempts < MAX_ATTEMPTS) {
      // Known not sent: a new key, since this one now names a send that failed.
      await settle({
        state: "queued",
        error: "rate_limited",
        next_at: retryAt(attempts, now),
        send_key: `${mailKey(id)}:${attempts + 1}`,
      });
      run.retrying += 1;
    } else if (failed) {
      await settle({
        state: "failed",
        error: failed.outcome === "unknown" ? "outcome_unknown" : "refused",
        next_at: null,
      });
      run.failed += 1;
    } else {
      await settle({ state: "waiting", error: "not_decided", next_at: askAgainAt(attempts, now) });
      run.waiting += 1;
    }
  }
  return run;
}
