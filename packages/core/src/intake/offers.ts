// What a form's answer about marketing does to the consent register (ADR 0675, ADR 1370). Two
// questions ask it: the offers question (a yes or a no to offers by text) and a `marketing`
// consent line ("keep me updated"), which names no channel.
//
// - **The newest no wins, whoever typed it.** A no counts for everyone on file the form names, by
//   the address or the mobile typed, signed in or not, and even when the answers are kept as spam.
//   Being wrong costs one more question; ignoring it texts someone who said no.
// - **A yes counts only from the person.** From an address the host could not confirm it is
//   written for somebody new and never for somebody on file: it stays on the submission, for staff
//   to ask. Somebody new who gives a mobile that a person on file holds is not told apart from
//   them, so that yes stays there too. A `marketing` line's yes is only ever on the submission.
// - **A stop is the person's to lift.** A yes staff type into a form for them never lifts one.
import type { Answers, Questions } from "@composable-os/sdk";
import {
  allows,
  CONTACT_CHANNELS,
  type ContactChannel,
  choiceKey,
  choicesInForce,
  formReason,
  recordFromForm,
  STOP_HOWS,
} from "../contact/index.ts";
import { mailboxKey } from "../customers/limits.ts";
import { followUpsOnNo, followUpsOnYes } from "../follow-ups/index.ts";
import type { HandlerContext } from "../operation.ts";
import { peopleHoldingMobile } from "../texts/history.ts";
import { hasLiveGuardian, peopleAtAddresses } from "../visibility/guardians.ts";
import type { PersonAnswers, Submitter } from "./person.ts";

/** The answer to the form's offers question, with the words the person was shown. */
function offersAnswered(
  questions: Questions,
  answers: Answers,
): { yes: boolean; words: string } | null {
  const item = questions.items.find((q) => q.kind === "yesNo" && q.offers === true);
  if (item?.kind !== "yesNo") return null;
  const answer = answers.answers.find((a) => a.key === item.key);
  if (answer?.kind !== "yesNo") return null;
  return { yes: answer.value === true, words: item.label };
}

/** The words of a `marketing` consent line answered no, or null. */
function noToMarketing(questions: Questions, answers: Answers): string | null {
  for (const item of questions.items) {
    if (item.kind !== "consent" || item.purpose !== "marketing") continue;
    const answer = answers.answers.find((a) => a.key === item.key);
    if (answer?.kind === "consent" && answer.value === false) return item.words;
  }
  return null;
}

/** Whether the person said yes to a `marketing` consent line of these questions ("keep me updated"). */
export function yesToMarketing(questions: Questions, answers: Answers): boolean {
  return questions.items.some(
    (item) =>
      item.kind === "consent" &&
      item.purpose === "marketing" &&
      answers.answers.some((a) => a.key === item.key && "value" in a && a.value === true),
  );
}

/**
 * What a form's answers say about marketing, for the line on the record it makes: the offers
 * question's yes or no, else a `marketing` consent line's, or null where neither was answered.
 * Where no yes is kept (a child's link, `guarded`), only a no is said, to either of them.
 */
export function marketingAnswer(
  questions: Questions,
  answers: Answers,
  guarded = false,
): boolean | null {
  const offers = offersAnswered(questions, answers);
  if (guarded) return offers?.yes === false || noToMarketing(questions, answers) ? false : null;
  if (offers) return offers.yes;
  if (noToMarketing(questions, answers)) return false;
  return yesToMarketing(questions, answers) ? true : null;
}

export interface OffersFromForm {
  questions: Questions;
  answers: Answers;
  /** What the form's answers say about the person: the address and the mobile they typed. */
  given: PersonAnswers;
  /** Whose the submission is; its person is null for a form kept as spam. */
  submitter: Submitter;
  /** The form's title, for where the answer came from. */
  title: string | null;
  asker: "public" | "customer" | "staff";
  /** Answered for a child, by someone else. */
  guarded: boolean;
  /** Over the mailbox's daily limit: only a no counts. */
  spam: boolean;
}

/** Queues, in the call's batch, what the form's answers about marketing change on the register. */
export async function offersFromForm(ctx: HandlerContext, form: OffersFromForm): Promise<void> {
  const offers = offersAnswered(form.questions, form.answers);
  const noWords = noToMarketing(form.questions, form.answers);
  if (!offers && !noWords) return;

  const { submitter } = form;
  // Typed by someone the host could not confirm is the person it names.
  const unconfirmed = submitter.certainty === "address";
  // Who an answer is from may be known, and still have a second record: a no is for everyone the
  // answers name, and a yes only ever for the person themselves (below).
  const onFile = new Set<string>();
  if (submitter.personId && !submitter.created) onFile.add(submitter.personId);
  if (unconfirmed || noWords || offers?.yes === false) {
    if (form.given.email) {
      const key = mailboxKey(form.given.email);
      for (const holder of (await peopleAtAddresses(ctx.db, [key])).get(key) ?? []) {
        onFile.add(holder.id);
      }
    }
    if (form.given.phone) {
      for (const id of await peopleHoldingMobile(ctx.db, form.given.phone)) onFile.add(id);
    }
  }
  const how = form.asker === "staff" ? ("staff_on_request" as const) : ("form" as const);
  const byId = form.asker === "staff" ? ctx.user.id : null;

  const no = new Map<ContactChannel, string>();
  if (noWords) for (const channel of CONTACT_CHANNELS) no.set(channel, noWords);
  // The question about texts says more about texts than the line that names no channel.
  if (offers?.yes) no.delete("text");
  else if (offers) no.set("text", offers.words);
  const people = new Set(onFile);
  if (submitter.personId) people.add(submitter.personId);
  if (no.size && people.size) {
    const inForce = await choicesInForce(ctx.db, [...people]);
    for (const personId of people) {
      const reason = formReason(form.title, unconfirmed && onFile.has(personId));
      for (const [channel, wording] of no) {
        const now = inForce.get(personId)?.get(choiceKey(channel, "news_and_offers"));
        // A no already there stands as it is: a stop is only ever the person's to lift.
        if (now && !allows(now.value)) continue;
        ctx.write(
          await recordFromForm(ctx.db, {
            personId,
            channel,
            yes: false,
            wording,
            how,
            at: ctx.now,
            byId,
            reason,
          }),
        );
      }
      if (no.has("text")) ctx.write(...followUpsOnNo(ctx.db, personId, ctx.now));
    }
  }

  if (!offers?.yes || form.spam || form.guarded || !submitter.personId) return;
  if (unconfirmed && onFile.size) return;
  if (!submitter.created && (await hasLiveGuardian(ctx.db, submitter.personId))) return;
  if (form.asker === "staff") {
    const now = (await choicesInForce(ctx.db, [submitter.personId]))
      .get(submitter.personId)
      ?.get(choiceKey("text", "news_and_offers"));
    if (now && !allows(now.value) && STOP_HOWS.has(now.how)) return;
  }
  ctx.write(
    await recordFromForm(ctx.db, {
      personId: submitter.personId,
      channel: "text",
      yes: true,
      wording: offers.words,
      how,
      at: ctx.now,
      byId,
      reason: formReason(form.title, false),
    }),
  );
  ctx.write(...followUpsOnYes(ctx.db, submitter.personId, ctx.now));
}
