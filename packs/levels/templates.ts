// What a new set starts from. Each opens filled in, and everything in it can be changed before it
// is saved.
import type { Style } from "./rules.ts";

export interface Template {
  key: "belts" | "swim" | "steady" | "skill";
  kind: "levels" | "skill";
  style: Style;
  levels: readonly { name: string; color: string }[];
}

const level = (name: string, color: string) => ({ name, color });

export const TEMPLATES: readonly Template[] = [
  {
    key: "belts",
    kind: "levels",
    style: "belt",
    levels: [
      level("White belt", "#ffffff"),
      level("Yellow belt", "#ffd43b"),
      level("Orange belt", "#ff8a3d"),
      level("Green belt", "#2fa35a"),
      level("Blue belt", "#3b6fe0"),
      level("Black belt", "#16181d"),
    ],
  },
  {
    key: "swim",
    kind: "levels",
    style: "mark",
    levels: [
      level("Level 1", "#bfe3f7"),
      level("Level 2", "#8fcdf0"),
      level("Level 3", "#5bb2e5"),
      level("Level 4", "#2f93d3"),
      level("Level 5", "#1a6fae"),
    ],
  },
  {
    key: "steady",
    kind: "levels",
    style: "mark",
    levels: [
      level("Beginner", "#dfe3f5"),
      level("Intermediate", "#a9b3e6"),
      level("Advanced", "#5b68c9"),
    ],
  },
  { key: "skill", kind: "skill", style: "mark", levels: [] },
];

/** The colours a level can be, first the ones the templates use. */
export const COLORS: readonly { value: string; label: string }[] = [
  { value: "#ffffff", label: "White" },
  { value: "#8a8f98", label: "Grey" },
  { value: "#ffd43b", label: "Yellow" },
  { value: "#ff8a3d", label: "Orange" },
  { value: "#d64545", label: "Red" },
  { value: "#b86bd6", label: "Purple" },
  { value: "#3b6fe0", label: "Blue" },
  { value: "#2fa35a", label: "Green" },
  { value: "#8b5a2b", label: "Brown" },
  { value: "#16181d", label: "Black" },
  { value: "#bfe3f7", label: "Palest blue" },
  { value: "#8fcdf0", label: "Pale blue" },
  { value: "#5bb2e5", label: "Sky blue" },
  { value: "#2f93d3", label: "Mid blue" },
  { value: "#1a6fae", label: "Deep blue" },
  { value: "#dfe3f5", label: "Pale lilac" },
  { value: "#a9b3e6", label: "Lilac" },
  { value: "#5b68c9", label: "Indigo" },
];
