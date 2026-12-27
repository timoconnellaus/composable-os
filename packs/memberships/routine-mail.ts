// Memberships' routine mail (ADR 0590): one email, sent once, a few days before an intro pass ends,
// naming the plan the business picked to follow it (stage 170). The host decides who it goes to
// (the pass's Person, or a child's parents and guardians), fills in the words and keeps to what
// they said about being written to: it is a follow-up, which anyone may stop (ADR 0675).
import type { RoutineMailSpec } from "@composable-os/sdk";

export const membershipsRoutineMail = {
  passEnding: {
    label: "What comes after an intro",
    description:
      "Three days before a pass ends, when its pass type says which plan to suggest. Once, and " +
      "never to someone who has a membership or another pass that goes on longer.",
    about: "pass",
    purpose: "follow_up",
    slots: {
      pass: { field: "title" },
      plan: { field: "passtype.suggestPlan.title" },
      day: { field: "until", format: "date" },
      link: { link: "plansUrl" },
    },
    messages: {
      suggest: {
        subject: "Your {pass} ends on {day}",
        text: [
          "Your {pass} ends on {day}.",
          "To keep coming, have a look at {plan}[: {link}].",
          "",
          "You don't have to do anything. Nothing is charged unless you join.",
        ].join("\n"),
        guardian: {
          subject: "{member}'s {pass} ends on {day}",
          text: [
            "{member}'s {pass} ends on {day}.",
            "To keep coming, have a look at {plan}[: {link}].",
            "",
            "You don't have to do anything. Nothing is charged unless you join.",
          ].join("\n"),
        },
      },
    },
  },
} satisfies Record<string, RoutineMailSpec>;
