// A class's own page: its states for the mockups in .kim/mockups/gym/classes-changes/
// (design/mockups.json).
import type { ClassPageViewProps } from "./class-page.tsx";

const main: ClassPageViewProps = {
  name: "Bodyweight",
  description: "7 times a week · 60 min · The floor · 14 a class",
  times: [
    {
      id: "t1",
      label: "6:00 am",
      title: "Mon, Wed, Fri",
      facts: "60 min · The floor · 14 · session 1",
    },
    {
      id: "t2",
      label: "6:45 pm",
      title: "Mon, Thu, Fri",
      facts: "60 min · The floor · 14 · session 2",
    },
    { id: "t3", label: "9:30 am", title: "Sat", facts: "60 min · The floor · 14 · session 3" },
  ],
  programs: [
    {
      id: "p1",
      label: "Now",
      title: "Bodyweight, term 1",
      facts: "Week 3 of 8 · 3 sessions a week",
    },
    {
      id: "p2",
      label: "Next",
      title: "Bodyweight, term 2",
      facts: "From Mon 8 Feb · 8 weeks",
      tag: "Draft",
    },
  ],
};

export const fixture = {
  main,
  phone: { ...main, phone: true },
  // A class with a booking rule of its own.
  ownRule: {
    name: "Handstand workshop",
    description: "One-off · 120 min · The floor · 16 a class",
    times: [
      {
        id: "t1",
        label: "10:30 am",
        title: "Sat 16 Jan",
        facts: "120 min · The floor · 16",
      },
    ],
    programs: [],
    ownRules: ["Booking opens 30 days before. The gym's is 7."],
  },
} satisfies Record<string, ClassPageViewProps>;
