// What the host tells people about gradings by itself (stage 175; routine mail, ADR 0590): that
// they are ready and invited, that they passed, and a note a coach shared. To the person and each
// parent whose link is live; a pass and a note go to a parent only where parents see the levels
// (`guardians.when`, ADR 2072). Each waits two minutes, so an undone press tells nobody.
import type { RoutineMailSpec, RoutineSlotSpec } from "@composable-os/sdk";

const WHEN = {
  grading: { field: "grading.name" },
  short: { field: "grading.name", max: 40 },
  when: {
    field: "grading.startsAt",
    format: "datetime",
    zone: "grading.timezone",
    optional: true,
  },
} satisfies Record<string, RoutineSlotSpec>;
// The level's own name, which somebody at the business wrote, and not the copy on the record: the
// host made that one, so a message showing it waited for a person to approve it.
const LEVEL = {
  level: { field: "level.name" },
  mark: { field: "level.name", max: 40 },
} satisfies Record<string, RoutineSlotSpec>;

/** Texts, alerts and the Training tab, for every kind. */
const PHONE = { channels: ["email", "text", "push"], open: { screen: "training" } } as const;

export const levelsRoutineMail = {
  gradingInvitation: {
    label: "Invitations to a grading",
    description:
      "When somebody is invited to a grading: the level they are ready for, and when it is. To the " +
      "{term:customer} and their parents or guardians.",
    about: "invitation",
    essential: false,
    ...PHONE,
    until: "grading.startsAt",
    slots: { ...WHEN, ...LEVEL },
    messages: {
      invited: {
        subject: "You're ready for {level}",
        text: [
          "You're ready for {level}.",
          "{grading}[: {when}].",
          "Sign in to book your place, or to say not this time.",
        ].join("\n"),
        textMessage: "You're ready for {mark}. {short}[: {when}]. Sign in to book.",
        push: { title: "You're ready for a grading", body: "{mark}[, {when}]." },
        guardian: {
          subject: "{member} is ready for {level}",
          text: [
            "{member} is ready for {level}.",
            "{grading}[: {when}].",
            "Sign in to book their place, or to say not this time.",
          ].join("\n"),
          textMessage: "{member} is ready for {mark}[: {when}]. Sign in to book.",
          push: { title: "Ready for a grading", body: "{member}, for {mark}." },
        },
      },
    },
  },
  gradingResult: {
    label: "Grading results",
    description:
      "When somebody passes a level, and a note staff share on a grading, once. To the " +
      "{term:customer} and, where parents see the levels, their parents or guardians.",
    about: "result",
    essential: false,
    ...PHONE,
    slots: { ...LEVEL, note: { field: "said", max: 300, optional: true } },
    messages: {
      passed: {
        subject: "You passed {level}",
        text: ["You passed {level}. Well done!", "[A note for you: {note}]"].join("\n"),
        textMessage: "You passed {mark}. Well done!",
        push: { title: "You passed!", body: "You're now at {mark}." },
        guardian: {
          subject: "{member} passed {level}",
          text: ["{member} passed {level}.", "[A note from the grading: {note}]"].join("\n"),
          textMessage: "{member} passed {mark}.",
          push: { title: "They passed!", body: "{member} is now at {mark}." },
        },
      },
      note: {
        subject: "A note on your grading",
        text: ["You passed {level}, and there's a note on it.", "[A note for you: {note}]"].join(
          "\n",
        ),
        textMessage: "There's a note on your grading for {mark}. It's in your email.",
        push: { title: "A note on your grading", body: "There's a note on {mark} for you." },
        guardian: {
          subject: "A note on {member}'s grading",
          text: [
            "{member} passed {level}, and there's a note on it.",
            "[A note from the grading: {note}]",
          ].join("\n"),
          textMessage: "There's a note on {member}'s grading for {mark}. It's in your email.",
          push: { title: "A note on a grading", body: "{member}: a note on {mark}." },
        },
      },
      notYet: {
        subject: "A note on your grading",
        text: ["Not yet for {level} this time.", "[A note for you: {note}]"].join("\n"),
        textMessage: "There's a note on your grading for {mark}. It's in your email.",
        push: { title: "A note on your grading", body: "There's a note on {mark} for you." },
        guardian: {
          subject: "A note on {member}'s grading",
          text: ["Not yet for {level} this time.", "[A note from the grading: {note}]"].join("\n"),
          textMessage: "There's a note on {member}'s grading for {mark}. It's in your email.",
          push: { title: "A note on a grading", body: "{member}: a note on {mark}." },
        },
      },
    },
  },
} satisfies Record<string, RoutineMailSpec>;
