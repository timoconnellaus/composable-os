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
  booking: [
    "Booking opens 7 days before.",
    "A place cancelled less than 2 hours before counts as a late cancel.",
    "Drop-in price $25.",
  ],
  pay: ["Paid by the class, $55.", "Set-up 15 min and pack-down 10 min are paid."],
};

export const fixture = {
  main,
  phone: { ...main, phone: true },
} satisfies Record<string, ClassPageViewProps>;
