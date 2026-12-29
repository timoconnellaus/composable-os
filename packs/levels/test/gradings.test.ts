// Grading days in the in-memory host (stage 175): who is ready, who is invited, a pass and what it
// leaves. What only the real host decides (who may book, whose certificate opens, who is told) is in
// products/gym/scenarios/a-grading-day.test.ts.
import type { TestHost } from "@composable-os/sdk/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GradingDay, NextGrading, OnePerson, SetUp } from "../client/index.ts";
import { attendedBy, hostOf, run } from "./host.ts";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  // Midday on 25 December 2026 in Sydney.
  vi.setSystemTime(new Date("2026-12-25T01:00:00.000Z"));
});
afterEach(() => {
  vi.useRealTimers();
});

const EVENT = "evt_grading";
const event = (more: Record<string, unknown> = {}) => ({
  id: EVENT,
  name: "Grading",
  // 10:00 am on 27 February 2027 in Sydney.
  startsAt: "2027-02-26T23:00:00.000Z",
  timezone: "Australia/Sydney",
  status: "on_sale",
  ...more,
});
const onTheDay = () => vi.setSystemTime(new Date("2027-02-27T01:00:00.000Z"));

type OneSet = SetUp["sets"][number];

/** Juniors: Leo has done all Yellow takes, Ava has a skill left and Sam has two. */
async function gym(given: { events?: ReturnType<typeof event>[]; set?: object } = {}) {
  const leo = attendedBy("per_leo", 15, "2026-12-01");
  const ava = attendedBy("per_ava", 13, "2026-12-01");
  const sam = attendedBy("per_sam", 3, "2026-12-01");
  const host = hostOf({
    classes: [leo, ava, sam].flatMap((one) => one.classes),
    bookings: [leo, ava, sam].flatMap((one) => one.bookings),
    events: given.events ?? [event()],
  });
  const { set } = await run<{ set: OneSet }>(host, "save", {
    name: "Juniors",
    kind: "levels",
    style: "belt",
    certificate: true,
    levels: [
      { name: "White belt", color: "#ffffff" },
      {
        name: "Yellow belt",
        color: "#ffd43b",
        movedBy: "grading",
        classesNeeded: 15,
        skills: [{ name: "Roll" }, { name: "Fall" }],
      },
      { name: "Orange belt", color: "#ff8a3d", movedBy: "grading" },
    ],
    ...given.set,
  });
  const [white, yellow, orange] = set.levels.map((level) => level.id) as [string, string, string];
  const [roll, fall] = (set.levels[1]?.skills ?? []).map((skill) => skill.id) as [string, string];
  for (const personId of ["per_leo", "per_ava", "per_sam"]) {
    await run(host, "move", { personId, levelId: white, since: "2026-10-01" });
  }
  const tick = (personId: string, skillId: string) => run(host, "tickSkill", { personId, skillId });
  await tick("per_leo", roll);
  await tick("per_leo", fall);
  await tick("per_ava", roll);
  return { host, set, white, yellow, orange, roll, fall, tick };
}
type Gym = Awaited<ReturnType<typeof gym>>;

const make = (g: Gym, more: Record<string, unknown> = {}) =>
  run<{ result: string; gradingId: string; invited: number }>(g.host, "setGrading", {
    eventId: EVENT,
    setId: g.set.id,
    ...more,
  });
const day = (host: TestHost) => run<GradingDay>(host, "grading", { eventId: EVENT });
const one = async (host: TestHost, personId: string) =>
  (await day(host)).people.find((p) => p.person.id === personId);
const levelOf = async (g: Gym, personId: string) =>
  (await run<OnePerson>(g.host, "person", { personId })).sets[0];
const rows = (host: TestHost, object: string) => [...(host.records.get(object) ?? new Map())];
const needs = (host: TestHost) => host.records.get("ticketing.event")?.get(EVENT)?.needs ?? null;
/** Written as another pack does, with none of this one's own rules asked. */
const put = (host: TestHost, object: string, ...records: { id: string }[]) => {
  for (const record of records) host.records.get(object)?.set(record.id, record);
};

describe("grading for", () => {
  it("lists who is ready, who nearly is with what they lack, and nobody else", async () => {
    const g = await gym();
    expect(await day(g.host)).toMatchObject({
      grading: null,
      people: [],
      event: { day: "coming" },
    });
    expect((await make(g)).result).toBe("saved");
    const { grading, people } = await day(g.host);
    expect(grading).toMatchObject({ open: false, levelIds: [], set: { name: "Juniors" } });
    expect(people.map((p) => [p.person.name, p.ready, p.nearly])).toEqual([
      ["Ava Nair", false, true],
      ["Leo Nair", true, false],
    ]);
    expect(people[0]?.next).toMatchObject({
      classes: { attended: 13, needed: 15 },
      skillsDone: 1,
      skillsNeeded: 2,
    });
  });

  it("asks an invitation of whoever books, unless it is open to everybody, and keeps other needs", async () => {
    const g = await gym({
      events: [event({ needs: { match: "all", items: [{ of: "levels.level", id: "lvl_x" }] } })],
    });
    const { gradingId } = await make(g);
    const invited = { of: "levels.grading", id: gradingId };
    const other = { of: "levels.level", id: "lvl_x" };
    expect(needs(g.host)).toEqual({ match: "all", items: [other, invited] });
    await make(g, { everybody: true });
    expect(needs(g.host)).toEqual({ match: "all", items: [other] });
    await make(g);
    // Off again: the event grades nobody, and is one grading still when it is turned back on.
    expect(await run(g.host, "setGrading", { eventId: EVENT, setId: null })).toEqual({
      result: "off",
    });
    expect(needs(g.host)).toEqual({ match: "all", items: [other] });
    expect((await day(g.host)).grading).toBeNull();
    expect((await make(g)).gradingId).toBe(gradingId);
  });

  it("leaves a rule of any of several things, or for some people only, to whoever set it", async () => {
    const items = ["lvl_x", "lvl_y"].map((id) => ({ of: "levels.level", id }));
    const rules = [
      ["any", { match: "any", items }],
      ["age", { match: "all", under: 18, items }],
      ["new", { match: "all", since: "2027-01-10", items }],
      ["new", { match: "all", since: "2027-01-10", items: items.slice(0, 1) }],
    ] as const;
    for (const [rule, own] of rules) {
      const g = await gym({ events: [event({ needs: own })] });
      expect(await make(g)).toEqual({ result: "own_rule", rule });
      expect(needs(g.host)).toEqual(own);
      expect((await day(g.host)).grading).toBeNull();
      // Open to everybody asks no invitation, so the rule is as it was, then and once it is off.
      expect((await make(g, { everybody: true })).result).toBe("saved");
      await run(g.host, "setGrading", { eventId: EVENT, setId: null });
      expect(needs(g.host)).toEqual(own);
    }
    // Staff who change it while the invitation is asked for keep their change when it is off.
    const g = await gym();
    const { gradingId } = await make(g);
    const theirs = { match: "any", items: [...items, { of: "levels.grading", id: gradingId }] };
    put(g.host, "ticketing.event", event({ needs: theirs }) as never);
    await run(g.host, "setGrading", { eventId: EVENT, setId: null });
    expect(needs(g.host)).toEqual({ match: "any", items });
  });

  it("takes levels of its own set only, and lets go of invitations to a level it drops", async () => {
    const g = await gym();
    expect(await make(g, { levelIds: ["lvl_other"] })).toEqual({ result: "not_found" });
    const { gradingId } = await make(g);
    await run(g.host, "invite", { gradingId });
    expect((await one(g.host, "per_leo"))?.invitation).not.toBeNull();
    await make(g, { levelIds: [g.orange] });
    expect((await day(g.host)).people).toEqual([]);
  });
});

describe("inviting", () => {
  it("everybody ready with one press, anybody by hand, and nobody twice", async () => {
    const g = await gym();
    const { gradingId } = await make(g);
    const invite = (personIds?: string[]) =>
      run<{ invited: { id: string }[]; already: { id: string }[] }>(g.host, "invite", {
        gradingId,
        ...(personIds ? { personIds } : {}),
      });
    expect((await invite()).invited.map((p) => p.id)).toEqual(["per_leo"]);
    expect(await invite()).toMatchObject({ invited: [], already: [{ id: "per_leo" }] });
    expect((await invite(["per_sam"])).invited.map((p) => p.id)).toEqual(["per_sam"]);
    const sam = await one(g.host, "per_sam");
    expect(sam).toMatchObject({ level: { name: "Yellow belt" }, ready: false });
    await run(g.host, "uninvite", { invitationId: sam?.invitation?.id });
    expect(await one(g.host, "per_sam")).toBeUndefined();
    expect((await invite(["per_sam"])).invited).toHaveLength(1);
  });

  it("not before it is on sale, nor once it is over, and not somebody long away", async () => {
    const draft = await gym({ events: [event({ status: "draft" })] });
    const { gradingId } = await make(draft);
    expect(await run(draft.host, "invite", { gradingId })).toEqual({ result: "not_on_sale" });

    const late = await gym();
    const made = await make(late);
    // Leo's last class was on 15 December.
    vi.setSystemTime(new Date("2027-02-20T01:00:00.000Z"));
    expect(await one(late.host, "per_leo")).toMatchObject({ ready: true, away: true });
    expect(await run(late.host, "invite", { gradingId: made.gradingId })).toMatchObject({
      invited: [],
    });
    vi.setSystemTime(new Date("2027-03-01T01:00:00.000Z"));
    expect(await run(late.host, "invite", { gradingId: made.gradingId })).toEqual({
      result: "over",
    });
  });

  it("offers a person's page the gradings for their level", async () => {
    const g = await gym();
    await make(g);
    const asked = await run<{ gradings: NextGrading[] }>(g.host, "nextGradings", {
      personId: "per_leo",
    });
    expect(asked.gradings).toMatchObject([
      { name: "Grading", invited: false, levelIds: [g.white, g.yellow, g.orange] },
    ]);
  });
});

describe("invited by themselves", () => {
  const itself = { set: { inviteWhen: "itself" } };

  it("whoever is ready when the grading is made, then each once a skill or a class makes them so", async () => {
    const g = await gym(itself);
    expect((await make(g)).invited).toBe(1);
    await g.tick("per_ava", g.fall);
    const [done] = rows(g.host, "levels.done").at(-1) ?? [];
    await g.host.runAutomation("inviteOnSkill", {
      record: { object: "levels.done", id: String(done) },
    });
    // Two classes short still.
    expect((await one(g.host, "per_ava"))?.invitation).toBeNull();
    const more = attendedBy("per_ava", 2, "2026-12-20");
    put(g.host, "bookings.class", ...more.classes);
    put(g.host, "bookings.booking", ...more.bookings);
    const ran = await g.host.runAutomation("inviteAfterAClass", {
      record: { object: "bookings.booking", id: String(more.bookings[1]?.id) },
      change: { action: "updated", diff: { state: { before: "booked", after: "attended" } } },
    });
    expect(ran.error).toBeNull();
    expect(ran.undeclared).toEqual([]);
    expect((await one(g.host, "per_ava"))?.invitation).not.toBeNull();
  });

  it("when it goes on sale, and never again once they said not this time or it was taken back", async () => {
    const g = await gym({ ...itself, events: [event({ status: "draft" })] });
    expect((await make(g)).invited).toBe(0);
    put(g.host, "ticketing.event", event());
    await g.host.runAutomation("inviteOnSale", {
      record: { object: "ticketing.event", id: EVENT },
      change: { action: "updated", diff: { status: { before: "draft", after: "on_sale" } } },
    });
    const leo = await one(g.host, "per_leo");
    expect(leo?.invitation).not.toBeNull();
    await run(g.host, "uninvite", { invitationId: leo?.invitation?.id });
    await g.host.runAutomation("inviteEachMorning");
    expect((await one(g.host, "per_leo"))?.invitation).toBeNull();
  });
});

describe("on the day", () => {
  async function day2() {
    const g = await gym();
    const { gradingId } = await make(g);
    await run(g.host, "invite", { gradingId, personIds: ["per_leo", "per_ava"] });
    onTheDay();
    const grade = (personId: string, outcome: string, more = {}) =>
      run<{ result: string; resultId: string }>(g.host, "grade", {
        personId,
        levelId: g.yellow,
        outcome,
        gradingId,
        ...more,
      });
    return { ...g, gradingId, grade };
  }

  it("a pass moves the level, dated the day; twice changes nothing; undo gives it all back", async () => {
    const g = await day2();
    const first = await g.grade("per_leo", "passed");
    expect(first.result).toBe("passed");
    const theirs = await levelOf(g, "per_leo");
    expect(theirs).toMatchObject({
      level: { name: "Yellow belt", since: "2027-02-27" },
      lastGrading: { passed: true, level: "Yellow belt", by: "Jo" },
      history: [
        { name: "Yellow belt", passed: true, by: "Jo", certificate: true },
        { name: "White belt" },
      ],
    });
    const kept = () =>
      rows(g.host, "levels.standing").length + rows(g.host, "levels.result").length;
    const before = kept();
    expect(await g.grade("per_leo", "passed")).toMatchObject({
      result: "already",
      resultId: first.resultId,
    });
    expect(kept()).toBe(before);
    await run(g.host, "undoGrade", { resultId: first.resultId });
    expect(await levelOf(g, "per_leo")).toMatchObject({
      level: { name: "White belt" },
      lastGrading: null,
    });
    expect((await one(g.host, "per_leo"))?.result).toBeNull();
    expect((await g.grade("per_leo", "passed")).result).toBe("passed");
  });

  it("not yet leaves the level, keeps a note, and a pass after it takes its place", async () => {
    const g = await day2();
    await g.grade("per_ava", "not_yet", { note: "Work on the fall" });
    expect(await one(g.host, "per_ava")).toMatchObject({
      result: { passed: false, note: "Work on the fall", shared: false },
    });
    expect((await levelOf(g, "per_ava"))?.level?.name).toBe("White belt");
    await g.grade("per_ava", "not_yet", { note: "Work on the fall", share: true });
    expect((await one(g.host, "per_ava"))?.result?.shared).toBe(true);
    await g.grade("per_ava", "passed");
    expect(await levelOf(g, "per_ava")).toMatchObject({
      level: { name: "Yellow belt" },
      lastGrading: { passed: true, note: null },
    });
  });

  it("a pass and a not yet at the same moment agree, whichever is recorded first", async () => {
    /** The next result written loses to `theirs`, recorded since this one looked. */
    const beaten = (host: TestHost, theirs: { id: string }) => {
      const results = host.records.get("levels.result") ?? new Map();
      host.records.set("levels.result", results);
      const set = results.set.bind(results);
      results.set = () => {
        results.set = set;
        set(theirs.id, theirs as never);
        throw Object.assign(new Error("Already there"), { code: "conflict" });
      };
    };
    const g = await day2();
    const theirs = (outcome: string) => ({
      id: `res_${outcome}`,
      person: "per_leo",
      grading: g.gradingId,
      set: g.set.id,
      level: g.yellow,
      name: "Yellow belt",
      on: "2027-02-27",
      outcome,
      state: "given",
    });
    // Not yet is recorded while the pass gives the level: the level goes back.
    beaten(g.host, theirs("not_yet"));
    expect(await g.grade("per_leo", "passed")).toMatchObject({
      result: "already",
      resultId: "res_not_yet",
    });
    expect((await one(g.host, "per_leo"))?.result?.passed).toBe(false);
    expect((await levelOf(g, "per_leo"))?.level?.name).toBe("White belt");

    // Another pass is recorded: the level this one gave is that one's too.
    await run(g.host, "undoGrade", { resultId: "res_not_yet" });
    beaten(g.host, theirs("passed"));
    expect((await g.grade("per_leo", "passed")).resultId).toBe("res_passed");
    expect((await levelOf(g, "per_leo"))?.level?.name).toBe("Yellow belt");

    // The pass is recorded while not yet is said: it stands, with its level.
    g.host.records.get("levels.result")?.delete("res_passed");
    beaten(g.host, theirs("passed"));
    expect((await g.grade("per_leo", "not_yet")).result).toBe("already");
    expect((await one(g.host, "per_leo"))?.result?.passed).toBe(true);
    expect((await levelOf(g, "per_leo"))?.level?.name).toBe("Yellow belt");
  });

  it("a level taken back on their page takes the pass with it", async () => {
    const g = await day2();
    await g.grade("per_leo", "passed");
    const standingId = (await levelOf(g, "per_leo"))?.level?.standingId;
    await run(g.host, "undoMove", { standingId });
    expect((await one(g.host, "per_leo"))?.result).toBeNull();
  });

  it("somebody who missed it is passed later, and it still counts as that grading", async () => {
    const g = await day2();
    vi.setSystemTime(new Date("2027-03-04T01:00:00.000Z"));
    const answer = await run<{ result: string }>(g.host, "grade", {
      personId: "per_leo",
      levelId: g.yellow,
      outcome: "passed",
    });
    expect(answer.result).toBe("passed");
    expect((await levelOf(g, "per_leo"))?.level?.since).toBe("2027-03-04");
    expect((await one(g.host, "per_leo"))?.result?.passed).toBe(true);
    // Not yet is said about a grading, and Sam was at none.
    expect(
      await run(g.host, "grade", { personId: "per_sam", levelId: g.yellow, outcome: "not_yet" }),
    ).toEqual({ result: "no_grading" });
  });

  it("tells them once of a note first shared later", async () => {
    const g = await day2();
    const told = async (automation: string, resultId: string) => {
      const from = g.host.routineSends.length;
      const ran = await g.host.runAutomation(automation, {
        record: { object: "levels.result", id: resultId },
      });
      expect(ran.error).toBeNull();
      expect(ran.undeclared).toEqual([]);
      return g.host.routineSends.slice(from).map((send) => send.message);
    };
    const note = (personId: string, outcome: string, words: string, share = true) =>
      g.grade(personId, outcome, { note: words, share });
    const leo = await g.grade("per_leo", "passed");
    expect(await told("tellResult", leo.resultId)).toEqual(["passed"]);
    await note("per_leo", "passed", "Kick higher", false);
    expect(await told("tellNote", leo.resultId)).toEqual([]);
    await note("per_leo", "passed", "Kick higher");
    expect(await told("tellNote", leo.resultId)).toEqual(["note"]);
    // Put right, or hidden and shared again: they have had one.
    await note("per_leo", "passed", "Kick a little higher");
    expect(await told("tellNote", leo.resultId)).toEqual([]);

    const ava = await g.grade("per_ava", "not_yet");
    expect(await told("tellResult", ava.resultId)).toEqual([]);
    await note("per_ava", "not_yet", "Work on the fall");
    expect(await told("tellNote", ava.resultId)).toEqual(["notYet"]);

    // One shared before the two minutes are up has gone with the result.
    const sam = await note("per_sam", "passed", "Well done");
    expect(await told("tellResult", sam.resultId)).toEqual(["passed"]);
    expect(await told("tellNote", sam.resultId)).toEqual([]);

    // Over a month on it is no news.
    await run(g.host, "undoGrade", { resultId: ava.resultId });
    const late = await g.grade("per_ava", "not_yet");
    vi.setSystemTime(new Date("2027-04-05T01:00:00.000Z"));
    await note("per_ava", "not_yet", "Work on the fall");
    expect(await told("tellNote", late.resultId)).toEqual([]);
  });

  it("tells them two minutes on: a pass always, a not yet only with a note they can read", async () => {
    const g = await day2();
    const sent = async (resultId: string) => {
      const from = g.host.routineSends.length;
      const ran = await g.host.runAutomation("tellResult", {
        record: { object: "levels.result", id: resultId },
      });
      expect(ran.error).toBeNull();
      expect(ran.undeclared).toEqual([]);
      return g.host.routineSends.slice(from).map((send) => send.message);
    };
    const leo = await g.grade("per_leo", "passed");
    expect(await sent(leo.resultId)).toEqual(["passed"]);
    const quiet = await g.grade("per_ava", "not_yet", { note: "Ours" });
    expect(await sent(quiet.resultId)).toEqual([]);
    await g.grade("per_ava", "not_yet", { note: "Ours", share: true });
    expect(await sent(quiet.resultId)).toEqual(["notYet"]);
    await run(g.host, "undoGrade", { resultId: leo.resultId });
    expect(await sent(leo.resultId)).toEqual([]);
    // One put in from last year's book is dated then, and is no news.
    const old = await run<{ resultId: string }>(g.host, "grade", {
      personId: "per_sam",
      levelId: g.yellow,
      outcome: "passed",
      on: "2026-11-20",
    });
    expect((await levelOf(g, "per_sam"))?.level?.since).toBe("2026-11-20");
    expect(await sent(old.resultId)).toEqual([]);
  });
});

describe("a business with no events and no classes", () => {
  it("still passes people from their own page", async () => {
    const host = hostOf({ withoutBookings: true });
    const { set } = await run<{ set: OneSet }>(host, "save", {
      name: "Licences",
      kind: "levels",
      style: "mark",
      levels: [
        { name: "Trainee", color: "#ffffff" },
        { name: "Licensed", color: "#2fa35a", movedBy: "grading" },
      ],
    });
    await run(host, "move", { personId: "per_sam", levelId: set.levels[0]?.id });
    expect(
      await run(host, "grade", {
        personId: "per_sam",
        levelId: set.levels[1]?.id,
        outcome: "passed",
      }),
    ).toMatchObject({ result: "passed" });
    await expect(run(host, "grading", { eventId: EVENT })).rejects.toThrow();
  });
});
