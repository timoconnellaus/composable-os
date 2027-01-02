// What to bring to the demo gym (stage 179): its house rules, grip socks for Mobility (their own,
// $3.00 to borrow or a pair from the shop), a towel that Unlimited has free, chalk for kettlebells,
// and what is good to know before a class and before a first assessment. Then what a few people
// booked on the coming Mobility classes said, so a class list has something to hand over.
import { type DemoStep, ref } from "@composable-os/demo-data";
import { TOWELS } from "./hire.ts";
import type { PlannedClass } from "./timetable.ts";

const SOCKS = "gear:socks";

/** `booked` is every booking the demo makes; the coming Mobility classes are found among them. */
export function bringSteps(classes: PlannedClass[], booked: DemoStep[]): DemoStep[] {
  const gear = (
    key: string,
    values: { name: string; must: boolean; borrow: boolean; [more: string]: unknown },
  ): DemoStep => ({
    key,
    op: "x.bookings.gearSave",
    input: values,
    makes: { object: "bookings.gear", idField: "gearId" },
  });
  const steps: DemoStep[] = [
    {
      key: "houserules",
      op: "x.bookings.houseRulesSave",
      input: {
        rules: [
          { rule: "Re-rack your weights", more: "Plates and dumbbells go back where they live." },
          { rule: "Wipe down what you used", more: "Sprays and cloths are by the pillars." },
          { rule: "Ask before you film", more: "Keep other people out of the picture." },
          { rule: "Cancel up to {free cancel time} before, so someone else can come" },
          { rule: "Socks or bare feet only", roomId: ref("room:studio") },
          { rule: "Chalk stays in the bucket", classTypeId: ref("classtype:kettlebells") },
        ],
      },
    },
    gear(SOCKS, {
      name: "Grip socks",
      must: true,
      borrow: true,
      borrowPrice: 3,
      buyId: ref("variant:socks:Pair"),
    }),
    gear("gear:towel", {
      name: "Towel",
      must: false,
      borrow: true,
      borrowPrice: 2,
      freeWith: [ref("plan:unlimited")],
      lendId: ref(TOWELS),
    }),
    gear("gear:chalk", {
      name: "Block chalk",
      must: false,
      borrow: false,
      buyId: ref("variant:chalk:Single"),
    }),
  ];
  const needs = (
    key: string,
    kind: "classType" | "service",
    id: string,
    gearIds: string[],
    lines: object[],
  ): DemoStep => ({
    key: `bring:${key}`,
    op: "x.bookings.bringSave",
    input: { kind, id: ref(id), gearIds: gearIds.map((g) => ref(g)), know: { lines } },
  });
  steps.push(
    needs(
      "mobility",
      "classType",
      "classtype:mobility",
      [SOCKS, "gear:towel"],
      [
        { text: "Arrive", when: "early", amount: 5, unit: "minutes" },
        { text: "Mats and blocks are here for you" },
      ],
    ),
    needs(
      "kettlebells",
      "classType",
      "classtype:kettlebells",
      ["gear:chalk"],
      [{ text: "Bring water and a towel" }],
    ),
    needs(
      "assessment",
      "service",
      "service:assessment",
      [],
      [
        { text: "Arrive", when: "early", amount: 10, unit: "minutes" },
        { text: "No hard training", when: "before", amount: 24, unit: "hours" },
      ],
    ),
  );
  // Two who borrow, one who buys a pair, then those with their own, on each coming class.
  const said = ["borrow", "borrow", "buy", "own", "own"] as const;
  for (const c of classes) {
    if (c.offset < 0 || c.series.type !== "mobility") continue;
    const made = booked.find((s) => s.key === `bookings:${c.key}`)?.input as
      | { create: { key: string }[] }
      | undefined;
    for (const [i, one] of (made?.create ?? []).slice(0, said.length).entries()) {
      steps.push({
        key: `gear:${one.key}`,
        op: "x.bookings.changeGear",
        input: { bookingId: ref(one.key), gear: [{ item: ref(SOCKS), way: said[i] }] },
        tolerate: ["refused"],
        together: "gear",
      });
    }
  }
  return steps;
}
