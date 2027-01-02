// Photos and emergencies in the demo gym (stage 178): what members said about photos of them and
// whom to call, and what the coaches of Junior Movers need to know about Leo and Ava. The questions
// themselves are the gym's setup (products/gym/setup.ts). No waiver is made: its words are the
// gym's own to write, and only a person publishes them.
import {
  addDays,
  type DemoOptions,
  type DemoStep,
  localInstant,
  ref,
} from "@composable-os/demo-data";
import { AVA, LEO, PARENT } from "./family.ts";
import type { Member } from "./members.ts";

/** Whom they named, by turn. The numbers are in the range kept for made-up ones. */
const CONTACTS = [
  ["Sam", "Partner", "+61 491 570 006"],
  ["Robin", "Mother", "+61 491 570 156"],
  ["Alex", "Brother", "+61 491 570 157"],
  ["Jo", "Friend", "+61 491 570 158"],
] as const;

export function careSteps(o: DemoOptions, people: Member[]): DemoStep[] {
  const steps: DemoStep[] = [];
  const say = (key: string, daysAgo: number, input: Record<string, unknown>) =>
    steps.push({
      key: `care:${key}`,
      op: "person.care.update",
      input: { personId: ref(key), ...input },
      together: "care",
      at: localInstant(addDays(o.anchor, -daysAgo), "10:00", o.timeZone),
    });

  // Two in three members answered when they were last at the desk. Most say yes to the gym's own
  // app, fewer to ads, and one in eight wants no photos at all, so a class list has the mark on it.
  for (const [i, m] of people.entries()) {
    if (i % 3 === 2) continue;
    const [given, relation, phone] = CONTACTS[i % CONTACTS.length] as (typeof CONTACTS)[number];
    const none = i % 8 === 0;
    say(m.key, Math.min(m.joined, 3 + (i % 25)), {
      photos: { app: !none, ads: !none && i % 2 === 0 },
      contact: { firstName: given, lastName: m.family, relation, phone },
    });
  }

  const partner = { firstName: "Sanjay", lastName: "Nair", phone: "+61 491 570 159" };
  say(PARENT, 20, {
    photos: { app: true, ads: false },
    contact: { ...partner, relation: "Partner" },
  });
  say(LEO, 20, {
    photos: { app: false, ads: false },
    contact: { ...partner, relation: "Father" },
    details: {
      allergies: "Peanuts. His adrenaline pen is in the front of his bag.",
      medicine: null,
      collect: "Priya, Sanjay or his grandmother Meera",
    },
  });
  say(AVA, 20, {
    photos: { app: true, ads: false },
    contact: { ...partner, relation: "Father" },
    details: {
      allergies: null,
      medicine: "Asthma. Her blue inhaler is in her bag.",
      collect: "Priya, Sanjay or her grandmother Meera",
    },
  });
  return steps;
}
