// The members list with each person's program: its states for the mockups in
// .kim/mockups/gym/programs/ (design/mockups.json).
import type { MemberRow, MembersProgramsViewProps } from "./members-programs.tsx";

const rows: MemberRow[] = [
  {
    id: "1",
    initials: "AB",
    name: "Ari Benson",
    membership: "Unlimited, monthly",
    program: "Lower strength, 8 weeks · starts Mon 7 Dec",
    coach: "Tess Walker",
  },
  {
    id: "2",
    initials: "CR",
    name: "Chloe Ruiz",
    membership: "10-class pass",
    program: "",
    coach: "—",
  },
  {
    id: "3",
    initials: "JP",
    name: "Jordan Pike",
    membership: "Unlimited, monthly",
    program: "Lower strength, 8 weeks · week 3 of 8",
    coach: "Tess Walker",
  },
  {
    id: "4",
    initials: "MO",
    name: "Mia Okafor",
    membership: "3 classes a week",
    program: "",
    coach: "—",
  },
  {
    id: "5",
    initials: "NK",
    name: "Nina Kowalski",
    membership: "Unlimited, monthly",
    program: "Lower strength, 12 weeks · ends Sun 20 Dec",
    endingSoon: true,
    coach: "Tess Walker",
  },
  {
    id: "6",
    initials: "RD",
    name: "Rafael Diaz",
    membership: "Unlimited, monthly",
    program: "Rings strength · week 2 of 6",
    coach: "Kai Mercer",
  },
];

export const fixture = {
  main: { count: "6 of 148", filter: "Any program", rows },
  needsOne: {
    count: "3 of 148",
    filter: "No program, or ending soon",
    rows: rows.filter((r) => !r.program || r.endingSoon),
  },
} satisfies Record<string, MembersProgramsViewProps>;
