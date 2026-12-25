// What to bring (stage 179): the words the host, the tools and the screens share, and what a
// manifest must have to declare gear, good to know lines and what somebody said they have.
import { describe, expect, it } from "vitest";
import {
  type ExtensionManifest,
  fillDocument,
  fillNumbers,
  GEAR,
  GEAR_CHOICES,
  type GearChoice,
  gearChoiceFields,
  gearChoicesOf,
  gearCountWords,
  gearFields,
  gearWaysWords,
  knowField,
  knowWords,
  minutesInWords,
  saidAs,
  statedInDocument,
  stillNeededWords,
  validateManifest,
} from "../src/index.ts";

const money = (amount: number) => `$${amount.toFixed(2)}`;
const choice = (name: string, way: GearChoice["way"], price = 0, must = true): GearChoice => ({
  item: name,
  name,
  must,
  way,
  price,
});

describe("good to know lines", () => {
  it("say their time the way a person would, without a full stop, each once", () => {
    const lines = {
      lines: [
        { text: "No shaving", when: "before", amount: 12, unit: "hours" },
        { text: "No hair dye", when: "before", amount: 1, unit: "weeks" },
        { text: "Arrive", when: "early", amount: 10, unit: "minutes" },
        { text: "Arrive", when: "early", amount: 1, unit: "minutes" },
        { text: "Bring water and a towel." },
        { text: "  " },
      ],
    };
    expect(knowWords([lines, { lines: [{ text: "Bring water and a towel" }] }, null])).toEqual([
      "No shaving in the 12 hours before",
      "No hair dye in the week before",
      "Arrive 10 minutes early",
      "Arrive 1 minute early",
      "Bring water and a towel",
    ]);
  });

  it("are no lines, whatever else a field holds", () => {
    for (const value of [undefined, "text", 4, {}, { lines: "x" }, { lines: [null, {}] }]) {
      expect(knowWords([value])).toEqual([]);
    }
  });
});

describe("a number of the business's settings", () => {
  const numbers = [{ name: "free cancel time", words: "6 hours", label: "Late cancel from" }];

  it("reads in the largest unit that is exact", () => {
    expect([0, 1, 90, 60, 240, 1440, 2880].map(minutesInWords)).toEqual([
      "0 minutes",
      "1 minute",
      "90 minutes",
      "1 hour",
      "4 hours",
      "1 day",
      "2 days",
    ]);
    expect([saidAs(0.5, "days"), saidAs(7, "days"), saidAs(3, "number")]).toEqual([
      "12 hours",
      "7 days",
      "3",
    ]);
  });

  it("fills its own name only: a name nothing answers to and the platform's blanks stay", () => {
    const text = "Up to {free cancel time} before, {name}. {no such thing} {term:customer}";
    expect(fillNumbers(text, numbers)).toBe(
      "Up to 6 hours before, {name}. {no such thing} {term:customer}",
    );
  });

  it("fills a document's words wherever they are, and lists what it states once", () => {
    const paper = {
      body: { blocks: [{ type: "paragraph", content: [{ text: "{free cancel time}, {name}" }] }] },
      title: "Cancel in {free cancel time}",
      count: 2,
    };
    expect(statedInDocument(paper)).toEqual(["free cancel time"]);
    expect(fillDocument(paper, numbers)).toEqual({
      body: { blocks: [{ type: "paragraph", content: [{ text: "6 hours, {name}" }] }] },
      title: "Cancel in 6 hours",
      count: 2,
    });
  });
});

describe("gear in words", () => {
  it("a reminder says what somebody still needs, never what they have or go without", () => {
    const all = [
      choice("Grip socks", "borrow", 3),
      choice("Towel", null, 0, false),
      choice("Gloves", null),
      choice("Mat", "own"),
      choice("Block", "none", 0, false),
      choice("GPS", "buy", 15),
    ];
    expect(stillNeededWords(all, false, money)).toBe(
      "grip socks to borrow at the desk ($3.00 to pay), towel (nice to have), gloves and GPS to collect at the desk ($15.00 to pay)",
    );
    expect(stillNeededWords(all, true, money)).not.toContain("to pay");
    expect(stillNeededWords([choice("Mat", "own")], false, money)).toBeNull();
  });

  it("a class list says who needs what, and who is still to ask, a must-have only", () => {
    const socks = (way: GearChoice["way"]) => [choice("Grip socks", way)];
    expect(
      gearCountWords([
        socks("borrow"),
        socks("borrow"),
        socks("borrow"),
        socks("buy"),
        socks("own"),
        socks(null),
        [choice("Towel", null, 0, false)],
      ]),
    ).toBe("3 to borrow, 1 to buy, 1 still to ask");
    expect(gearCountWords([socks("own"), []])).toBeNull();
  });

  it("the ways to have a thing", () => {
    const ways = [
      { way: "own", price: 0 },
      { way: "borrow", price: 3 },
      { way: "buy", price: 15 },
      { way: "none", price: 0 },
    ] as const;
    expect(gearWaysWords(ways, money)).toBe("bring your own, borrow for $3.00 or buy for $15.00");
    expect(gearWaysWords(ways.slice(0, 1), money)).toBe("bring your own");
  });

  it("reads what is kept, and nothing from what is not", () => {
    expect(
      gearChoicesOf({ items: [{ item: "a", way: "steal", price: -4 }, { way: "own" }, null] }),
    ).toEqual([{ item: "a", name: "", must: false, way: null, price: 0 }]);
    expect(gearChoicesOf("x")).toEqual([]);
  });
});

describe("the declarations", () => {
  const manifest = (change: (objects: Record<string, Record<string, unknown>>) => void) => {
    const objects = {
      thing: {
        label: "Thing",
        plural: "Things",
        titleField: "name",
        fields: { name: { type: "text", label: "Name", required: true }, ...gearFields() },
        gear: { ...GEAR },
      },
      klass: {
        label: "Class",
        plural: "Classes",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name", required: true },
          startsAt: { type: "datetime", label: "Starts" },
          needs: { type: "relation", label: "Gear", to: "studio.thing", many: true },
          know: knowField(),
        },
        bring: { gear: "needs", know: "know" },
      },
      booking: {
        label: "Booking",
        plural: "Bookings",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name" },
          person: { type: "relation", label: "Person", to: "person" },
          klass: { type: "relation", label: "Class", to: "studio.klass" },
          online: { type: "boolean", label: "Online" },
          state: {
            type: "select",
            label: "State",
            options: [
              { value: "booked", label: "Booked" },
              { value: "over", label: "Over" },
            ],
          },
          ...gearChoiceFields(),
        },
        states: {
          field: "state",
          initial: "booked",
          moves: [{ from: "booked", to: "over", by: ["staff"] }],
        },
        bringOf: {
          person: "person",
          of: ["klass"],
          at: "klass.startsAt",
          ...GEAR_CHOICES,
          enter: ["booked"],
          unless: "online",
        },
      },
    } as Record<string, Record<string, unknown>>;
    change(objects);
    const { issues } = validateManifest({
      id: "studio",
      name: "Studio",
      version: "0.1.0",
      contractVersion: 1,
      objects,
      permissions: { read: [], write: [], operations: [] },
    } as unknown as ExtensionManifest);
    return issues.map((i) => i.path);
  };

  it("pass as the helpers write them, with the two relations a part adds missing", () => {
    expect(manifest(() => undefined)).toEqual([]);
  });

  it("are refused where a name is not what it must be", () => {
    const bad = (object: string, key: string, over: object) =>
      manifest((o) => {
        const declared = o[object] as Record<string, object>;
        declared[key] = { ...declared[key], ...over };
      });
    expect(bad("thing", "gear", { must: "name" })).toEqual(["objects.thing.gear.must"]);
    expect(bad("thing", "gear", { borrowPrice: "borrow" })).toEqual([
      "objects.thing.gear.borrowPrice",
    ]);
    expect(bad("klass", "bring", { gear: "name" })).toContain("objects.klass.bring.gear");
    expect(bad("klass", "bring", { know: "name" })).toEqual(["objects.klass.bring.know"]);
    expect(bad("booking", "bringOf", { of: ["person"] })).toEqual(["objects.booking.bringOf.of.0"]);
    expect(bad("booking", "bringOf", { person: "klass" })).toEqual([
      "objects.booking.bringOf.person",
    ]);
    expect(bad("booking", "bringOf", { due: "name" })).toEqual(["objects.booking.bringOf.due"]);
    expect(bad("booking", "bringOf", { unless: "state" })).toEqual([
      "objects.booking.bringOf.unless",
    ]);
    expect(bad("booking", "bringOf", { enter: ["asleep"] })).toEqual([
      "objects.booking.bringOf.enter.0",
    ]);
  });
});
