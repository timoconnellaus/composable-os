// The passes' staff tools and words (stage 182) against the SDK's test host: what the editor saves,
// starting a pass and moving its days by the business's clock, one pass straight after another, and
// how a pass is said. When a pass starts and what it pays for is the host's, tested in
// packages/core/test/passes-and-make-ups.test.ts.
import { createTestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import {
  blankPass,
  datesWords,
  daysOf,
  firstDays,
  lastsWords,
  type PassForm,
  passFormOf,
  passInputOf,
  passProblems,
  startsWords,
} from "../client/index.ts";
import memberships from "../index.ts";

const STAFF = { kind: "staff", userId: "usr_admin", name: "Sam" } as const;
const TYPE = {
  id: "pty_ten",
  title: "10 visits",
  price: 250,
  uses: 10,
  validDays: 21,
  status: "on_sale",
};
const PASS = {
  id: "pas_1",
  title: "10 visits",
  person: "per_priya",
  passtype: "pty_ten",
  status: "active",
  uses: 10,
  days: 21,
  starts: "staff",
};

const host = (pass: object = {}) =>
  createTestHost(memberships, {
    records: {
      "memberships.passtype": [TYPE],
      "memberships.pass": [{ ...PASS, ...pass }],
    } as never,
    operations: { "settings.timezone": () => ({ timezone: "Australia/Sydney" }) },
  });
const move = (h: ReturnType<typeof host>, input: object) =>
  h.runTool<{ from: string | null; until: string | null }>(
    "movePass",
    { passId: PASS.id, reason: "They were sick", ...input },
    { caller: STAFF },
  );

describe("starting a pass, and moving its days", () => {
  it("counts its days from the day it starts, across the end of daylight saving", async () => {
    const h = host();
    // 21 days from Thu 25 March to the last moment of Wed 14 April; the clocks change on 4 April.
    expect(await move(h, { firstDay: "2027-03-25" })).toMatchObject({
      from: "2027-03-24T13:00:00.000Z",
      until: "2027-04-14T13:59:59.999Z",
    });
    expect(h.records.get("memberships.pass")?.get(PASS.id)?.movedReason).toContain("sick");
  });

  it("moves only the last day, to the end of that day", async () => {
    const h = host({ from: "2027-03-01T13:00:00.000Z", until: "2027-03-22T12:59:59.999Z" });
    expect(await move(h, { lastDay: "2027-03-31" })).toMatchObject({
      from: "2027-03-01T13:00:00.000Z",
      until: "2027-03-31T12:59:59.999Z",
    });
  });

  it("refuses no day, days the wrong way round, and one that is void", async () => {
    await expect(move(host(), {})).rejects.toThrow("Choose the first day or the last one");
    await expect(move(host(), { firstDay: "2027-03-10", lastDay: "2027-03-09" })).rejects.toThrow(
      "The last day can't be before the first",
    );
    await expect(move(host({ status: "void" }), { firstDay: "2027-03-10" })).rejects.toThrow(
      "void",
    );
  });

  it("gives one straight after another: from the day after its last", async () => {
    const h = host({ from: "2027-03-01T13:00:00.000Z", until: "2027-03-22T12:59:59.999Z" });
    const { passId } = await h.runTool<{ passId: string }>(
      "givePass",
      { personId: PASS.person, passTypeId: TYPE.id, reason: "They paid", after: PASS.id },
      { caller: STAFF },
    );
    expect(h.records.get("memberships.pass")?.get(passId)?.from).toBe("2027-03-22T13:00:00.000Z");
  });
});

describe("the pass editor", () => {
  const typed = (change: Partial<PassForm>): PassForm => ({
    ...blankPass(),
    title: "Gym day pass",
    price: "30",
    ...change,
  });

  it("gives back a pass type it read as it was", async () => {
    const values = {
      ...TYPE,
      startsOn: "visit",
      startWithinMonths: 6,
      covers: ["classes", "sessions"],
      sessionUses: 2,
      classTypes: ["ct_1"],
      makeUps: false,
      weekdays: ["1", "5"],
      fromMinute: 540,
      untilMinute: 960,
      suggestPlan: "pln_1",
    };
    const input = passInputOf(passFormOf({ id: TYPE.id, values }), "on_sale");
    const { id, ...kept } = values;
    expect(input).toMatchObject({ passTypeId: id, ...kept });
    // One from before keeps starting the minute it is bought.
    expect(passInputOf(passFormOf({ id, values: TYPE }), "on_sale").startsOn).toBeNull();
  });

  it("asks for days when it has no number of visits, or starts later", () => {
    expect(passProblems(typed({}))).toBeNull();
    expect(passProblems(typed({ days: "" }))).toBeNull();
    expect(passProblems(typed({ endless: true, days: "" }))?.days).toBeTruthy();
    expect(passProblems(typed({ starts: "visit", days: "" }))?.days).toBeTruthy();
    expect(passProblems(typed({ uses: "0" }))?.uses).toBeTruthy();
    expect(passProblems(typed({ fromMinute: 600, untilMinute: 540 }))?.times).toBeTruthy();
  });

  it("saves what goes with the rest, and empties what does not", async () => {
    const h = host();
    const { passTypeId } = await h.runTool<{ passTypeId: string }>(
      "savePassType",
      {
        ...passInputOf(typed({ endless: true, days: "3", firstDayAhead: "30" }), "on_sale"),
        rooms: ["rom_1"],
        services: ["srv_1"],
      },
      { caller: STAFF },
    );
    expect(h.records.get("memberships.passtype")?.get(passTypeId)).toMatchObject({
      uses: null,
      validDays: 3,
      startsOn: "bought",
      firstDayAhead: 30,
      rooms: [],
      services: [],
    });
  });

  it("refuses a pass with neither visits nor days", async () => {
    await expect(
      host().runTool("savePassType", { title: "Nothing", price: 10 }, { caller: STAFF }),
    ).rejects.toThrow("Say how many");
  });
});

describe("a pass in words", () => {
  it("says days in a row by their dates", () => {
    expect(datesWords("2027-02-05", 3)).toBe("Fri 5 to Sun 7 Feb");
    expect(datesWords("2027-02-27", 3)).toBe("Sat 27 Feb to Mon 1 Mar");
    expect(datesWords("2027-02-05", 1)).toBe("Fri 5 Feb");
    expect(lastsWords({ uses: null, validDays: 3 })).toBe("3 days in a row");
    expect(lastsWords({ uses: null, validDays: 1 })).toBe("1 day");
    expect(lastsWords({ uses: 10, validDays: 30 })).toBe("Valid 30 days");
    expect(firstDays(2, "2027-02-05").map((d) => d.label)).toEqual([
      "Today",
      "Sat 6 Feb",
      "Sun 7 Feb",
    ]);
  });

  it("says what starts it, to who buys it and who has it", () => {
    expect(startsWords({ starts: "bought", startWithinMonths: null })).toBeNull();
    expect(startsWords({ starts: "visit", startWithinMonths: 6 })).toBe(
      "Starts the first time you come. Start within 6 months",
    );
    const waiting = {
      kind: "pass",
      status: "active",
      waits: "visit",
      days: 21,
      startBy: "2027-07-01T02:00:00.000Z",
      until: null,
    } as const;
    expect(daysOf(waiting)).toMatch(
      /^Your 21 days haven't started\. They start the first time you come\. Start by \d+ (Jun|Jul) 2027\.$/,
    );
    expect(daysOf({ ...waiting, waits: "staff", startBy: null }, "theirs")).toBe(
      "Its 21 days haven't started. They start when you start them.",
    );
  });
});
