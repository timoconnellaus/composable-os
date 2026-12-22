// Team settings' sentences (Tradies' Team slice): each sentence shows what the business saved (the
// pack's default until it saves one), offers the usual choices with the saved one always among
// them, and saves exactly what was picked, as the kind of value the host keeps (a number, a date,
// or nothing). settings-block.test.tsx covers the switch; these cover the picks and the pay
// period's dates, which decide what payroll is given.
import type { ReactElement } from "react";
import { describe, expect, it } from "vitest";
import {
  daysWords,
  minutesWords,
  settingsProps,
} from "../blocks/rostering-settings/settings.tsx";
import type { ExtensionSettings, SettingValue } from "../client/index.ts";
import rostering from "../index.ts";

// A Tuesday: its week's Monday is 7 December.
const TODAY = "2026-12-08";

/** Rostering's settings as the host answers them: the pack's own declarations and saved values. */
const settings = (values: Record<string, SettingValue> = {}): ExtensionSettings =>
  ({
    extension: "rostering",
    label: "Rostering",
    settings: rostering.settings,
    values,
    updatedAt: null,
  }) as unknown as ExtensionSettings;

type Props = ReturnType<typeof settingsProps>;
type PressName = Extract<keyof Props, `settingSentencePress${string}`>;

/** A sentence's choices, as [value saved, words shown]. */
function choices(props: Props, press: PressName): [string, string][] {
  const items = (props[press]?.selectTriggerChildren ?? []) as ReactElement<{
    value: string;
    children: string;
  }>[];
  return items.map((el) => [el.props.value, el.props.children]);
}

/** Picks a choice of a sentence, as the person does. */
function pick(props: Props, press: PressName, value: string): void {
  props[press]?.selectTriggerProps?.onValueChange?.(value);
}

function saving(values: Record<string, SettingValue> = {}) {
  const saved: [string, SettingValue][] = [];
  const props = settingsProps(settings(values), TODAY, (name, value) => saved.push([name, value]));
  return { props, saved };
}

describe("how a sentence says a number", () => {
  it("minutes as minutes, whole hours and whole days", () => {
    expect([0, 30, 60, 90, 120, 720, 1440].map(minutesWords)).toEqual([
      "0 min",
      "30 min",
      "1 hour",
      "90 min",
      "2 hours",
      "12 hours",
      "1 day",
    ]);
  });

  it("days as days, and four weeks or more of whole weeks as weeks", () => {
    expect([1, 7, 14, 21, 28, 30, 56, 84].map(daysWords)).toEqual([
      "1 day",
      "7 days",
      "14 days",
      "21 days",
      "4 weeks",
      "30 days",
      "8 weeks",
      "12 weeks",
    ]);
  });
});

describe("a business that has saved nothing", () => {
  const { props } = saving();

  it("reads the pack's defaults: the same numbers the host uses", () => {
    const d = rostering.settings;
    expect(props.value).toBe(minutesWords(d.offerCutoffMinutes.default));
    expect(props.value2).toBe(daysWords(d.uncoveredDays.default));
    expect(props.value3).toBe(daysWords(d.dutyHorizonDays.default));
    expect(props.value4).toBe(minutesWords(d.matchMinutes.default));
    expect(props.value5).toBe(daysWords(d.enterDays.default));
    expect(props.value6).toBe(`${d.finishMissingHours.default} hours`);
    expect([props.value, props.value2, props.value3]).toEqual(["1 hour", "14 days", "8 weeks"]);
  });

  it("does not record time, pays by the fortnight, and has no pay period yet", () => {
    expect(props.checked).toBe(false);
    expect(props.value7).toBe("a fortnight");
    expect(props.value8).toBe("Not set");
    expect(props.settingSentencePress9?.says).toBe("Until it is set, no pay period is totalled.");
    expect(props.value9).toBe("Not yet");
    expect(props.settingSentencePress10?.says).toBe("Until then, pay counts the roster.");
  });
});

describe("what a pick saves", () => {
  it("a number as a number, under the setting's own name", () => {
    const { props, saved } = saving();
    pick(props, "settingSentencePress", "120");
    pick(props, "settingSentencePress2", "7");
    pick(props, "settingSentencePress3", "84");
    pick(props, "settingSentencePress5", "0");
    pick(props, "settingSentencePress6", "28");
    pick(props, "settingSentencePress7", "8");
    expect(saved).toEqual([
      ["offerCutoffMinutes", 120],
      ["uncoveredDays", 7],
      ["dutyHorizonDays", 84],
      ["matchMinutes", 0],
      ["enterDays", 28],
      ["finishMissingHours", 8],
    ]);
  });

  it("only offers numbers the host would take", () => {
    const { props } = saving();
    const within = (press: PressName, name: keyof typeof rostering.settings) => {
      const d = rostering.settings[name] as { min: number; max: number };
      for (const [value] of choices(props, press)) {
        expect(Number(value), `${name} ${value}`).toBeGreaterThanOrEqual(d.min);
        expect(Number(value), `${name} ${value}`).toBeLessThanOrEqual(d.max);
      }
    };
    within("settingSentencePress", "offerCutoffMinutes");
    within("settingSentencePress2", "uncoveredDays");
    within("settingSentencePress3", "dutyHorizonDays");
    within("settingSentencePress5", "matchMinutes");
    within("settingSentencePress6", "enterDays");
    within("settingSentencePress7", "finishMissingHours");
  });

  it("the pay period as its name, a date as the date, and no date as nothing", () => {
    const { props, saved } = saving({ payPeriodStart: "2026-11-30", recordedFrom: "2026-12-14" });
    pick(props, "settingSentencePress8", "weekly");
    pick(props, "settingSentencePress9", "2026-12-07");
    pick(props, "settingSentencePress9", "");
    pick(props, "settingSentencePress10", "2026-12-28");
    pick(props, "settingSentencePress10", "");
    expect(saved).toEqual([
      ["payPeriod", "weekly"],
      ["payPeriodStart", "2026-12-07"],
      ["payPeriodStart", null],
      ["recordedFrom", "2026-12-28"],
      ["recordedFrom", null],
    ]);
  });
});

describe("a value saved that is not one of the usual choices", () => {
  it("is shown, and is among the choices in order, so opening the list does not change it", () => {
    const { props } = saving({ offerCutoffMinutes: 45, uncoveredDays: 10 });
    expect(props.value).toBe("45 min");
    expect(choices(props, "settingSentencePress").map(([v]) => v)).toEqual([
      "30",
      "45",
      "60",
      "120",
      "240",
      "720",
      "1440",
    ]);
    expect(props.value2).toBe("10 days");
    expect(choices(props, "settingSentencePress2").map(([v]) => v)).toEqual([
      "7",
      "10",
      "14",
      "21",
      "28",
    ]);
  });

  it("a pay period start long ago is still shown as the date it is", () => {
    const { props } = saving({ payPeriodStart: "2026-06-01" });
    expect(props.value8).toBe("Mon 1 Jun");
    expect(choices(props, "settingSentencePress9")[1]).toEqual(["2026-06-01", "Mon 1 Jun"]);
  });
});

describe("when a pay period starts", () => {
  it("a weekly one can start on any day of this week", () => {
    const { props } = saving({ payPeriod: "weekly" });
    expect(choices(props, "settingSentencePress9").map(([v]) => v)).toEqual([
      "",
      "2026-12-07",
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
      "2026-12-13",
    ]);
  });

  it("a fortnightly one on any day of last week or this", () => {
    const { props } = saving({ payPeriod: "fortnightly" });
    const dates = choices(props, "settingSentencePress9").map(([v]) => v);
    expect(dates).toHaveLength(15);
    expect(dates[1]).toBe("2026-11-30");
    expect(dates.at(-1)).toBe("2026-12-13");
  });

  it("once set, the sentence says how often it repeats", () => {
    expect(
      saving({ payPeriod: "weekly", payPeriodStart: "2026-12-07" }).props.settingSentencePress9
        ?.after,
    ).toBe("and every week after.");
    expect(saving({ payPeriodStart: "2026-11-30" }).props.settingSentencePress9?.after).toBe(
      "and every fortnight after.",
    );
  });

  it("a monthly one starts on a day of the month, 1 to 28, saved as a number", () => {
    const { props, saved } = saving({ payPeriod: "monthly", payPeriodDay: 15 });
    expect(props.value7).toBe("a month");
    expect(props.value8).toBe("15");
    expect(props.settingSentencePress9?.before).toBe("Pay periods start on day");
    const days = choices(props, "settingSentencePress9").map(([v]) => Number(v));
    expect(days).toEqual(Array.from({ length: 28 }, (_, i) => i + 1));
    pick(props, "settingSentencePress9", "28");
    expect(saved).toEqual([["payPeriodDay", 28]]);
  });
});

describe("the date pay starts counting recorded hours", () => {
  it("is the start of one of the next four pay periods, never today or earlier", () => {
    const { props } = saving({ payPeriod: "fortnightly", payPeriodStart: "2026-11-30" });
    expect(choices(props, "settingSentencePress10")).toEqual([
      ["", "Not yet"],
      ["2026-12-14", "Mon 14 Dec"],
      ["2026-12-28", "Mon 28 Dec"],
      ["2027-01-11", "Mon 11 Jan"],
      ["2027-01-25", "Mon 25 Jan"],
    ]);
  });

  it("follows a weekly period's own weekday", () => {
    // Weekly from a Thursday.
    const { props } = saving({ payPeriod: "weekly", payPeriodStart: "2026-11-26" });
    expect(choices(props, "settingSentencePress10").map(([v]) => v)).toEqual([
      "",
      "2026-12-10",
      "2026-12-17",
      "2026-12-24",
      "2026-12-31",
    ]);
  });

  it("a period that starts today is not offered: it has already begun", () => {
    const { props } = saving({ payPeriod: "weekly", payPeriodStart: TODAY });
    expect(choices(props, "settingSentencePress10")[1]?.[0]).toBe("2026-12-15");
  });

  it("with no pay period start yet, the next four Mondays", () => {
    const { props } = saving();
    expect(choices(props, "settingSentencePress10").map(([v]) => v)).toEqual([
      "",
      "2026-12-14",
      "2026-12-21",
      "2026-12-28",
      "2027-01-04",
    ]);
  });

  it("a date already saved stays shown and among the choices", () => {
    const { props } = saving({ payPeriodStart: "2026-11-30", recordedFrom: "2026-11-02" });
    expect(props.value9).toBe("Mon 2 Nov");
    expect(choices(props, "settingSentencePress10").map(([v]) => v)).toContain("2026-11-02");
  });
});
