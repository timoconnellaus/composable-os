// @vitest-environment happy-dom
// The office's Move sheet (stage 104, ADR 1780), pressed as a person does. What matters to a
// business: only times the host says work are offered; a time of the office's own that would put
// someone in two places can't be used; anything less moves only once Move anyway is ticked; and
// what moved can be put back.
import type { JobsHooks } from "@composable-os/pack-jobs/client";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listed, type Moved, MoveVisit, type MovingVisit } from "../blocks/jobs-schedule/move.tsx";
import { ScheduleWeek } from "../blocks/jobs-schedule/week.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Times = NonNullable<ReturnType<JobsHooks["useMoveTimes"]>["data"]>;
type Sent = Record<string, unknown>;

const at = (time: string, date = "2031-06-03") => `${date}T${time}:00.000Z`;
const VISIT: MovingVisit = {
  id: "vis_1",
  title: "Lights out in the stairwell",
  place: "88 Placeholder Parade",
  startsAt: at("13:00"),
  endsAt: at("14:30"),
  zone: "UTC",
};
const SAMS = {
  starts: at("09:00", "2031-06-04"),
  ends: at("10:00", "2031-06-04"),
  staff: ["usr_sam"],
  visitId: "vis_2",
  address: "22 Mock Avenue, Fig Hollow",
  suburb: "Fig Hollow",
  sameSite: false,
};

/** The host's answer for a day: Wednesday has Sam's other visit, Thursday has Dale away. */
function answer(date: string, check?: string | null): Times {
  const base = {
    visitId: "vis_1",
    date,
    zone: "UTC",
    minutes: 90,
    travelGapMinutes: 30,
    title: "Lights out in the stairwell",
    wholeDay: false,
    client: {
      as: "customer" as const,
      label: "Customer",
      name: "Pell Quarrie",
      phone: "0491 570 158",
    },
    crew: [
      { staffId: "usr_sam", name: "Sam Okafor" },
      { staffId: "usr_dale", name: "Dale Nguyen" },
    ],
    others: [] as Times["others"],
    times: [] as Times["times"],
    next: null as string | null,
  };
  const span = (time: string) => ({
    starts: at(time, date),
    ends: new Date(Date.parse(at(time, date)) + 90 * 60_000).toISOString(),
  });
  if (date === "2031-06-04") {
    return {
      ...base,
      others: [SAMS],
      times: [span("10:30"), span("14:30")],
      ...(check
        ? {
            checked: {
              starts: check,
              ends: new Date(Date.parse(check) + 90 * 60_000).toISOString(),
              clash: check === at("09:30", date) ? [SAMS] : [],
              near: check === at("07:30", date) ? [SAMS] : [],
              working: true,
            },
          }
        : {}),
    };
  }
  if (date === "2031-06-05") {
    return {
      ...base,
      notWorking: [{ staffId: "usr_dale", reason: "away" }],
      next: "2031-06-06",
      ...(check
        ? {
            checked: {
              starts: check,
              ends: new Date(Date.parse(check) + 90 * 60_000).toISOString(),
              clash: [],
              near: [],
              working: false,
              notWorking: [{ staffId: "usr_dale", reason: "away" as const }],
            },
          }
        : {}),
    };
  }
  return { ...base, times: [span("09:00")] };
}

type Asked = { data: Times | undefined; isPending: boolean; error: unknown; refetch?: () => void };

function hooks(
  move: (input: Sent) => Promise<unknown> = async () => ({}),
  /** Answers in place of the usual one, when it gives one. */
  instead: (date: string, check?: string | null) => Asked | undefined = () => undefined,
) {
  const sent: Sent[] = [];
  const asked: { date: string; check?: string | null }[] = [];
  const jobs = {
    useMoveVisit: () => ({
      mutate: () => {},
      mutateAsync: async (input: Sent) => {
        sent.push(input);
        return move(input);
      },
      data: undefined,
      isPending: false,
      error: null,
    }),
    useMoveTimes: (visitId: string | null, date: string, check?: string | null) => {
      if (!visitId) return { data: undefined, isPending: true, error: null };
      asked.push({ date, check });
      const other = instead(date, check);
      if (other) return other;
      return { data: answer(date, check), isPending: false, error: null, refetch: () => {} };
    },
  } as unknown as Pick<JobsHooks, "useMoveVisit" | "useMoveTimes">;
  return { jobs, sent, asked };
}

let root: Root | null = null;
let box: HTMLElement;
async function open(
  jobs: ReturnType<typeof hooks>["jobs"],
  onMoved?: (moved: Moved) => void,
  visit: MovingVisit = VISIT,
) {
  box = document.body.appendChild(document.createElement("div"));
  root = createRoot(box);
  const closed = vi.fn();
  await act(async () =>
    root?.render(
      <MoveVisit jobs={jobs} visit={visit} open onOpenChange={closed} onMoved={onMoved} />,
    ),
  );
  return closed;
}
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2031-06-01T08:00:00.000Z"));
});
afterEach(async () => {
  await act(async () => root?.unmount());
  box.remove();
  vi.useRealTimers();
});

const text = () => document.body.textContent ?? "";
const button = (name: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === name) as
    | HTMLElement
    | undefined;
async function press(name: string) {
  const found = button(name);
  expect(found, `the ${name} button`).toBeTruthy();
  await act(async () => found?.click());
}
/** Chooses a time of the office's own from the "Another time" list, by the keyboard. */
async function chooseOwn(time: string) {
  const trigger = document.querySelector('[role="combobox"]') as HTMLElement | null;
  expect(trigger, "the Another time list").toBeTruthy();
  await act(async () => {
    trigger?.focus();
    trigger?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 20));
  });
  const option = [...document.querySelectorAll('[role="option"]')].find(
    (o) => o.textContent === time,
  ) as HTMLElement | undefined;
  expect(option, `${time} in the list`).toBeTruthy();
  await act(async () => {
    option?.focus();
    option?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 20));
  });
}

describe("the office's Move sheet", () => {
  it("names the visit, offers five working days and only the times the host says work", async () => {
    const { jobs } = hooks();
    await open(jobs);
    expect(text()).toContain("Move the visit at 88 Placeholder Parade");
    expect(text()).toContain(
      "Lights out in the stairwell · Pell Quarrie · 1 h 30 min · booked Tue 3 Jun, 1:00 pm · Sam and Dale",
    );
    for (const day of ["Tue 3 Jun", "Wed 4 Jun", "Thu 5 Jun", "Fri 6 Jun", "Mon 9 Jun"]) {
      expect(button(day), day).toBeTruthy();
    }
    expect(button("Sat 7 Jun")).toBeUndefined();
    await press("Wed 4 Jun");
    expect(text()).toContain("Sam and Dale on Wednesday 4 June");
    expect(text()).toContain("9:00 am–10:00 am");
    expect(text()).toContain("Sam · Fig Hollow");
    expect(button("10:30 am")).toBeTruthy();
    expect(button("2:30 pm")).toBeTruthy();
    // A time nobody was offered is not on the sheet.
    expect(button("9:30 am")).toBeUndefined();
    expect(text()).toContain("Not told by text. Ring first: 0491 570 158");
    expect(text()).toContain("On their phones");
  });

  it("moves to a time that works, only if it is still clear, and Undo puts it back", async () => {
    const { jobs, sent } = hooks();
    const moved = vi.fn<(m: Moved) => void>();
    const closed = await open(jobs, moved);
    // Nothing chosen: said at the button, and nothing is sent.
    await press("Move visit");
    expect(text()).toContain("Choose a time");
    expect(sent).toEqual([]);
    await press("Wed 4 Jun");
    await press("2:30 pm");
    await press("Move visit");
    expect(sent).toEqual([
      {
        visitId: "vis_1",
        starts: at("14:30", "2031-06-04"),
        ends: at("16:00", "2031-06-04"),
        zone: "UTC",
        onlyIfClear: true,
      },
    ]);
    expect(closed).toHaveBeenCalledWith(false);
    expect(moved).toHaveBeenCalledTimes(1);
    // Undo: back to where it was, whatever stands there now.
    await act(async () => {
      await moved.mock.calls[0]?.[0].undo();
    });
    expect(sent[1]).toEqual({
      visitId: "vis_1",
      starts: at("13:00"),
      ends: at("14:30"),
      zone: "UTC",
    });
  });

  it("never two places at once: a clashing time of the office's own has no Move anyway", async () => {
    const { jobs, sent } = hooks();
    const closed = await open(jobs);
    await press("Wed 4 Jun");
    await press("Choose another time");
    await chooseOwn("9:30 am");
    expect(text()).toContain(
      "Sam Okafor has another visit then: 9:00 am–10:00 am in Fig Hollow. This time can't be used.",
    );
    expect(document.querySelector('[role="checkbox"]')).toBeNull();
    await press("Move visit");
    expect(text()).toContain("Choose a time when everyone is free");
    expect(sent).toEqual([]);
    expect(closed).not.toHaveBeenCalled();
  });

  it("no time works when someone is away: the next day is offered, and moving anyway needs the tick", async () => {
    const { jobs, sent } = hooks();
    await open(jobs);
    await press("Thu 5 Jun");
    expect(text()).toContain("No time works on Thursday 5 June: Dale Nguyen is away.");
    expect(button("Go to Friday 6 June")).toBeTruthy();
    await press("Choose another time");
    await chooseOwn("9:00 am");
    expect(text()).toContain("Check before you move it:");
    expect(text()).toContain("Dale Nguyen is away on Thursday 5 June.");
    await press("Move visit");
    expect(text()).toContain("Tick Move anyway, or choose another time");
    expect(sent).toEqual([]);
    const reason = document.querySelector("input") as HTMLInputElement;
    await act(async () => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      set?.call(reason, "Pell asked for the morning");
      reason.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => (document.querySelector('[role="checkbox"]') as HTMLElement).click());
    await press("Move visit");
    // Past what was shown and ticked: sent without onlyIfClear, with the reason.
    expect(sent).toEqual([
      {
        visitId: "vis_1",
        starts: at("09:00", "2031-06-05"),
        ends: at("10:30", "2031-06-05"),
        zone: "UTC",
        reason: "Pell asked for the morning",
      },
    ]);
  });

  it("a short drive between sites is a warning, and Go to the next day opens it", async () => {
    const { jobs, asked, sent } = hooks();
    await open(jobs);
    await press("Wed 4 Jun");
    await press("Choose another time");
    await chooseOwn("7:30 am");
    expect(text()).toContain(
      "Less than 30 minutes from Sam Okafor's 9:00 am–10:00 am visit in Fig Hollow.",
    );
    expect(document.querySelector('[role="checkbox"]')).toBeTruthy();
    await press("Move visit");
    expect(text()).toContain("Tick Move anyway, or choose another time");
    expect(sent).toEqual([]);
    await press("Thu 5 Jun");
    await press("Go to Friday 6 June");
    expect(asked.at(-1)?.date).toBe("2031-06-06");
    expect(text()).toContain("Sam and Dale on Friday 6 June");
  });

  it("shows the host's refusal when the time went while the sheet was open", async () => {
    const { jobs } = hooks(async () => {
      throw Object.assign(new Error("That time does not work for everyone on the visit"), {
        code: "conflict",
      });
    });
    const closed = await open(jobs);
    await press("9:00 am");
    await press("Move visit");
    expect(text()).toContain("That time does not work for everyone on the visit");
    expect(closed).not.toHaveBeenCalled();
  });

  it("a time of the office's own that goes against nothing still moves only if clear", async () => {
    const { jobs, sent } = hooks();
    await open(jobs);
    await press("Wed 4 Jun");
    await press("Choose another time");
    await chooseOwn("12:00 pm");
    expect(document.querySelector('[role="checkbox"]')).toBeNull();
    await press("Move visit");
    expect(sent).toEqual([
      {
        visitId: "vis_1",
        starts: at("12:00", "2031-06-04"),
        ends: at("13:30", "2031-06-04"),
        zone: "UTC",
        onlyIfClear: true,
      },
    ]);
  });

  it("sends nothing when the check of an own time failed", async () => {
    const { jobs, sent } = hooks(undefined, (_date, check) =>
      check
        ? { data: undefined, isPending: false, error: new Error("The host did not answer") }
        : undefined,
    );
    const closed = await open(jobs);
    await press("Thu 5 Jun");
    await press("Choose another time");
    await chooseOwn("9:00 am");
    expect(text()).toContain("The host did not answer");
    expect(document.querySelector('[role="checkbox"]')).toBeNull();
    await press("Move visit");
    expect(sent).toEqual([]);
    expect(closed).not.toHaveBeenCalled();
  });

  it("sends nothing while the check of an own time has not answered, and says so", async () => {
    const { jobs, sent } = hooks(undefined, (_date, check) =>
      check ? { data: undefined, isPending: true, error: null } : undefined,
    );
    await open(jobs);
    await press("Thu 5 Jun");
    await press("Choose another time");
    await chooseOwn("9:00 am");
    await press("Move visit");
    expect(text()).toContain("Still checking that time. Try again in a moment.");
    expect(sent).toEqual([]);
  });

  it("someone the host does not judge times for is told so, and moves only with the tick", async () => {
    const refused = Object.assign(new Error("Only someone on the visit sees the times"), {
      code: "extension_error",
      details: { code: "forbidden", details: { rule: "move_times_reader" } },
    });
    const { jobs, sent } = hooks(undefined, () => ({
      data: undefined,
      isPending: false,
      error: refused,
    }));
    await open(jobs);
    await press("Choose another time");
    await chooseOwn("9:00 am");
    expect(text()).toContain("This time couldn't be checked for everyone on the visit.");
    await press("Move visit");
    expect(sent).toEqual([]);
    await act(async () => (document.querySelector('[role="checkbox"]') as HTMLElement).click());
    await press("Move visit");
    expect(sent).toHaveLength(1);
    expect(sent[0]).not.toHaveProperty("onlyIfClear");
  });

  it("Undo gives back the arrival window the move cleared", async () => {
    const { jobs, sent } = hooks();
    let moved: Moved | undefined;
    await open(
      jobs,
      (m) => {
        moved = m;
      },
      { ...VISIT, arrivalWindow: "between 1 and 3" },
    );
    await press("9:00 am");
    await press("Move visit");
    await act(async () => void (await moved?.undo()));
    expect(sent.at(-1)).toMatchObject({ starts: VISIT.startsAt, arrivalWindow: "between 1 and 3" });
  });

  it("a time the host could not judge moves only with the tick", async () => {
    const { jobs, sent } = hooks(undefined, (date, check) =>
      check ? { data: { ...answer(date), times: [] }, isPending: false, error: null } : undefined,
    );
    await open(jobs);
    await press("Wed 4 Jun");
    await press("Choose another time");
    await chooseOwn("12:00 pm");
    expect(text()).toContain("This time couldn't be checked for everyone on the visit.");
    await press("Move visit");
    expect(sent).toEqual([]);
    await act(async () => (document.querySelector('[role="checkbox"]') as HTMLElement).click());
    await press("Move visit");
    expect(sent).toHaveLength(1);
    expect(sent[0]).not.toHaveProperty("onlyIfClear");
  });

  it("asks again about an own time the host refused, and the tick starts clear", async () => {
    const again = vi.fn();
    const { jobs } = hooks(
      async () => {
        throw new Error("That time does not work for everyone on the visit");
      },
      (date, check) =>
        check
          ? { data: answer(date, check), isPending: false, error: null, refetch: again }
          : undefined,
    );
    await open(jobs);
    await press("Thu 5 Jun");
    await press("Choose another time");
    await chooseOwn("9:00 am");
    await act(async () => (document.querySelector('[role="checkbox"]') as HTMLElement).click());
    await press("Move visit");
    expect(text()).toContain("That time does not work for everyone on the visit");
    expect(again).toHaveBeenCalled();
    expect(
      (document.querySelector('[role="checkbox"]') as HTMLElement).getAttribute("aria-checked"),
    ).toBe("false");
  });

  it("a whole-day visit moves by its day and keeps its hours; someone away needs the tick", async () => {
    const day = (date: string): Times => {
      const starts = at("07:00", date);
      const ends = at("15:00", date);
      const away = date === "2031-06-05";
      return {
        ...answer("2031-06-09"),
        date,
        wholeDay: true,
        minutes: 480,
        times: away || date === "2031-06-03" ? [] : [{ starts, ends }],
        ...(date === "2031-06-03"
          ? {}
          : {
              checked: {
                starts,
                ends,
                clash: [],
                near: [],
                working: !away,
                notWorking: away ? [{ staffId: "usr_dale", reason: "away" as const }] : [],
              },
            }),
      };
    };
    const { jobs, sent } = hooks(undefined, (date) => ({
      data: day(date),
      isPending: false,
      error: null,
    }));
    await open(jobs, undefined, { ...VISIT, startsAt: at("07:00"), endsAt: at("15:00") });
    expect(text()).toContain("All day");
    expect(text()).toContain("7:00 am–3:00 pm");
    expect(text()).not.toContain("Times that work");
    expect(button("Choose another time")).toBeUndefined();
    // Its own day is not a move.
    await press("Move visit");
    expect(text()).toContain("Choose another day");
    await press("Thu 5 Jun");
    expect(text()).toContain("Dale Nguyen is away on Thursday 5 June.");
    await press("Move visit");
    expect(text()).toContain("Tick Move anyway, or choose another day");
    expect(sent).toEqual([]);
    await act(async () => (document.querySelector('[role="checkbox"]') as HTMLElement).click());
    await press("Move visit");
    expect(sent).toEqual([
      {
        visitId: "vis_1",
        starts: at("07:00", "2031-06-05"),
        ends: at("15:00", "2031-06-05"),
        zone: "UTC",
      },
    ]);
  });

  it("a whole-day visit moves to a clear day only if it is still clear", async () => {
    const { jobs, sent } = hooks(undefined, (date) => ({
      data: {
        ...answer("2031-06-09"),
        date,
        wholeDay: true,
        times: [{ starts: at("07:00", date), ends: at("15:00", date) }],
        checked: {
          starts: at("07:00", date),
          ends: at("15:00", date),
          clash: [],
          near: [],
          working: true,
        },
      },
      isPending: false,
      error: null,
    }));
    await open(jobs, undefined, { ...VISIT, startsAt: at("07:00"), endsAt: at("15:00") });
    await press("Wed 4 Jun");
    await press("Move visit");
    expect(sent).toEqual([
      {
        visitId: "vis_1",
        starts: at("07:00", "2031-06-04"),
        ends: at("15:00", "2031-06-04"),
        zone: "UTC",
        onlyIfClear: true,
      },
    ]);
  });

  it("keeps a weekend visit's own day beside the working days", async () => {
    const { jobs } = hooks();
    await open(jobs, undefined, {
      ...VISIT,
      startsAt: at("13:00", "2031-06-07"),
      endsAt: at("14:30", "2031-06-07"),
    });
    expect(button("Sat 7 Jun")).toBeTruthy();
    await press("Mon 9 Jun");
    expect(button("Sat 7 Jun")).toBeTruthy();
  });

  it("lists names as a person says them", () => {
    expect(listed(["Sam"])).toBe("Sam");
    expect(listed(["Sam", "Dale"])).toBe("Sam and Dale");
    expect(listed(["Sam", "Dale", "Kit"])).toBe("Sam, Dale and Kit");
  });
});

describe("a visit moved from the week", () => {
  it("closes its sheet when the day stays the same, so the page's note and Undo are in reach", async () => {
    const { jobs, sent } = hooks();
    const read = (data: unknown) => () => ({ data, isPending: false, error: null });
    const rostering = {
      useMe: read({ today: "2031-06-03", zone: "UTC" }),
      useWeek: read({
        zone: "UTC",
        shifts: [
          {
            id: "asg_1",
            object: "jobs.assignment",
            account: "usr_sam",
            name: "Sam Okafor",
            uncovered: false,
            title: VISIT.title,
            startsAt: VISIT.startsAt,
            endsAt: VISIT.endsAt,
            place: VISIT.place,
            kind: null,
          },
        ],
      }),
    };
    const week = {
      ...jobs,
      useVisits: read({
        items: [
          {
            id: VISIT.id,
            values: { title: VISIT.title, starts: VISIT.startsAt, ends: VISIT.endsAt },
          },
        ],
      }),
      useJobSummary: read(undefined),
      useAssignCrew: () => ({}),
      useRemoveCrew: () => ({}),
    };
    const moved: Moved[] = [];
    box = document.body.appendChild(document.createElement("div"));
    root = createRoot(box);
    await act(async () =>
      root?.render(
        <ScheduleWeek
          rostering={rostering as unknown as Parameters<typeof ScheduleWeek>[0]["rostering"]}
          jobs={week as unknown as Parameters<typeof ScheduleWeek>[0]["jobs"]}
          onMoved={(to) => moved.push(to)}
        />,
      ),
    );
    const chip = [...document.querySelectorAll<HTMLElement>('[role="button"]')].find((b) =>
      b.textContent?.includes(VISIT.title),
    );
    expect(chip, "the visit on the week").toBeTruthy();
    await act(async () => chip?.click());
    expect(button("Remove"), "the visit's sheet").toBeTruthy();
    await press("Move visit");
    await press("9:00 am");
    // The Move sheet's own button, over the visit's sheet.
    const save = [...document.querySelectorAll("button")]
      .filter((b) => b.textContent?.trim() === "Move visit")
      .at(-1);
    await act(async () => save?.click());
    expect(sent).toMatchObject([{ visitId: "vis_1", starts: at("09:00") }]);
    expect(moved).toHaveLength(1);
    expect(button("Remove"), "the visit's sheet is closed").toBeUndefined();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
});
