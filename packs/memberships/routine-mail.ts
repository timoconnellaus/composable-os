// Memberships' routine mail (ADR 0590): a pass running out, told at 14 days and 3 (stage 182), and
// three days before an intro ends, the plan the business picked to follow it (stage 170). The host decides who it goes to
// (the pass's Person, or a child's parents and guardians), fills in the words and keeps to what
// they said about being written to: the plan is a follow-up, which anyone may stop (ADR 0675).
import type { RoutineMailSpec } from "@composable-os/sdk";

export const membershipsRoutineMail = {
  passRunningOut: {
    label: "A pass running out",
    description:
      "When a pass has 14 days left and when it has 3, with a link to book. Not once it is used " +
      "up, nor when they have a membership or a pass that goes on longer.",
    about: "pass",
    essential: false,
    channels: ["email", "text", "push"],
    until: "until",
    open: { screen: "timetable" },
    slots: {
      // The pass type's own name, which a person wrote: a pass's copy of it is the host's.
      pass: { field: "passtype.title" },
      day: { field: "until", format: "date" },
      short: { field: "passtype.title", max: 40 },
      link: { link: "bookUrl" },
    },
    messages: {
      ends: {
        subject: "Your {pass} ends on {day}",
        text: "The last day of your {pass} is {day}.\n\nBook before then[: {link}].",
        textMessage: "The last day of your {short} is {day}. Book before then[: {link}].",
        push: { title: "Ends on {day}", body: "Your {short}. Book before then." },
        guardian: {
          subject: "{member}'s {pass} ends on {day}",
          text: "The last day of {member}'s {pass} is {day}.\n\nBook before then[: {link}].",
          textMessage: "The last day of {member}'s {short} is {day}. Book before then.",
          push: { title: "Ends on {day}", body: "{member}: {short}. Book soon." },
        },
      },
      notStarted: {
        subject: "Start your {pass} by {day}",
        text: "You haven't started your {pass}. {day} is the last day you can.\n\nBook[: {link}].",
        textMessage: "You haven't started your {short}. {day} is the last day you can[: {link}].",
        push: { title: "Start by {day}", body: "You haven't started your {short}." },
        guardian: {
          subject: "Start {member}'s {pass} by {day}",
          text: "{member} hasn't started their {pass}. {day} is the last day they can.\n\nBook[: {link}].",
          textMessage: "{member} hasn't started their {short}. {day} is the last day they can.",
          push: { title: "Start by {day}", body: "{member} hasn't started: {short}." },
        },
      },
    },
  },
  passEnding: {
    label: "What comes after an intro",
    description:
      "Three days before a pass ends, when its pass type says which plan to suggest. Once, and " +
      "never to someone who has a membership or another pass that goes on longer.",
    about: "pass",
    purpose: "follow_up",
    slots: {
      pass: { field: "passtype.title" },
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
