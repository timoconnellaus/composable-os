// The host's own emails about waivers (stage 178, ADRs 2380 and 2381), sent as a family's are
// (family/mail.ts): a row, one sender, one idempotency key per send, never tried again when the
// outcome is unknown. The words are made when it is sent, so one with nothing true to say does not go.
//
//   link   a guest's link to read and sign
//   ends   a signature runs out in two weeks: to its person, or for a child to each parent
import { formatDay } from "@composable-os/sdk/display";
import { sql } from "kysely";
import { newId } from "../ids.ts";
import type { HandlerContext } from "../operation.ts";
import { sendHostEmail } from "../orders/gateway.ts";
import { jsonList } from "../records/common.ts";
import { emailChannel, guardiansToAsk } from "./ask.ts";
import {
  adminNotice,
  businessName,
  type CopyDeps,
  type CopyRun,
  firstNameOf,
  later,
  OPEN_STATES,
  oneLine,
  paperCopyAddress,
  STALE_MS,
  SWEEP,
} from "./copy.ts";
import {
  acceptanceKey,
  acceptancesOf,
  appliesTo,
  attachedDocuments,
  countingAcceptance,
  isMinor,
  NO_PERSON,
  peopleFacts,
} from "./due.ts";
import { type HostMailSettled, tryHostMail } from "./host-mail.ts";
import { endingSoon } from "./rules.ts";

type Db = CopyDeps["db"];
type What = "link" | "ends";

const mailKey = (id: string) => `waiver:${id}`;

/** Queues one email in the calling batch: once for each thing it is about and address. */
export function queueWaiverMail(
  ctx: Pick<HandlerContext, "db" | "write" | "now">,
  mail: {
    what: What;
    personId: string;
    toPersonId: string;
    /** The link, or the acceptance that ends. */
    subjectId: string;
    to: string;
    token?: string;
  },
): string {
  const id = newId("waiverMail");
  ctx.write(
    ctx.db
      .insertInto("core_waiver_mail")
      .values({
        id,
        what: mail.what,
        person_id: mail.personId,
        to_person_id: mail.toPersonId,
        subject_id: mail.subjectId,
        to_address: mail.to,
        token: mail.token ?? null,
        state: "queued",
        send_key: mailKey(id),
        next_at: ctx.now,
        created_at: ctx.now,
      })
      .onConflict((oc) => oc.columns(["what", "subject_id", "to_address"]).doNothing()),
  );
  return id;
}

/** The page a guest signs on, on the host's own address: by staff's link, or their place's (ADR 2433). */
export const waiverUrl = (origin: string, id: string, token: string) =>
  `${origin.replace(/\/+$/, "")}/waiver/${encodeURIComponent(id)}?token=${encodeURIComponent(token)}`;

/** A day of the business's calendar, as it is said to them: "4 May 2027". */
const dayWords = (day: string) => formatDay(day, { zone: "UTC", year: true });

/**
 * Queues the emails about signatures that run out in two weeks. One that no longer matters (signed
 * again, no longer asked of them) or that has nowhere to go is kept as cancelled, so it is looked
 * at once.
 */
async function queueEnding(db: Db, now: string): Promise<void> {
  const { rows } = await sql<{ id: string; person_id: string; document_id: string }>`
    SELECT a.id, a.person_id, a.document_id FROM core_agreement_acceptance a
    WHERE ${endingSoon(now)} ORDER BY a.ends_on, a.id LIMIT 100`.execute(db);
  if (!rows.length) return;
  const people = [...new Set(rows.map((r) => r.person_id))];
  const docs = await attachedDocuments(db, null);
  const facts = await peopleFacts(db, people, now);
  const accepted = await acceptancesOf(
    db,
    people,
    docs.map((d) => d.id),
  );
  const values = [];
  for (const row of rows) {
    const doc = docs.find((d) => d.id === row.document_id);
    const who = facts.get(row.person_id) ?? NO_PERSON;
    const stands =
      doc !== undefined &&
      who.exists &&
      !who.inTrash &&
      appliesTo(doc, who, who, { anywhere: true }) &&
      countingAcceptance(
        doc,
        who,
        accepted.get(acceptanceKey(row.person_id, row.document_id)) ?? [],
        now,
      ).acceptance?.id === row.id;
    const to = !stands
      ? []
      : isMinor(who)
        ? (await guardiansToAsk(db, row.person_id)).filter((g) => g.to !== null)
        : [{ personId: row.person_id, to: await paperCopyAddress(db, row.person_id) }].filter(
            (g) => g.to !== null,
          );
    const base = {
      what: "ends" as const,
      person_id: row.person_id,
      subject_id: row.id,
      created_at: now,
    };
    for (const one of to) {
      const id = newId("waiverMail");
      values.push({
        ...base,
        id,
        to_person_id: one.personId,
        to_address: one.to as string,
        state: "queued" as const,
        send_key: mailKey(id),
        next_at: now,
      });
    }
    if (!to.length) {
      const id = newId("waiverMail");
      values.push({
        ...base,
        id,
        to_person_id: null,
        to_address: "",
        state: "cancelled" as const,
        send_key: mailKey(id),
        next_at: null,
      });
    }
  }
  await db
    .insertInto("core_waiver_mail")
    .values(values)
    .onConflict((oc) => oc.columns(["what", "subject_id", "to_address"]).doNothing())
    .execute();
}

interface Mail {
  what: What;
  person_id: string;
  to_person_id: string | null;
  subject_id: string;
  token: string | null;
}

async function message(
  db: Db,
  mail: Mail,
  now: string,
  origin: () => Promise<string | null>,
): Promise<{ subject: string; text: string } | "wait" | null> {
  const [business, name] = await Promise.all([businessName(db), firstNameOf(db, mail.person_id)]);
  const first = oneLine(name, 80);
  if (mail.what === "link") {
    const link = await db
      .selectFrom("core_agreement_link")
      .select(["id", "as", "state", "expires_at"])
      .where("id", "=", mail.subject_id)
      .executeTakeFirst();
    if (link?.state !== "waiting" || !mail.token || link.expires_at <= now) return null;
    const at = await origin();
    if (!at) return "wait";
    return {
      subject: oneLine(`Sign before you come to ${business.name}`, 150),
      text: [
        `Hi ${name ? first : "there"},`,
        "",
        `Read and sign this before you come to ${link.as === "watching" ? "watch at " : ""}${business.name}:`,
        "",
        waiverUrl(at, link.id, mail.token),
        "",
        `It works until ${formatDay(link.expires_at, { zone: business.timezone, year: true })}. You don't need an account.`,
        "",
        "If you aren't coming, ignore this email.",
      ].join("\n"),
    };
  }
  const a = await db
    .selectFrom("core_agreement_acceptance as a")
    .innerJoin("core_agreement_document as d", "d.id", "a.document_id")
    .innerJoin("core_agreement_version as v", "v.id", "d.current_version_id")
    .select(["a.id", "a.document_id", "a.ends_on", "a.erased_at", "d.kind", "d.state", "v.title"])
    .where("a.id", "=", mail.subject_id)
    .executeTakeFirst();
  if (!a?.ends_on || a.erased_at || a.state !== "live") return null;
  // Signed again since: nothing runs out.
  const newer = await db
    .selectFrom("core_agreement_acceptance")
    .select("id")
    .where("document_id", "=", a.document_id)
    .where("person_id", "in", jsonList([mail.person_id]))
    .where("erased_at", "is", null)
    .where((eb) => eb.or([eb("ends_on", ">", a.ends_on), eb("ends_on", "is", null)]))
    .executeTakeFirst();
  if (newer) return null;
  const self = mail.to_person_id === mail.person_id;
  const what = a.kind === "waiver" ? "waiver" : `agreement "${oneLine(a.title, 80)}"`;
  const whose = self ? "Your" : `${name ? first : "Your child"}'s`;
  const day = dayWords(a.ends_on);
  return {
    subject: oneLine(`${whose} ${what} runs out on ${day}`, 150),
    text: [
      `${whose} ${what} at ${business.name} runs out on ${day}. Sign it now.`,
      "",
      "Sign in to the app or the website and open Account, My agreements.",
      "",
      `After that day we ask you to sign it before ${self ? "you book or come" : "they book or come"} in.`,
    ].join("\n"),
  };
}

/**
 * Sends the emails about waivers that are due: the minute cron's step, and right after the commit
 * that queued one (`only`). `waiting`: what the cron's one read for every kind of host mail said.
 */
export async function sendWaiverMail(
  deps: CopyDeps,
  options: { waiting?: boolean | undefined; only?: string } = {},
): Promise<CopyRun> {
  const run: CopyRun = { sent: 0, waiting: 0, failed: 0, retrying: 0, notSetUp: null };
  if (options.waiting === false) return run;
  const db = deps.db;
  const now = deps.clock?.() ?? new Date();
  const at = now.toISOString();
  if (!options.only) await queueEnding(db, at);
  let query = db
    .selectFrom("core_waiver_mail")
    .select("id")
    .where("state", "in", [...OPEN_STATES])
    .where("next_at", "<=", at)
    .orderBy("next_at")
    .limit(SWEEP);
  if (options.only) query = query.where("id", "=", options.only);
  const due = await query.execute();
  if (!due.length) return run;
  if (!deps.integrations?.callAsHost) {
    run.notSetUp = "the integration host is not reachable here";
    return run;
  }
  const channel = await emailChannel(db);
  if ("problem" in channel) {
    run.notSetUp = channel.problem;
    await adminNotice(db, at, {
      title: "Emails about waivers are waiting",
      body:
        "No email channel is set, so links to sign and reminders wait. Set one in Settings, " +
        "Notification delivery; they go out once it is set.",
      dedupeKey: "waiver-mail:no-channel",
    });
    return run;
  }
  const origin = async () => (await deps.integrations?.appOrigin?.()) ?? null;
  for (const { id } of due) {
    const claimed = await db
      .updateTable("core_waiver_mail")
      .set((eb) => ({
        state: "sending",
        claimed_at: at,
        next_at: later(now, STALE_MS),
        attempts: eb("attempts", "+", 1),
      }))
      .where("id", "=", id)
      .where("state", "in", [...OPEN_STATES])
      .where("next_at", "<=", at)
      .returning([
        "what",
        "person_id",
        "to_person_id",
        "subject_id",
        "to_address",
        "token",
        "send_key",
        "attempts",
      ])
      .executeTakeFirst();
    if (!claimed) continue;
    // A link's token is kept only while its email may still go.
    const settle = (set: HostMailSettled) =>
      db
        .updateTable("core_waiver_mail")
        .set({
          claimed_at: null,
          ...set,
          ...(set.state === "queued" || set.state === "waiting" ? {} : { token: null }),
        })
        .where("id", "=", id)
        .where("state", "=", "sending")
        .execute();
    const words = await message(db, claimed, at, origin);
    if (words === "wait") {
      await settle({
        state: "queued",
        next_at: later(now, 60 * 60_000),
        attempts: Number(claimed.attempts) - 1,
      });
      continue;
    }
    if (!words) {
      await settle({ state: "cancelled", next_at: null });
      continue;
    }
    await settle(
      await tryHostMail(
        () =>
          sendHostEmail(deps.integrations, channel.target, {
            to: claimed.to_address,
            subject: words.subject,
            text: words.text,
            idempotencyKey: claimed.send_key,
          }),
        { attempts: Number(claimed.attempts), now, key: mailKey(id), run },
      ),
    );
  }
  return run;
}

/** Sends one email right after its commit; the minute cron tries again when it does not go. */
export async function sendWaiverMailNow(deps: CopyDeps, mailId: string): Promise<void> {
  try {
    await sendWaiverMail(deps, { only: mailId });
  } catch (error) {
    console.error(
      "waiver email not sent now; the minute cron tries again",
      error instanceof Error ? error.name : "error",
    );
  }
}
