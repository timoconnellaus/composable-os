// The words the roster's screens say for what the host answers: a warning on a shift, a kind of
// time off, a regular week, how a checklist is going, a pay period's state and how someone is
// counted for pay. Each screen says them the same way because they are said here once; a wrong
// word here tells a rosterer someone is away who is not, or a person that their pay is locked
// when it is not.
import { describe, expect, it } from "vitest";
import {
  type AwayItem,
  awayKind,
  awayWhen,
  basisLabel,
  type ChecklistTick,
  canGoPast,
  checklistStateLabel,
  type MyPayPeriod,
  type Pattern,
  patternWhen,
  payPeriodState,
  type RosterShift,
  refusalNext,
  rosterRefusal,
  type StaffWarning,
  shiftName,
  shiftTime,
  tickLabel,
  warningLabel,
  warningSetIn,
} from "../client/index.ts";

const ZONE = "Australia/Sydney";

describe("a warning on a shift", () => {
  it("has its own short words for each thing the host warns of", () => {
    const codes: StaffWarning["code"][] = [
      "unavailable",
      "not_qualified",
      "outside_hours",
      "client_busy",
      "certificate",
      "uncovered",
    ];
    const words = codes.map(warningLabel);
    expect(words).toEqual([
      "Away",
      "Not qualified",
      "Outside open hours",
      "Client already booked",
      "Certificate missing",
      "Nobody on it",
    ]);
    expect(new Set(words).size).toBe(codes.length);
  });

  it("can be gone past, except when nobody is on it, and names the screen that sets it", () => {
    expect(canGoPast("unavailable")).toBe(true);
    expect(canGoPast("uncovered")).toBe(false);
    expect(warningSetIn("unavailable")).toBe("Set in “Time off”.");
    expect(warningSetIn("not_qualified")).toBe("Set in “Who may do what”.");
    expect(warningSetIn("client_busy")).toBeNull();
  });
});

describe("time off", () => {
  const away = (over: Partial<AwayItem>): AwayItem =>
    ({
      id: "saw_1",
      account: "usr_sam",
      name: "Sam",
      kind: "other",
      note: null,
      startsAt: null,
      endsAt: null,
      weekdays: [],
      startTime: null,
      endTime: null,
      fromDate: null,
      untilDate: null,
      zone: ZONE,
      ...over,
    }) as AwayItem;

  it("says which kind it is: approved leave, a regular time off, or away", () => {
    expect(awayKind("leave")).toBe("Leave");
    expect(awayKind("regular")).toBe("Regular time off");
    expect(awayKind("other")).toBe("Away");
  });

  it("a one-off is read in its own zone, not the reader's", () => {
    // 9:00 am to 5:00 pm on Wednesday 3 June in Sydney, which is Tuesday night in UTC.
    const when = awayWhen(
      away({ startsAt: "2026-06-02T23:00:00.000Z", endsAt: "2026-06-03T07:00:00.000Z" }),
    );
    expect(when).toBe("Wed 3 Jun, 9:00 am–5:00 pm");
    // The same instants for a business in Perth are two hours earlier on the clock.
    expect(
      awayWhen(
        away({
          startsAt: "2026-06-02T23:00:00.000Z",
          endsAt: "2026-06-03T07:00:00.000Z",
          zone: "Australia/Perth",
        }),
      ),
    ).toBe("Wed 3 Jun, 7:00 am–3:00 pm");
  });

  it("a regular one lists its weekdays in the week's order whatever order they were saved in", () => {
    const when = awayWhen(
      away({
        kind: "regular",
        weekdays: ["fri", "mon"],
        startTime: "06:00",
        endTime: "12:00",
        fromDate: "2026-06-01",
      }),
    );
    expect(when).toBe("Every Monday, Friday, 6:00 am–12:00 pm, from Mon 1 Jun");
  });

  it("with nothing to read (no times from the host) says nothing rather than a wrong date", () => {
    expect(awayWhen(away({}))).toBe("");
  });
});

describe("a regular week", () => {
  const pattern = (over: Partial<Pattern>): Pattern =>
    ({ weekdays: [], time: null, length: null, ...over }) as Pattern;

  it("is its days, its start and its length", () => {
    expect(patternWhen(pattern({ weekdays: ["wed", "mon"], time: "06:00", length: 60 }))).toBe(
      "Mon, Wed 6:00 am 1 h",
    );
    expect(patternWhen(pattern({ weekdays: ["sat"], time: "17:30", length: 90 }))).toBe(
      "Sat 5:30 pm 1 h 30 min",
    );
  });

  it("leaves out what the host did not give", () => {
    expect(patternWhen(pattern({ weekdays: ["tue"] }))).toBe("Tue");
    expect(patternWhen(pattern({}))).toBe("");
  });
});

describe("a shift's times", () => {
  it("a shift with no end yet shows its start alone", () => {
    expect(shiftTime({ startsAt: "2026-06-02T08:00:00.000Z", endsAt: null }, ZONE)).toBe("6:00 pm");
  });

  it("a shift with no start says nothing", () => {
    expect(shiftTime({ startsAt: null, endsAt: null }, ZONE)).toBe("");
  });

  it("a shift's own zone wins over the roster's (a business with two sites)", () => {
    expect(
      shiftTime(
        {
          startsAt: "2026-06-02T08:00:00.000Z",
          endsAt: "2026-06-02T09:00:00.000Z",
          zone: "Australia/Perth",
        },
        ZONE,
      ),
    ).toBe("4:00 pm–5:00 pm");
  });

  it("an early start is on its local day, though it is still yesterday in UTC", () => {
    // 6:00 am on Tuesday 2 June in Sydney.
    expect(
      shiftTime(
        { startsAt: "2026-06-01T20:00:00.000Z", endsAt: "2026-06-01T21:00:00.000Z" },
        ZONE,
        {
          withDate: true,
        },
      ),
    ).toBe("Tue 2 Jun, 6:00 am–7:00 am");
  });

  it("a screen reader hears that a shift is offered, and that nobody is on one", () => {
    const shift = {
      object: "rostering.shift",
      id: "shf_1",
      title: "Open up",
      kind: null,
      startsAt: "2026-06-01T20:00:00.000Z",
      endsAt: "2026-06-01T21:00:00.000Z",
      zone: ZONE,
      place: null,
      uncovered: false,
      noAccount: false,
      account: "usr_sam",
      name: "Sam",
      mine: false,
      offer: { id: "sof_1" },
      warnings: null,
      checklist: null,
    } as unknown as RosterShift;
    expect(shiftName(shift, ZONE)).toBe("Open up, Tue 2 Jun, 6:00 am–7:00 am, Sam, offered");
    expect(
      shiftName({ ...shift, offer: null, uncovered: true, account: null, name: null }, ZONE),
    ).toBe("Open up, Tue 2 Jun, 6:00 am–7:00 am, Nobody on it");
  });
});

describe("a checklist", () => {
  it("says how it is going", () => {
    expect(
      (["not_started", "in_progress", "open", "done", "missed", "cancelled"] as const).map(
        checklistStateLabel,
      ),
    ).toEqual(["Not started", "In progress", "In progress", "Done", "Missed", "Cancelled"]);
  });

  it("a tick says done or not done; a cleared one only what it was", () => {
    const tick = (over: Partial<ChecklistTick>) =>
      ({ state: "ticked", done: true, label: "Bins emptied", ...over }) as ChecklistTick;
    expect(tickLabel(tick({}))).toBe("Done: Bins emptied");
    expect(tickLabel(tick({ done: false }))).toBe("Not done: Bins emptied");
    expect(tickLabel(tick({ state: "cleared" } as Partial<ChecklistTick>))).toBe("Bins emptied");
  });
});

describe("pay", () => {
  const period = (over: Partial<MyPayPeriod>): MyPayPeriod =>
    ({
      start: "2026-06-01",
      end: "2026-06-14",
      state: "open",
      ended: false,
      version: null,
      ...over,
    }) as MyPayPeriod;

  it("a period is open, ended and not locked yet, or locked", () => {
    expect(payPeriodState(period({}))).toBe("Open");
    expect(payPeriodState(period({ ended: true }))).toBe("Ended, not locked yet");
    expect(payPeriodState(period({ state: "locked", ended: true, version: 1 }))).toBe("Locked");
  });

  it("a period locked again after a correction says which version payroll has", () => {
    expect(payPeriodState(period({ state: "locked", ended: true, version: 3 }))).toBe(
      "Locked (version 3)",
    );
  });

  it("says how someone is counted, and that anyone else is not", () => {
    expect(basisLabel("by_time")).toBe("By time (hours)");
    expect(basisLabel("by_class")).toBe("By class (shifts)");
    expect(basisLabel("not_counted")).toBe("Not counted");
    // A basis this screen does not know is never shown as counted.
    expect(basisLabel("by_something_new")).toBe("Not counted");
  });
});

describe("what to do after a refusal", () => {
  /** A refusal as a pack tool passes the host's on: the host's rule inside the tool's error. */
  const refused = (
    rule: string,
    more: Record<string, unknown> = {},
    message = "The host's words.",
  ) => ({
    name: "OperationError",
    code: "tool_failed",
    message,
    details: { code: "conflict", details: { rule, ...more } },
  });

  it("someone already on another shift then: the screen names that shift and says what to do", () => {
    const refusal = rosterRefusal(
      refused("double_booked", {
        clashes: [
          {
            other: {
              title: "Morning class",
              startsAt: "2026-06-02T20:00:00.000Z",
              endsAt: "2026-06-02T21:00:00.000Z",
            },
          },
        ],
      }),
    );
    expect(refusal.kind).toBe("double_booked");
    expect(refusal.message).toBe("The host's words.");
    expect(refusal.other?.title).toBe("Morning class");
    expect(refusalNext(refusal.kind, true)).toBe(
      "Choose someone else, or settle their other shift first.",
    );
  });

  it("a locked pay period says to reopen it first", () => {
    const refusal = rosterRefusal(refused("pay_period_locked"));
    expect(refusal.kind).toBe("pay_period_locked");
    expect(refusalNext(refusal.kind, true)).toBe(
      "Reopen the pay period first, saying why, then change the shift.",
    );
  });

  it("an offer past the cut-off says whoever rosters reassigns it", () => {
    expect(refusalNext(rosterRefusal(refused("offer_cutoff")).kind, false)).toBe(
      "Offers close before a shift starts: whoever rosters reassigns it now.",
    );
  });

  it("a roster that changed since the totals were read says to look again before locking", () => {
    expect(refusalNext(rosterRefusal(refused("roster_changed")).kind, false)).toBe(
      "Look over the totals again, then lock it.",
    );
  });

  it("a rule this screen does not know is shown in the host's words, as no rule of ours", () => {
    const refusal = rosterRefusal(refused("a_rule_added_later"));
    expect(refusal.kind).toBe("other");
    expect(refusal.message).toBe("The host's words.");
    expect(refusalNext(refusal.kind, true)).toBeNull();
  });

  it("something entered wrongly keeps the host's words for what was wrong", () => {
    const refusal = rosterRefusal({
      name: "OperationError",
      code: "invalid_input",
      message: "The end is before the start.",
    });
    expect(refusal).toEqual({ kind: "invalid", message: "The end is before the start." });
  });

  it("a refusal with no words at all still says something", () => {
    expect(rosterRefusal(null).message).toBe("That did not work. Try again.");
    expect(rosterRefusal(undefined).kind).toBe("other");
    expect(rosterRefusal("a string").kind).toBe("other");
  });
});
