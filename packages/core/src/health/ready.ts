// Questions a business can start from (stage 177), in plain words. A starting point, not advice:
// the settings page says to have a lawyer look before any of them holds anybody. `does` is what we
// suggest, and nothing is held until the business chooses it.
import type { HealthDoes } from "./types.ts";

export interface ReadyQuestion {
  key: string;
  text: string;
  /** As a parent is asked it; {name} is where the child's first name goes. */
  childText: string;
  noteOnYes: boolean;
  suggests: { does: HealthDoes; days?: number };
}

export const READY_QUESTIONS: readonly ReadyQuestion[] = [
  {
    key: "heart",
    text: "Do you have a heart condition, or get chest pain when you exercise?",
    childText: "Does {name} have a heart condition, or get chest pain when they exercise?",
    noteOnYes: true,
    suggests: { does: "letter" },
  },
  {
    key: "faint",
    text: "Have you fainted, or felt very dizzy, in the last year?",
    childText: "Has {name} fainted, or felt very dizzy, in the last year?",
    noteOnYes: true,
    suggests: { does: "read" },
  },
  {
    key: "injury",
    text: "Do you have an injury or an operation you're still getting over?",
    childText: "Does {name} have an injury or an operation they're still getting over?",
    noteOnYes: true,
    suggests: { does: "read" },
  },
  {
    key: "medicine",
    text: "Do you take any medicine a {term:staffmember} should know about, like an inhaler?",
    childText:
      "Does {name} take any medicine a {term:staffmember} should know about, like an inhaler?",
    noteOnYes: true,
    suggests: { does: "tell" },
  },
  {
    key: "pregnant",
    text: "Are you pregnant, or have you had a baby in the last six months?",
    childText: "Is {name} pregnant, or have they had a baby in the last six months?",
    noteOnYes: true,
    suggests: { does: "read" },
  },
  {
    key: "head_knock",
    text: "Have you had a head knock in the last two weeks?",
    childText: "Has {name} had a head knock in the last two weeks?",
    noteOnYes: true,
    suggests: { does: "days", days: 14 },
  },
  {
    key: "anything_else",
    text: "Is there anything else about your health we should know?",
    childText: "Is there anything else about {name}'s health we should know?",
    noteOnYes: true,
    suggests: { does: "tell" },
  },
];
