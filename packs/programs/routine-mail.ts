// The messages about weekly updates (stage 176; ADRs 0590, 0670 and 2080): an email and, on the
// phone, an alert that opens Training. Each is about an update due (`updatedue`), which holds
// nothing the client answered, so no message can say any of it: a reply is only announced. The
// coach's own message and the business's notice go in their own words, checked as every value is
// (no link, no phone number).
import type { RoutineMailSpec, RoutineSlotSpec } from "@composable-os/sdk";
import { DUE_HOURS, hourWords, NOTE_MAX } from "./updates.ts";

const COACH = { staff: "coach", max: 40 } satisfies RoutineSlotSpec;
/** What every kind shares: about an update due, by email and on the phone, opening Training. */
const ABOUT = {
  about: "updatedue",
  channels: ["email", "push"],
  open: { screen: "training" },
} as const;

export const programsRoutineMail = {
  updateDue: {
    label: "Update due",
    description:
      "In the morning of the day an update for their coach is due, or when one is set up for that " +
      "day. Not while their membership is paused or the coach is on leave.",
    ...ABOUT,
    essential: false,
    until: "dueAt",
    slots: {
      coach: COACH,
      // The hour of the business's day, passed by the automation.
      by: { choice: Object.fromEntries(DUE_HOURS.map((h) => [`h${h}`, hourWords(h)])) },
    },
    messages: {
      due: {
        subject: "Your update for {coach} is due today",
        text: [
          "{coach} asked you a few questions. Send your answers by {by} today, in the app under Training.",
          "",
          "Only you and {coach} can read them.",
        ].join("\n"),
        push: { title: "Update due today, {by}", body: "A few questions from {coach}." },
      },
    },
  },
  updateReplied: {
    label: "Coach replied",
    description: "When a coach answers an update. It doesn't say what they wrote.",
    ...ABOUT,
    essential: false,
    slots: { coach: COACH },
    messages: {
      replied: {
        subject: "{coach} replied to your update",
        text: "{coach} replied to your update. Read it in the app, under Training.",
        push: { title: "{coach} replied", body: "Read what they said about your update." },
      },
    },
  },
  updateNote: {
    label: "Coach's message",
    description:
      "What a coach writes to someone who has missed several updates in a row, in the coach's words.",
    ...ABOUT,
    slots: {
      coach: COACH,
      words: { field: "note", max: NOTE_MAX },
    },
    messages: {
      note: {
        subject: "A message from {coach}",
        text: "{words}",
        push: { title: "{coach}", body: "Sent you a message about your updates." },
      },
    },
  },
  updateNotice: {
    label: "Missed updates notice",
    description:
      "After as many updates missed in a row as Programs settings say, in the business's own words. " +
      "Only when that is turned on.",
    ...ABOUT,
    slots: { words: { setting: "updatesNoticeWords", max: NOTE_MAX } },
    messages: {
      notice: {
        subject: "About your updates",
        text: "{words}",
        push: { title: "About your updates", body: "You've missed a few. Open to read more." },
      },
    },
  },
} satisfies Record<string, RoutineMailSpec>;
