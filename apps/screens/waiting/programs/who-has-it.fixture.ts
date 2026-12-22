// Who has a program: its states for the mockups in .kim/mockups/gym/programs/ (design/mockups.json).
// The list is the agreed programs list's own sample (its frame 162329).
import { fixture as list } from "../../previews/frames/programs-list.ts";
import type { WhoHasItViewProps } from "./who-has-it.tsx";

export const fixture = {
  open: {
    list: list.main,
    open: {
      title: "Lower strength, 8 weeks",
      summary: "Personal program · version 3 · 8 weeks · 3 sessions a week",
      now: [
        { id: "a1", who: "Nina Kowalski", where: "Week 7 of 8", dates: "Mon 26 Oct to Sun 20 Dec" },
        { id: "a2", who: "Jordan Pike", where: "Week 3 of 8", dates: "Mon 23 Nov to Sun 17 Jan" },
        { id: "a3", who: "Ari Benson", where: "Starts Mon 7 Dec", dates: "to Sun 31 Jan" },
      ],
      before: [{ id: "a4", who: "Sam Lee", where: "Finished", dates: "Mon 3 Aug to Sun 27 Sep" }],
    },
  },
  aClass: {
    list: list.main,
    open: {
      title: "Handstands, term 4",
      summary: "Class program · version 2 · 8 weeks · 2 sessions a week",
      now: [
        {
          id: "c1",
          who: "Handstands (class type)",
          where: "Week 6 of 8",
          dates: "Mon 2 Nov to Sun 27 Dec",
        },
      ],
      before: [
        {
          id: "c2",
          who: "Handstands (class type)",
          where: "Term 3",
          dates: "Mon 3 Aug to Sun 27 Sep",
        },
      ],
    },
  },
} satisfies Record<string, WhoHasItViewProps>;
