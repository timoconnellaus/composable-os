// The emails about a warning (stage 180, ADR 2400): what staff wrote when it was given, when they
// answered and when they took it back. The host's own mail, sent as every other kind is
// (agreements/due-mail.ts), to the person, or to a child's parents or guardians.
import type { CoreDatabase, CoreWarningMailTable } from "@composable-os/db";
import type { Kysely } from "kysely";
import type { CopyDeps, CopyRun } from "../agreements/copy.ts";
import { sendDueMail } from "../agreements/due-mail.ts";
import { newId } from "../ids.ts";
import type { HandlerContext } from "../operation.ts";
import { type StopRecipients, stopRecipients } from "../person-stops/mail.ts";

/** Queues one email to each of `to`, in the calling operation's batch. */
export function queueWarningMail(
  ctx: HandlerContext,
  mail: {
    warningId: string;
    personId: string;
    what: CoreWarningMailTable["what"];
    subject: string;
    words: string;
  },
  to: StopRecipients["to"],
): void {
  for (const { address } of to) {
    const id = newId("warningMail");
    ctx.write(
      ctx.db.insertInto("core_warning_mail").values({
        id,
        warning_id: mail.warningId,
        person_id: mail.personId,
        what: mail.what,
        to_address: address,
        subject: mail.subject,
        words: mail.words,
        state: "queued",
        send_key: `warning:${id}`,
        next_at: ctx.now,
        created_at: ctx.now,
      }),
    );
  }
}

/** The email as it goes; null when they no longer have that address, or it was taken back first. */
async function message(db: Kysely<CoreDatabase>, id: string, to: string) {
  const mail = await db
    .selectFrom("core_warning_mail as m")
    .innerJoin("core_warning as w", "w.id", "m.warning_id")
    .select(["m.person_id", "m.what", "m.subject", "m.words", "w.taken_back_at"])
    .where("m.id", "=", id)
    .executeTakeFirst();
  if (!mail || (mail.taken_back_at && mail.what !== "taken_back")) return null;
  const recipients = await stopRecipients(db, mail.person_id);
  if (!recipients.to.some((r) => r.address === to)) return null;
  return { subject: mail.subject, text: mail.words };
}

/** Sends the emails that are due: the minute cron's step. */
export async function sendWarningMail(
  deps: CopyDeps,
  options: { waiting?: boolean | undefined } = {},
): Promise<CopyRun> {
  return sendDueMail(
    deps,
    {
      table: "core_warning_mail",
      noChannel: {
        title: "Emails about warnings are waiting",
        body:
          "No email channel is set, so emails about warnings and fees wait. Set one in Settings, " +
          "Notification delivery; they go out once it is set.",
        dedupeKey: "warning:no-channel",
      },
      message: (id, to) => message(deps.db, id, to),
    },
    options,
  );
}
