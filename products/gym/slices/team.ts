// The Team slice of the gym product (stage 86 Part J, ADR 1080): Roster, Time off, Pay and
// Procedures, then Team settings, which holds the set-up screens (patterns, who may do what,
// checklists) and lists. Checklist history stays a tab of the roster until the Team step (step 7)
// moves it to Team's home.
import type { MenuPlace, MenuSlice } from "../../src/product.ts";

export const teamPlaces: MenuPlace[] = [
  {
    key: "roster",
    label: "Roster",
    icon: "calendar-range",
    holds: [{ screen: "rostering/roster" }, { screen: "dailychecks/history" }],
  },
  { key: "timeOff", label: "Time off", icon: "plane", holds: [{ screen: "rostering/timeOff" }] },
  { key: "pay", label: "Pay", icon: "wallet", holds: [{ screen: "rostering/pay" }] },
  {
    key: "procedures",
    label: "Procedures",
    icon: "book-open",
    holds: [{ list: "knowledge.procedure" }, { screen: "knowledge/readStatus" }],
  },
];

export const team: MenuSlice = {
  key: "team",
  label: "slice.team",
  icon: "contact",
  places: ["roster", "timeOff", "pay", "procedures"],
  settings: {
    packs: ["rostering"],
    lists: ["rostering.duty", "knowledge.section"],
    screens: ["rostering/patterns", "rostering/qualifications", "rostering/checklists"],
  },
};
