// The exercise bank with progressions in it: its states for the mockups in
// .kim/mockups/gym/programs/ (design/mockups.json).
import type { BankLine, BankProgressionsViewProps } from "./bank-progressions.tsx";

const handstand: BankLine = {
  id: "p1",
  title: "Handstand",
  types: "Progression · 4 levels",
  length: "Chest to wall to Freestanding",
  who: "Beginner to Advanced",
  state: "11 programs",
};
const pullUp: BankLine = {
  id: "p2",
  title: "Pull-up",
  types: "Progression · 5 levels",
  length: "Ring row to Weighted pull-up",
  who: "Beginner to Advanced",
  state: "9 programs",
};
const pistol: BankLine = {
  id: "p3",
  title: "Pistol squat",
  types: "Progression · 3 levels",
  length: "Box pistol to Pistol",
  who: "Intermediate to Advanced",
  state: "4 programs",
};

const exercises: BankLine[] = [
  {
    id: "1",
    title: "90/90 hip switch",
    types: "Reps · Hips",
    length: "None",
    who: "Beginner",
    state: "14 programs",
  },
  {
    id: "2",
    title: "Back squat",
    types: "Weight and reps · Legs",
    length: "Barbell, rack",
    who: "Intermediate",
    state: "6 programs",
  },
  {
    id: "3",
    title: "Band-assisted pull-up",
    types: "Reps · Pull",
    length: "Band, pull-up bar",
    who: "Beginner",
    state: "9 programs",
  },
  {
    id: "4",
    title: "Chest-to-wall handstand",
    types: "Hold · Handstands",
    length: "Wall",
    who: "Intermediate",
    state: "11 programs",
  },
  {
    id: "5",
    title: "Hollow body hold",
    types: "Hold · Core",
    length: "None",
    who: "Intermediate",
    state: "16 programs",
  },
];

/** Both, by name: a progression sits among the exercises. */
const both: BankLine[] = [
  exercises[0] as BankLine,
  exercises[1] as BankLine,
  exercises[2] as BankLine,
  exercises[3] as BankLine,
  handstand,
  exercises[4] as BankLine,
  pistol,
  pullUp,
];

export const fixture = {
  both: { showing: "both", count: "215 in the bank", lines: both },
  progressions: {
    showing: "progressions",
    count: "3 progressions",
    lines: [handstand, pistol, pullUp],
  },
  open: {
    showing: "progressions",
    count: "3 progressions",
    lines: [handstand, pistol, pullUp],
    open: {
      name: "Handstand",
      summary: "Progression · 4 levels · 11 programs",
      levels: [
        { id: "l1", number: "1", name: "Chest-to-wall handstand", detail: "Hold · 30 s" },
        { id: "l2", number: "2", name: "Heel pulls", detail: "Reps · 5 each side" },
        { id: "l3", number: "3", name: "Freestanding kick-up", detail: "Reps · 8" },
        { id: "l4", number: "4", name: "Freestanding handstand", detail: "Hold · 30 s" },
      ],
      usedBy:
        "Handstands, term 4 · Bodyweight, term 1 · Lower strength, 12 weeks and 8 more programs",
    },
  },
  phone: { showing: "both", count: "215 in the bank", lines: both, phone: true },
} satisfies Record<string, BankProgressionsViewProps>;
