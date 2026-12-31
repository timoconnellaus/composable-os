// What the demo gym lends (stage 185): towels and belts by how many there are, numbered glove sets,
// and a wall of lockers members can take themselves. Three things are out: a belt back today, gloves
// for the week, and a locker for the visit. All of them cost nothing, so the demo owes nobody money.
import {
  addDays,
  type DemoOptions,
  type DemoStep,
  imports,
  localInstant,
  ref,
} from "@composable-os/demo-data";
import type { Member } from "./members.ts";

export const TOWELS = "hire:towels";

const each = (prefix: string, name: string, count: number) =>
  Array.from({ length: count }, (_, i) => ({
    key: `${prefix}:${i + 1}`,
    name: `${name} ${i + 1}`,
  }));

/** What can be hired. Before the gear a class needs, which lends the towels. */
export function hireSteps(o: DemoOptions): DemoStep[] {
  const at = localInstant(addDays(o.anchor, -40), "10:00", o.timeZone);
  const gear = { kind: "gear", lengthUnit: "visit", state: "active" };
  return [
    ...imports(
      "shop.hire",
      [
        { key: TOWELS, values: { ...gear, name: "Towels" } },
        { key: "hire:belts", values: { ...gear, name: "Lifting belts", price: 0, notBack: 60 } },
        {
          key: "hire:gloves",
          values: {
            ...gear,
            name: "Boxing gloves",
            length: 7,
            lengthUnit: "days",
            price: 0,
            notBack: 45,
          },
        },
        {
          key: "hire:lockers",
          values: {
            ...gear,
            kind: "locker",
            name: "Lockers",
            description: "By the changing rooms. Bring your own padlock.",
            price: 0,
            monthPrice: 20,
            open: true,
          },
        },
      ],
      { at },
    ),
    ...imports(
      "shop.hireunit",
      [
        {
          key: "hireunit:towels",
          values: { name: "Towels", hire: ref(TOWELS), shared: true, most: 40, state: "active" },
        },
        {
          key: "hireunit:belts",
          values: {
            name: "Lifting belts",
            hire: ref("hire:belts"),
            shared: true,
            most: 8,
            state: "active",
          },
        },
        ...each("hireunit:gloves", "Glove set", 6).map(({ key, name }, i) => ({
          key,
          values: {
            name,
            hire: ref("hire:gloves"),
            size: i < 3 ? "M" : "L",
            order: i,
            state: "active",
          },
        })),
        ...each("hireunit:locker", "Locker", 24).map(({ key, name }, i) => ({
          key,
          values: {
            name,
            hire: ref("hire:lockers"),
            ...(i >= 16 ? { size: "Tall" } : {}),
            order: i,
            state: "active",
          },
        })),
      ],
      { at },
    ),
  ];
}

/** What is out now, lent at the desk to three of the members. */
export function loanSteps(people: Member[]): DemoStep[] {
  const lent = [
    { key: "belt", hire: "hire:belts" },
    { key: "gloves", hire: "hire:gloves", unit: "hireunit:gloves:4" },
    { key: "locker", hire: "hire:lockers", unit: "hireunit:locker:12" },
  ];
  return lent.flatMap(({ key, hire, unit }, i) => {
    const person = people.filter((p) => p.holding)[20 + i * 7];
    return person
      ? [
          {
            key: `loan:${key}`,
            op: "record.create",
            input: {
              object: "shop.loan",
              values: {
                hire: ref(hire),
                person: ref(person.key),
                each: "once",
                ...(unit ? { unit: ref(unit) } : {}),
              },
            },
            makes: { object: "shop.loan" },
          },
        ]
      : [];
  });
}
