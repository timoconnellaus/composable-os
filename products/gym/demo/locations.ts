// The demo gym's second location (stage 191): Harbour Road, open since the demo's history began, with
// one room and its own classes (timetable.ts). Every plan works at both, and one member in six calls
// it home, so each screen that says where says so.
import { type DemoOptions, type DemoStep, localInstant, ref } from "@composable-os/demo-data";
import type { Member } from "./members.ts";
import { AT_HARBOUR, HARBOUR } from "./places.ts";
import { began } from "./timetable.ts";

/** First of all: a plan that is already on sale would need an answer about it. */
export function locationSteps(o: DemoOptions): DemoStep[] {
  return [
    {
      key: HARBOUR,
      op: "location.create",
      input: {
        name: "Harbour Road",
        shortName: "Harbour",
        address: "4 Harbour Road, Wollongong NSW 2500",
        phone: "+61 491 570 110",
        gettingThere: "Down the lane beside the boat shed. Park on the street after 6 pm.",
      },
      at: localInstant(began(o), "04:00", o.timeZone),
      makes: { object: "location" },
    },
  ];
}

/** Whose home it is: everybody whose own classes are there, and a few besides. */
export function homeSteps(list: Member[]): DemoStep[] {
  return list
    .filter((m) => m.slots.some((slot) => slot.startsWith("harbour-")))
    .map((m) => ({
      key: `home:${m.key}`,
      op: "person.location.set",
      input: { personId: ref(m.key), location: AT_HARBOUR },
      together: "homes",
    }));
}
