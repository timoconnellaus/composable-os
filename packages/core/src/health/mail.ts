// The emails of a health check (stage 177, ADR 2371): staff read it, its date is two weeks away, or
// staff started one. The host's own mail. An email is read on a locked phone and by whoever opens
// the computer, so none says what the form, the answer or the decision was: "We've read your form",
// and the app says the rest. A child's go to their parents or guardians.
import type { CopyDeps, CopyRun } from "../agreements/copy.ts";
import { businessName, firstNameOf } from "../agreements/copy.ts";
import { sendDueMail } from "../agreements/due-mail.ts";
import { newId } from "../ids.ts";
import type { HandlerContext } from "../operation.ts";
import { stopRecipients } from "../person-stops/mail.ts";
import { loadHealthSettings } from "./settings.ts";

export type HealthMailWhat = "read" | "again" | "started";

const mailKey = (id: string) => `health:${id}`;

/** Queues one email about a check to its Person, or a child's guardians. Says who gets it. */
export async function queueHealthMail(
  ctx: HandlerContext,
  check: { id: string; personId: string },
  what: HealthMailWhat,
): Promise<string[]> {
  const { to } = await stopRecipients(ctx.db, check.personId);
  for (const { address } of to) {
    const id = newId("healthMail");
    ctx.write(
      ctx.db.insertInto("core_health_mail").values({
        id,
        check_id: check.id,
        person_id: check.personId,
        what,
        to_address: address,
        state: "queued",
        send_key: mailKey(id),
        next_at: ctx.now,
        created_at: ctx.now,
      }),
    );
  }
  return to.map((r) => r.name);
}

export async function sendHealthMail(
  deps: CopyDeps,
  options: { waiting?: boolean | undefined } = {},
): Promise<CopyRun> {
  const { db } = deps;
  return sendDueMail(
    deps,
    {
      table: "core_health_mail",
      noChannel: {
        title: "Emails about health forms are waiting",
        body:
          "No email channel is set, so emails telling people their form was read wait. Set one in " +
          "Settings, Notification delivery; they go out once it is set.",
        dedupeKey: "health:no-channel",
      },
      message: async (id, to) => {
        const mail = await db
          .selectFrom("core_health_mail")
          .select(["person_id", "what"])
          .where("id", "=", id)
          .executeTakeFirst();
        if (!mail || !(await loadHealthSettings(db)).on) return null;
        const recipients = await stopRecipients(db, mail.person_id);
        if (!recipients.to.some((r) => r.address === to)) return null;
        const whose = recipients.child
          ? `${(await firstNameOf(db, mail.person_id)) || "Your child"}'s`
          : "your";
        const Whose = whose.charAt(0).toUpperCase() + whose.slice(1);
        const business = (await businessName(db)).name;
        const open = "Open the app and go to Account, then Your health.";
        return {
          read: {
            subject: `We've read ${whose} form`,
            text: `We've read ${whose} form at ${business}. ${open}`,
          },
          again: {
            subject: `Look at ${whose} form again`,
            text: `${Whose} form at ${business} is due to be looked at again in two weeks. ${open}`,
          },
          started: {
            subject: `${business} needs something from you`,
            text: `There is something to do on ${whose} form at ${business}. ${open}`,
          },
        }[mail.what];
      },
    },
    options,
  );
}
