// What happens by itself around a grading (stage 175): people are told they are invited and how it
// went, a set that invites by itself invites whoever becomes ready, and an event that is renamed or
// moved is kept up with. Who is told, and whether they may be, is the host's (routine mail).
import { defineAutomation, type ExtensionContext } from "@composable-os/sdk";
import { inviteReady, liveGrading } from "./gradings.ts";
import {
  all,
  BOOKING,
  CLASS,
  DONE,
  GRADING,
  INVITATION,
  is,
  LEVEL,
  RESULT,
  SET,
  SKILL,
  STANDING,
  text,
} from "./read.ts";

/** The email-send connection the host sends from (the binding is a person's consent). */
const MAIL = {
  id: "mail",
  gatekeeper: "email-send",
  purpose: "Tell people about gradings",
} as const;
/** How long a press may be undone before anybody is told. */
const SETTLE = "2 minutes" as const;
const EVENT = "ticketing.event";
const OWN = [SET, LEVEL, SKILL, STANDING, DONE, GRADING, INVITATION];

/** What the event's name and time are now is written on its grading. */
const KEPT = [{ object: GRADING, action: "update" as const, count: 1 }];

export const tellInvited = defineAutomation({
  label: "Told of an invitation",
  description:
    "Two minutes after somebody is invited to a grading, tells them and their parents, unless it was " +
    "taken back. Routine email: Invitations to a grading.",
  trigger: { type: "record", object: INVITATION, on: ["created"] },
  rails: { debounceSeconds: 0 },
  connections: [MAIL],
  steps: [
    { name: "settle", kind: "sleep", duration: SETTLE },
    {
      name: "check",
      label: "Check they are still invited",
      reads: [INVITATION, GRADING, EVENT],
      writes: KEPT,
    },
    { name: "tell", label: "Tell them" },
  ],
  async run(event, step, ctx) {
    const id = event.record?.id;
    if (!id) return { skipped: "no invitation" };
    await step.sleep("settle", SETTLE);
    const goes = await step.do("check", async () => {
      const [invitation] = await all(ctx, "record.list", INVITATION, {
        filter: { and: [is("id", id), is("state", "invited")] },
      });
      const grading = text(invitation?.values.grading);
      const found = grading ? await liveGrading(ctx, grading) : null;
      return found?.event.status === "on_sale";
    });
    if (!goes) return { sent: 0 };
    return step.do("tell", async () => {
      const { sent } = await ctx.routineMail.send({ kind: "gradingInvitation", record: id });
      return { sent };
    });
  },
});

/** How long after its day a result is still news. */
const NEWS_MS = 31 * 86_400_000;

/**
 * The result, when there is still something to tell of it: given, and not of long ago, put in to
 * keep. A note they can read is marked as told before it is sent, so it is sent once.
 */
async function newsOf(ctx: ExtensionContext, id: string) {
  const [record] = await all(ctx, "record.list", RESULT, {
    filter: { and: [is("id", id), is("state", "given")] },
  });
  if (!record || Date.parse(text(record.values.on) ?? "") < Date.now() - NEWS_MS) return null;
  const note = text(record.values.said) !== null && record.values.noteTold !== true;
  if (note) {
    await ctx.ops.call("record.update", { object: RESULT, id, values: { noteTold: true } });
  }
  return { passed: record.values.outcome === "passed", note };
}
const TOLD = [{ object: RESULT, action: "update" as const, count: 1 }];

export const tellResult = defineAutomation({
  label: "Told how a grading went",
  description:
    "Two minutes after somebody passes, tells them and their parents, unless it was undone. A not " +
    "yet is told only when the {term:staffmember} shared a note, and one over a month old is not. " +
    "Routine email: Grading results.",
  trigger: { type: "record", object: RESULT, on: ["created"] },
  rails: { debounceSeconds: 0 },
  connections: [MAIL],
  steps: [
    { name: "settle", kind: "sleep", duration: SETTLE },
    { name: "check", label: "Check it still stands", reads: [RESULT], writes: TOLD },
    { name: "tell", label: "Tell them" },
  ],
  async run(event, step, ctx) {
    const id = event.record?.id;
    if (!id) return { skipped: "no result" };
    await step.sleep("settle", SETTLE);
    const message = await step.do("check", async () => {
      const news = await newsOf(ctx, id);
      if (news?.passed) return "passed";
      return news?.note ? "notYet" : null;
    });
    if (!message) return { sent: 0 };
    return step.do("tell", async () => {
      const { sent } = await ctx.routineMail.send({ kind: "gradingResult", record: id, message });
      return { sent };
    });
  },
});

export const tellNote = defineAutomation({
  label: "Told of a note shared later",
  description:
    "When a note on a grading is first shared after they were told how it went, tells them and " +
    "their parents, once. Not for a result over a month old. Routine email: Grading results.",
  trigger: { type: "fieldChanged", object: RESULT, field: "said" },
  rails: { debounceSeconds: 0 },
  connections: [MAIL],
  steps: [
    { name: "settle", kind: "sleep", duration: "3 minutes" },
    { name: "check", label: "Check it is still shared", reads: [RESULT], writes: TOLD },
    { name: "tell", label: "Tell them" },
  ],
  async run(event, step, ctx) {
    const id = event.record?.id;
    if (!id) return { skipped: "no result" };
    // A minute more than `tellResult` waits, so a note shared straight after the press has gone
    // with it by now, and is not sent again.
    await step.sleep("settle", "3 minutes");
    const message = await step.do("check", async () => {
      const news = await newsOf(ctx, id);
      if (!news?.note) return null;
      return news.passed ? "note" : "notYet";
    });
    if (!message) return { sent: 0 };
    return step.do("tell", async () => {
      const { sent } = await ctx.routineMail.send({ kind: "gradingResult", record: id, message });
      return { sent };
    });
  },
});

const INVITES = (count: number) => [{ object: INVITATION, action: "create" as const, count }];

export const inviteOnSkill = defineAutomation({
  label: "Invited after a skill",
  description:
    "When a skill is ticked that makes somebody ready, invites them to the next grading, on the " +
    "levels that invite by themselves.",
  trigger: { type: "record", object: DONE, on: ["created"] },
  steps: [
    {
      name: "invite",
      label: "Invite them if they are ready",
      reads: [...OWN, EVENT],
      calls: ["settings.timezone"],
      writes: INVITES(1),
    },
  ],
  async run(event, step, ctx) {
    const personId = event.record?.data?.person;
    const setId = event.record?.data?.set;
    if (typeof personId !== "string" || typeof setId !== "string") return { skipped: "no person" };
    return step.do("invite", () => inviteReady(ctx, { people: [personId], setIds: [setId] }));
  },
});

export const inviteAfterAClass = defineAutomation({
  label: "Invited after a class",
  description:
    "When the last class somebody needed is ticked, invites them to the next grading, on the levels " +
    "that invite by themselves.",
  trigger: { type: "fieldChanged", object: BOOKING, field: "state", to: "attended" },
  steps: [
    {
      name: "invite",
      label: "Invite them if they are ready",
      reads: [...OWN, EVENT, BOOKING, CLASS],
      calls: ["settings.timezone"],
      writes: INVITES(1),
    },
  ],
  async run(event, step, ctx) {
    const personId = event.record?.data?.person;
    if (typeof personId !== "string") return { skipped: "no person" };
    return step.do("invite", () => inviteReady(ctx, { people: [personId] }));
  },
});

export const inviteOnSale = defineAutomation({
  label: "Invited when a grading goes on sale",
  description:
    "When a grading's event goes on sale, invites everybody who is ready, on the levels that invite " +
    "by themselves.",
  trigger: { type: "fieldChanged", object: EVENT, field: "status", to: "on_sale" },
  steps: [
    {
      name: "invite",
      label: "Invite everybody who is ready",
      reads: [...OWN, EVENT],
      calls: ["settings.timezone"],
      writes: INVITES(2000),
    },
  ],
  async run(event, step, ctx) {
    const eventId = event.record?.id;
    if (!eventId) return { skipped: "no event" };
    return step.do("invite", async () => {
      const [grading] = await all(ctx, "record.list", GRADING, {
        filter: { and: [is("event", eventId), is("state", "on")] },
      });
      return grading ? inviteReady(ctx, { gradingId: grading.id }) : { invited: 0 };
    });
  },
});

export const inviteEachMorning = defineAutomation({
  label: "Invited after enough time",
  description:
    "Every morning, invites whoever has become ready for a grading that can be booked, on the " +
    "levels that invite by themselves.",
  trigger: { type: "schedule", cron: "30 5 * * *" },
  steps: [
    {
      name: "invite",
      label: "Invite everybody who is ready",
      reads: [...OWN, EVENT],
      calls: ["settings.timezone"],
      writes: INVITES(2000),
    },
  ],
  async run(_event, step, ctx) {
    return step.do("invite", () => inviteReady(ctx));
  },
});

export const eventChanged = defineAutomation({
  label: "A grading's name and time",
  description:
    "When an event people are graded at is renamed or moved, keeps its new name and time for what " +
    "they are told.",
  trigger: { type: "record", object: EVENT, on: ["updated"] },
  steps: [{ name: "keep", label: "Keep its name and time", reads: [GRADING, EVENT], writes: KEPT }],
  async run(event, step, ctx) {
    const eventId = event.record?.id;
    if (!eventId) return { skipped: "no event" };
    return step.do("keep", async () => {
      const [grading] = await all(ctx, "record.list", GRADING, { filter: is("event", eventId) });
      return { found: Boolean(grading && (await liveGrading(ctx, grading.id))) };
    });
  },
});
