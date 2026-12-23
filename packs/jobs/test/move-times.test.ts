// Stage 104, moving a visit to a time that works (ADR 1780): the times offered are the ones the
// whole crew can make, and a move says what it goes against. The host's own answer
// (`staffing.fit`: who is working, and what else they have on) is given by the test.
import { createTestHost } from "@composable-os/sdk/testing";
import { afterEach, describe, expect, it, vi } from "vitest";
import extension from "../index.ts";

const JOB = "jobs.job";
const SITE = "jobs.site";
const VISIT = "jobs.visit";
const PLACE = "jobs.assignment";

const DAY = "2031-06-03";
const NEXT_DAY = "2031-06-04";
const at = (time: string, date = DAY) => `${date}T${time}:00.000Z`;
/** A tradie's own move looks only a few weeks ahead: these tests set the day it is. */
const twoDaysBefore = () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2031-06-01T08:00:00.000Z"));
};
afterEach(() => {
  vi.useRealTimers();
});

interface FitInput {
  from: string;
  to: string;
  candidates: { starts: string; ends: string }[];
}

/** Sam and Dale on a 90 minute visit; Sam has another visit, 9:00 to 10:00, at another site. */
function hostWith(
  options: {
    rosters?: boolean;
    away?: string;
    fit?: boolean;
    sameSite?: boolean;
    /** A four hour travel gap, hours to 9 pm, and Sam on a visit just after midnight the next day. */
    longGap?: boolean;
    /** The visit is booked for a whole day, 6 am to 2 pm: before anyone's usual hours start. */
    wholeDay?: boolean;
  } = {},
) {
  const asked: FitInput[] = [];
  const host = createTestHost(extension, {
    records: {
      [SITE]: [
        { id: "site_1", name: "4 Example St", line1: "4 Example St", suburb: "Tarrow Bend" },
        { id: "site_2", name: "9 Sample Rd", line1: "9 Sample Rd", suburb: "Fig Hollow" },
      ],
      [JOB]: [
        { id: "job_1", title: "Switchboard", site: "site_1" },
        { id: "job_2", title: "Lights", site: options.sameSite ? "site_1" : "site_2" },
        { id: "job_3", title: "Night call", site: "site_2" },
      ],
      [VISIT]: [
        {
          id: "vis_1",
          job: "job_1",
          starts: at(options.wholeDay ? "06:00" : "13:00"),
          ends: at(options.wholeDay ? "14:00" : "14:30"),
          zone: "UTC",
          state: "booked",
          arrivalWindow: "between 1 and 3",
          ...(options.wholeDay ? { wholeDay: true } : {}),
        },
        {
          id: "vis_2",
          job: "job_2",
          starts: at("09:00"),
          ends: at("10:00"),
          zone: "UTC",
          state: "booked",
        },
        ...(options.longGap
          ? [
              {
                id: "vis_3",
                job: "job_3",
                starts: at("00:15", NEXT_DAY),
                ends: at("01:00", NEXT_DAY),
                zone: "UTC",
                state: "booked",
              },
            ]
          : []),
      ],
      [PLACE]: [
        { id: "pl_1", visit: "vis_1", staff: "usr_sam", state: "booked" },
        { id: "pl_2", visit: "vis_1", staff: "usr_dale", state: "booked" },
        { id: "pl_3", visit: "vis_2", staff: "usr_sam", state: "booked" },
        ...(options.longGap
          ? [{ id: "pl_4", visit: "vis_3", staff: "usr_sam", state: "booked" }]
          : []),
      ],
    },
    operations: {
      "record.contacts": () => ({
        contacts: [
          { as: "customer", label: "Customer", name: "Pell Example", phone: "0491 570 156" },
        ],
      }),
      "extensionSettings.list": () => ({
        items: [{ extension: "jobs", values: options.longGap ? { travelGapMinutes: 240 } : {} }],
      }),
      "staffing.fit": (input) => {
        if (options.fit === false) {
          throw Object.assign(new Error("Only someone who rosters asks"), { code: "forbidden" });
        }
        const fit = input as unknown as FitInput;
        asked.push(fit);
        const within = (starts: string, ends: string) => starts < fit.to && ends > fit.from;
        return {
          people: [
            { account: "usr_sam", name: "Sam Example", usualHours: true },
            { account: "usr_dale", name: "Dale Example", usualHours: true },
          ],
          shifts: [
            ...(within(at("09:00"), at("10:00"))
              ? [
                  {
                    account: "usr_sam",
                    object: PLACE,
                    id: "pl_3",
                    starts: at("09:00"),
                    ends: at("10:00"),
                  },
                ]
              : []),
            ...(options.longGap && within(at("00:15", NEXT_DAY), at("01:00", NEXT_DAY))
              ? [
                  {
                    account: "usr_sam",
                    object: PLACE,
                    id: "pl_4",
                    starts: at("00:15", NEXT_DAY),
                    ends: at("01:00", NEXT_DAY),
                  },
                ]
              : []),
          ],
          truncated: false,
          candidates: fit.candidates.map((c) => {
            const day = c.starts.slice(0, 10);
            const hours =
              c.starts.slice(11, 16) >= "07:00" &&
              c.ends.slice(11, 16) <= (options.longGap ? "21:00" : "17:00");
            const away = day === options.away;
            const working = hours && c.ends.slice(0, 10) === day && !away;
            return {
              ...c,
              working,
              ...(options.rosters
                ? {
                    notWorking: working
                      ? []
                      : [{ account: "usr_dale", reason: away ? "away" : "outside_hours" }],
                  }
                : {}),
            };
          }),
        };
      },
    },
  });
  return { host, asked };
}

interface Times {
  crew: { staffId: string; name: string }[];
  others: { starts: string; staff: string[]; address: string | null; sameSite: boolean }[];
  times: { starts: string; ends: string }[];
  notWorking?: { staffId: string; reason: string }[];
  next: string | null;
  travelGapMinutes: number;
  minutes: number;
}
const starts = (answer: Times) => answer.times.map((t) => t.starts.slice(11, 16));

describe("the times a visit can move to", () => {
  it("moveTimes offers times with everyone working, nobody elsewhere and the travel gap clear", async () => {
    const { host } = hostWith();
    const answer = await host.runTool<Times>("moveTimes", { visitId: "vis_1", date: DAY });
    expect(answer.minutes).toBe(90);
    expect(answer.travelGapMinutes).toBe(30);
    expect(answer.crew.map((c) => c.name)).toEqual(["Sam Example", "Dale Example"]);
    expect(answer.others).toMatchObject([
      { starts: at("09:00"), staff: ["usr_sam"], sameSite: false },
    ]);
    const offered = starts(answer);
    // 7:00 ends at 8:30, the gap's edge; 7:30 would end as the other visit starts.
    expect(offered.slice(0, 3)).toEqual(["07:00", "10:30", "11:00"]);
    // Where it already is is not a move.
    expect(offered).not.toContain("13:00");
    expect(offered.at(-1)).toBe("15:30");
    expect(answer.next).toBeNull();
    expect(answer.notWorking).toBeUndefined();
  });

  it("moveTimes offers no late time inside the travel gap of a visit early the next day", async () => {
    twoDaysBefore();
    const { host } = hostWith({ longGap: true });
    const answer = await host.runTool<Times>("moveTimes", { visitId: "vis_1", date: DAY });
    expect(answer.travelGapMinutes).toBe(240);
    const offered = starts(answer);
    // 18:30 ends at 20:00, four hours and a quarter before the next day's visit; 19:00 is inside.
    expect(offered.at(-1)).toBe("18:30");
    expect(offered).not.toContain("19:30");
    // What is told of the day is the day's own.
    expect(answer.others.map((o) => o.starts)).toEqual([at("09:00")]);
    // The move agrees with what was offered, either side of the line.
    const SAM = { kind: "staff" as const, userId: "usr_sam", name: "Sam Example" };
    const mine = (time: string) =>
      host.runTool("moveMyVisit", { visitId: "vis_1", starts: at(time) }, { caller: SAM });
    await expect(mine("19:00")).rejects.toMatchObject({
      code: "conflict",
      details: { rule: "move_not_offered" },
    });
    expect(await mine("18:30")).toMatchObject({ starts: at("18:30") });
  });

  it("moveTimes keeps no travel gap between two visits at one site", async () => {
    const { host } = hostWith({ sameSite: true });
    const offered = starts(await host.runTool<Times>("moveTimes", { visitId: "vis_1", date: DAY }));
    expect(offered.slice(0, 3)).toEqual(["07:00", "07:30", "10:00"]);
  });

  it("moveTimes names the next day with a time, and tells only a rosterer who is away", async () => {
    const office = hostWith({ away: DAY, rosters: true });
    const none = await office.host.runTool<Times>("moveTimes", { visitId: "vis_1", date: DAY });
    expect(none.times).toEqual([]);
    expect(none.notWorking).toEqual([{ staffId: "usr_dale", reason: "away" }]);
    expect(none.next).toBe("2031-06-04");
    const crew = hostWith({ away: DAY });
    const told = await crew.host.runTool<Times>("moveTimes", { visitId: "vis_1", date: DAY });
    expect(told.times).toEqual([]);
    expect(told.notWorking).toBeUndefined();
    expect(told.next).toBe("2031-06-04");
  });

  it("moveTimes is refused when the host will not answer for the caller", async () => {
    const { host } = hostWith({ fit: false });
    await expect(host.runTool("moveTimes", { visitId: "vis_1", date: DAY })).rejects.toMatchObject({
      code: "forbidden",
    });
  });

  it("moveTimes judges a time of the caller's own: a clash, the travel gap, and who is not working", async () => {
    const { host } = hostWith({ rosters: true });
    interface Checked {
      title: string | null;
      client: { as: string; name: string | null; phone: string | null } | null;
      checked?: {
        starts: string;
        ends: string;
        clash: { starts: string; staff: string[]; suburb: string | null; visitId: string | null }[];
        near: { starts: string; staff: string[]; suburb: string | null }[];
        working: boolean;
        notWorking?: { staffId: string; reason: string }[];
      };
    }
    const judge = (time?: string) =>
      host.runTool<Checked>("moveTimes", {
        visitId: "vis_1",
        date: DAY,
        ...(time ? { check: at(time) } : {}),
      });
    // Not asked: nothing is judged. The job's name and who to ring come either way.
    const plain = await judge();
    expect(plain.checked).toBeUndefined();
    expect(plain.title).toBe("Switchboard");
    expect(plain.client).toMatchObject({
      as: "customer",
      name: "Pell Example",
      phone: "0491 570 156",
    });
    // 9:30 to 11:00 runs into Sam's 9:00 to 10:00 visit in Fig Hollow: two places at once.
    const clash = (await judge("09:30")).checked;
    expect(clash).toMatchObject({
      starts: at("09:30"),
      ends: at("11:00"),
      working: true,
      near: [],
    });
    expect(clash?.clash).toMatchObject([
      { starts: at("09:00"), staff: ["usr_sam"], suburb: "Fig Hollow", visitId: "vis_2" },
    ]);
    // 7:30 to 9:00 ends as that visit starts: no clash, but inside the travel gap.
    const near = (await judge("07:30")).checked;
    expect(near?.clash).toEqual([]);
    expect(near?.near).toMatchObject([{ starts: at("09:00"), staff: ["usr_sam"] }]);
    // 18:00 is after Dale's hours, told to someone who rosters.
    const late = (await judge("18:00")).checked;
    expect(late).toMatchObject({
      clash: [],
      near: [],
      working: false,
      notWorking: [{ staffId: "usr_dale", reason: "outside_hours" }],
    });
    // A time that works goes against nothing.
    expect((await judge("11:00")).checked).toMatchObject({ clash: [], near: [], working: true });
  });

  it("a move keeps the reason given, and putting it back clears it", async () => {
    const { host } = hostWith({ rosters: true });
    const office = { kind: "staff" as const, userId: "usr_office", name: "Mira Example" };
    await host.runTool(
      "moveVisit",
      { visitId: "vis_1", starts: at("11:00"), reason: "  The tenant is out  " },
      { caller: office },
    );
    expect(host.records.get(VISIT)?.get("vis_1")).toMatchObject({
      movedReason: "The tenant is out",
    });
    // Put back where it came from (the Schedule's Undo): the reason goes with the rest.
    await host.runTool("moveVisit", { visitId: "vis_1", starts: at("13:00") }, { caller: office });
    expect(host.records.get(VISIT)?.get("vis_1")).toMatchObject({
      movedAt: null,
      movedReason: null,
    });
    // A later move with no reason does not keep an earlier one's.
    await host.runTool(
      "moveVisit",
      { visitId: "vis_1", starts: at("11:00"), reason: "The job before overran" },
      { caller: office },
    );
    await host.runTool("moveVisit", { visitId: "vis_1", starts: at("11:30") }, { caller: office });
    expect(host.records.get(VISIT)?.get("vis_1")).toMatchObject({
      movedReason: null,
      movedFromStarts: at("11:00"),
    });
  });

  it("a visit booked for a whole day moves by its day, keeps its hours, and only someone away counts", async () => {
    twoDaysBefore();
    interface Whole {
      wholeDay: boolean;
      times: { starts: string; ends: string }[];
      next: string | null;
      checked?: {
        starts: string;
        working: boolean;
        near: unknown[];
        notWorking?: { staffId: string; reason: string }[];
      };
    }
    const clear = hostWith({ wholeDay: true, rosters: true });
    // Its own day is no move; the next has its hours, before anyone's usual hours or not.
    const own = await clear.host.runTool<Whole>("moveTimes", { visitId: "vis_1", date: DAY });
    expect(own).toMatchObject({ wholeDay: true, times: [], next: NEXT_DAY });
    expect(own.checked).toBeUndefined();
    const next = await clear.host.runTool<Whole>("moveTimes", { visitId: "vis_1", date: NEXT_DAY });
    expect(next.times).toEqual([{ starts: at("06:00", NEXT_DAY), ends: at("14:00", NEXT_DAY) }]);
    expect(next.checked).toMatchObject({ starts: at("06:00", NEXT_DAY), working: true, near: [] });
    expect(next.checked?.notWorking).toEqual([]);
    await clear.host.runTool("moveVisit", {
      visitId: "vis_1",
      starts: at("06:00", NEXT_DAY),
      onlyIfClear: true,
    });
    expect(clear.host.records.get(VISIT)?.get("vis_1")).toMatchObject({
      starts: at("06:00", NEXT_DAY),
      ends: at("14:00", NEXT_DAY),
    });

    // Dale away that day: not offered, said to someone who rosters, and moved only past it.
    const away = hostWith({ wholeDay: true, rosters: true, away: NEXT_DAY });
    const told = await away.host.runTool<Whole>("moveTimes", { visitId: "vis_1", date: NEXT_DAY });
    expect(told.times).toEqual([]);
    expect(told.checked).toMatchObject({
      working: false,
      notWorking: [{ staffId: "usr_dale", reason: "away" }],
    });
    await expect(
      away.host.runTool("moveVisit", {
        visitId: "vis_1",
        starts: at("06:00", NEXT_DAY),
        onlyIfClear: true,
      }),
    ).rejects.toMatchObject({ code: "conflict", details: { rule: "move_not_clear" } });
    await away.host.runTool("moveVisit", { visitId: "vis_1", starts: at("06:00", NEXT_DAY) });
    expect(away.host.records.get(VISIT)?.get("vis_1")).toMatchObject({
      starts: at("06:00", NEXT_DAY),
    });
  });

  it("a time judged for someone who does not roster never says who is away", async () => {
    const { host } = hostWith({ away: DAY });
    const answer = await host.runTool<{
      checked?: { working: boolean; notWorking?: unknown };
      notWorking?: unknown;
    }>("moveTimes", { visitId: "vis_1", date: DAY, check: at("11:00") });
    expect(answer.checked?.working).toBe(false);
    expect(answer.checked).not.toHaveProperty("notWorking");
    expect(answer).not.toHaveProperty("notWorking");
  });

  it("a move clears the arrival window the customer was told, unless one is given; Undo's is put back", async () => {
    const { host } = hostWith({ rosters: true });
    const office = { kind: "staff" as const, userId: "usr_office", name: "Mira Example" };
    const visit = () => host.records.get(VISIT)?.get("vis_1");
    expect(visit()).toMatchObject({ arrivalWindow: "between 1 and 3" });
    await host.runTool("moveVisit", { visitId: "vis_1", starts: at("11:00") }, { caller: office });
    expect(visit()).toMatchObject({ arrivalWindow: null });
    await host.runTool(
      "moveVisit",
      { visitId: "vis_1", starts: at("13:00"), arrivalWindow: "between 1 and 3" },
      { caller: office },
    );
    expect(visit()).toMatchObject({ arrivalWindow: "between 1 and 3", movedAt: null });
    // A window given after a move goes when the visit is put back with none.
    await host.runTool("moveVisit", { visitId: "vis_1", starts: at("11:00") }, { caller: office });
    await host.runTool(
      "moveVisit",
      { visitId: "vis_1", starts: at("11:00"), arrivalWindow: "between 11 and 1" },
      { caller: office },
    );
    await host.runTool("moveVisit", { visitId: "vis_1", starts: at("13:00") }, { caller: office });
    expect(visit()).toMatchObject({ arrivalWindow: null, movedAt: null });
    await host.runTool(
      "moveVisit",
      { visitId: "vis_1", starts: at("13:00"), arrivalWindow: "between 1 and 3" },
      { caller: office },
    );
    await host.runTool(
      "moveVisit",
      { visitId: "vis_1", starts: at("15:00"), arrivalWindow: "between 3 and 5" },
      { caller: office },
    );
    expect(visit()).toMatchObject({ arrivalWindow: "between 3 and 5" });
  });

  it("a move back to the old time with a reason is a move of its own, not an Undo", async () => {
    const { host } = hostWith({ rosters: true });
    const office = { kind: "staff" as const, userId: "usr_office", name: "Mira Example" };
    await host.runTool("moveVisit", { visitId: "vis_1", starts: at("11:00") }, { caller: office });
    await host.runTool(
      "moveVisit",
      { visitId: "vis_1", starts: at("13:00"), reason: "Pell asked for the old time" },
      { caller: office },
    );
    expect(host.records.get(VISIT)?.get("vis_1")).toMatchObject({
      movedReason: "Pell asked for the old time",
      movedFromStarts: at("11:00"),
    });
  });

  it("moveVisit says what a move goes against, and with onlyIfClear refuses it", async () => {
    const { host } = hostWith({ rosters: true });
    const move = (time: string, onlyIfClear?: boolean) =>
      host.runTool<{ warnings: { code: string; account: string | null }[] }>("moveVisit", {
        visitId: "vis_1",
        starts: at(time),
        ...(onlyIfClear ? { onlyIfClear } : {}),
      });
    await expect(move("07:30", true)).rejects.toMatchObject({ code: "conflict" });
    await expect(move("18:00", true)).rejects.toMatchObject({ code: "conflict" });
    expect((await move("11:00", true)).warnings).toEqual([]);
    expect((await move("07:30")).warnings).toEqual([
      expect.objectContaining({ code: "travel_gap", account: "usr_sam" }),
    ]);
    expect((await move("18:00")).warnings).toEqual([
      expect.objectContaining({ code: "outside_hours", account: "usr_dale" }),
    ]);
  });

  it("moveVisit for someone the host will not answer: onlyIfClear refuses, a plain move goes ahead", async () => {
    const { host } = hostWith({ fit: false });
    await expect(
      host.runTool("moveVisit", { visitId: "vis_1", starts: at("07:30"), onlyIfClear: true }),
    ).rejects.toMatchObject({ code: "conflict", details: { rule: "move_not_checked" } });
    const moved = await host.runTool<{ starts: string; warnings: unknown[] }>("moveVisit", {
      visitId: "vis_1",
      starts: at("07:30"),
    });
    expect(moved.starts).toBe(at("07:30"));
    expect(moved.warnings).toEqual([]);
  });
  it("a moved visit keeps who moved it, when, and from when", async () => {
    const { host } = hostWith({ rosters: true });
    const office = { kind: "staff" as const, userId: "usr_office", name: "Mira Example" };
    await host.runTool("moveVisit", { visitId: "vis_1", starts: at("11:00") }, { caller: office });
    expect(host.records.get(VISIT)?.get("vis_1")).toMatchObject({
      starts: at("11:00"),
      movedVia: "office",
      movedBy: "usr_office",
      movedByName: "Mira Example",
      movedFromStarts: at("13:00"),
      movedFromEnds: at("14:30"),
    });
    // A move that is refused leaves what the last one wrote.
    await expect(
      host.runTool(
        "moveVisit",
        { visitId: "vis_1", starts: at("18:00"), onlyIfClear: true },
        { caller: office },
      ),
    ).rejects.toMatchObject({ code: "conflict" });
    expect(host.records.get(VISIT)?.get("vis_1")).toMatchObject({ movedFromStarts: at("13:00") });
    // Sent again with the same time, or only a new arrival window: it did not move again.
    await host.runTool(
      "moveVisit",
      { visitId: "vis_1", starts: at("11:00"), arrivalWindow: "11 to 1" },
      { caller: office },
    );
    expect(host.records.get(VISIT)?.get("vis_1")).toMatchObject({ movedFromStarts: at("13:00") });
    // Put back where it came from (the Schedule's Undo): as if it never moved.
    await host.runTool("moveVisit", { visitId: "vis_1", starts: at("13:00") }, { caller: office });
    expect(host.records.get(VISIT)?.get("vis_1")).toMatchObject({
      starts: at("13:00"),
      movedAt: null,
      movedBy: null,
      movedFromStarts: null,
    });
  });
  it("moveMyVisit moves a tradie's own booked visit only to an offered time, recorded as theirs", async () => {
    twoDaysBefore();
    const { host } = hostWith({ rosters: true });
    const SAM = { kind: "staff" as const, userId: "usr_sam", name: "Sam Example" };
    const mine = (startsAt: string) =>
      host.runTool<{ starts: string; ends: string }>(
        "moveMyVisit",
        { visitId: "vis_1", starts: startsAt },
        { caller: SAM },
      );
    const notOffered = { code: "conflict", details: { rule: "move_not_offered" } };
    // The travel gap, outside hours, off the quarter hour, the small hours, gone by, where it is.
    for (const time of ["07:30", "18:00", "11:10", "03:00"]) {
      await expect(mine(at(time)), time).rejects.toMatchObject(notOffered);
    }
    await expect(mine("2020-01-01T09:00:00.000Z")).rejects.toMatchObject(notOffered);
    await expect(mine(at("13:00"))).rejects.toMatchObject(notOffered);
    expect(await mine(at("11:00"))).toEqual({
      visitId: "vis_1",
      starts: at("11:00"),
      ends: at("12:30"),
    });
    expect(host.records.get(VISIT)?.get("vis_1")).toMatchObject({
      movedVia: "phone",
      movedBy: "usr_sam",
      movedByName: "Sam Example",
      movedFromStarts: at("13:00"),
      movedFromEnds: at("14:30"),
    });
    // Back where it was: a tradie's move is recorded all the same.
    await mine(at("13:00"));
    expect(host.records.get(VISIT)?.get("vis_1")).toMatchObject({
      movedBy: "usr_sam",
      movedFromStarts: at("11:00"),
    });
    // A visit whose time has come stays where it is, marked or not.
    vi.setSystemTime(new Date(at("13:30")));
    await expect(mine(at("16:00"))).rejects.toMatchObject({
      details: { rule: "visit_not_booked" },
    });
    vi.setSystemTime(new Date("2031-06-01T08:00:00.000Z"));
    // A visit already started stays where it is.
    host.records.get(VISIT)?.set("vis_1", {
      ...(host.records.get(VISIT)?.get("vis_1") as Record<string, unknown>),
      state: "on_the_way",
    } as never);
    await expect(mine(at("15:00"))).rejects.toMatchObject({
      details: { rule: "visit_not_booked" },
    });
  });

  it("moveMyVisit is refused where the time could not be checked, and an AI may not call it", async () => {
    twoDaysBefore();
    const { host } = hostWith({ fit: false });
    const SAM = { kind: "staff" as const, userId: "usr_sam", name: "Sam Example" };
    await expect(
      host.runTool("moveMyVisit", { visitId: "vis_1", starts: at("11:00") }, { caller: SAM }),
    ).rejects.toMatchObject({ details: { rule: "move_not_checked" } });
    await expect(
      host.runTool(
        "moveMyVisit",
        { visitId: "vis_1", starts: at("11:00") },
        { caller: SAM, actor: "assistant" },
      ),
    ).rejects.toMatchObject({ code: "forbidden" });
  });
});
