// Team settings (Tradies' Team slice): how the roster, timesheets and pay periods work, as
// sentences whose choices are Rostering's settings, then the duties. The view (settings-view.tsx)
// draws it; this file holds its data: core's extensionSettings for Rostering (each choice saved as
// it is picked, checked by the host), the duties and their running series, and the checklists'
// steps. Nothing here decides what a setting does or whether a value is allowed: the host refuses
// what it will not take, and the refusal is shown.

import type { ScreenLinks } from "@composable-os/client";
import {
  addDays,
  DUTY_OBJECT,
  dayLabel,
  dutyRows,
  type ExtensionSettings,
  type RosteringHooks,
  rosterRefusal,
  type SettingValue,
  weekOf,
} from "@composable-os/pack-rostering/client";
import { t } from "@composable-os/pack-rostering/messages";
import type { ComponentProps } from "react";
import { FieldError } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { SelectItem } from "../ui-select/select.tsx";
import type { SettingSentence } from "../ui-setting-sentence/setting-sentence.tsx";
import { TeamSettingsView, type TeamSettingsViewProps } from "./settings-view.tsx";

type Hooks = Pick<
  RosteringHooks,
  "useMe" | "useSettings" | "useSaveSettings" | "useDuties" | "useDutySeries" | "useChecklists"
>;

/** One choice of a sentence: the value saved and the words shown. */
type Choice = { value: string; label: string };

/** What a sentence's choice says when a setting is saved. */
type Save = (name: string, value: SettingValue) => void;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Minutes as a sentence says them: "30 min", "1 hour", "1 day". */
export function minutesWords(n: number): string {
  if (n > 0 && n % 1440 === 0) return plural(n / 1440, "day");
  if (n > 0 && n % 60 === 0) return plural(n / 60, "hour");
  return `${n} min`;
}

/** Days as a sentence says them: "14 days", "8 weeks". */
export function daysWords(n: number): string {
  return n > 0 && n % 7 === 0 && n >= 28 ? plural(n / 7, "week") : plural(n, "day");
}

const PERIOD_WORDS: Record<string, string> = {
  weekly: "a week",
  fortnightly: "a fortnight",
  monthly: "a month",
};

/** The choices for a number, the current value among them even when it is not one of the usual. */
function numberChoices(usual: number[], current: number, words: (n: number) => string): Choice[] {
  const all = [...new Set([...usual, current])].sort((a, b) => a - b);
  return all.map((n) => ({ value: String(n), label: words(n) }));
}

/** The choices for a date, the current one among them; empty is "Not set". */
function dateChoices(dates: string[], current: string, locale: string, empty: string): Choice[] {
  const all = [...new Set([...dates, ...(current ? [current] : [])])].sort();
  return [
    { value: "", label: empty },
    ...all.map((d) => ({ value: d, label: dayLabel(d, locale) })),
  ];
}

/** A pick sentence's row: its words, its value's words and the choices it saves. */
function pick(
  id: string,
  name: string,
  choices: Choice[],
  current: string,
  words: { before: string; after?: string; says?: string },
  save: Save,
  asNumber: boolean,
) {
  const shown = choices.find((c) => c.value === current)?.label ?? current;
  return {
    id,
    value: shown,
    before: words.before,
    after: words.after ?? "",
    hasAfter: words.after !== undefined,
    hasSays: words.says !== undefined,
    says: words.says ?? "",
    settingSentencePress: {
      selectTriggerProps: {
        // The select's name for a screen reader is the sentence it sits in.
        "aria-label": words.after ? `${words.before} ${words.after}` : words.before,
        value: current,
        onValueChange: (v: string) => save(name, asNumber ? Number(v) : v === "" ? null : v),
      },
      selectTriggerChildren: choices.map((c) => (
        <SelectItem key={c.value || "none"} value={c.value}>
          {c.label}
        </SelectItem>
      )),
    },
  };
}

type Press = Partial<ComponentProps<typeof SettingSentence>>;

/** The view's sentence props: each pick's value and each sentence's press. */
type SettingsProps = Pick<
  TeamSettingsViewProps,
  | "value"
  | "value2"
  | "value3"
  | "value4"
  | "value5"
  | "value6"
  | "value7"
  | "value8"
  | "value9"
  | "settingSentencePress"
  | "settingSentencePress2"
  | "settingSentencePress3"
  | "settingSentencePress4"
  | "settingSentencePress5"
  | "settingSentencePress6"
  | "settingSentencePress7"
  | "settingSentencePress8"
  | "settingSentencePress9"
  | "settingSentencePress10"
  | "checked"
>;

/**
 * A sentence's row as the view takes it: the value it shows, whether its switch is on (the saved
 * setting, never the design's), and its words and change as its press.
 */
function sentence(row: {
  value?: string;
  before: string;
  after?: string;
  hasAfter: boolean;
  hasSays?: boolean;
  says?: string;
  control?: "pick" | "switch";
  checked?: boolean;
  settingSentencePress: Press;
}): { value: string; checked: boolean; press: Press } {
  return {
    value: row.value ?? "",
    checked: row.checked ?? false,
    press: {
      ...row.settingSentencePress,
      before: row.before,
      after: row.after ?? "",
      hasAfter: row.hasAfter,
      hasSays: row.hasSays ?? false,
      says: row.says ?? "",
    },
  };
}

/** The view's sentences from Rostering's settings: the roster's, the timesheets' and pay's. */
export function settingsProps(
  settings: ExtensionSettings,
  today: string,
  save: Save,
  locale = "en-AU",
): SettingsProps {
  const v = settings.values;
  const num = (name: string, fallback: number) =>
    typeof v[name] === "number" ? (v[name] as number) : fallback;
  const text = (name: string) => (typeof v[name] === "string" ? (v[name] as string) : "");
  const n = (name: string, fallback: number, usual: number[], words: (n: number) => string) => ({
    choices: numberChoices(usual, num(name, fallback), words),
    current: String(num(name, fallback)),
  });

  const cutoff = n("offerCutoffMinutes", 60, [30, 60, 120, 240, 720, 1440], minutesWords);
  const uncovered = n("uncoveredDays", 14, [7, 14, 21, 28], daysWords);
  const horizon = n("dutyHorizonDays", 56, [28, 42, 56, 84], daysWords);
  const roster = [
    pick(
      "offerCutoffMinutes",
      "offerCutoffMinutes",
      cutoff.choices,
      cutoff.current,
      {
        before: t("trade.teamSettings.setting.aShiftCanBeOffered.before"),
        after: t("trade.teamSettings.setting.aShiftCanBeOffered.after"),
      },
      save,
      true,
    ),
    pick(
      "uncoveredDays",
      "uncoveredDays",
      uncovered.choices,
      uncovered.current,
      {
        before: t("trade.teamSettings.setting.warnAboutShiftsWithNobody.before"),
        after: t("trade.teamSettings.setting.warnAboutShiftsWithNobody.after"),
      },
      save,
      true,
    ),
    pick(
      "dutyHorizonDays",
      "dutyHorizonDays",
      horizon.choices,
      horizon.current,
      {
        before: t("trade.teamSettings.setting.dutyShiftsAreMade.before"),
        after: t("trade.teamSettings.setting.dutyShiftsAreMade.after"),
      },
      save,
      true,
    ),
  ];

  const records = v.recordsTime === true;
  const match = n("matchMinutes", 5, [0, 5, 10, 15, 30], minutesWords);
  const enter = n("enterDays", 14, [7, 14, 28], daysWords);
  const missing = n("finishMissingHours", 4, [2, 4, 8, 12], (h) => plural(h, "hour"));
  const time = [
    {
      id: "recordsTime",
      control: "switch" as const,
      before: t("trade.teamSettings.setting.staffRecordTheTimeThey.before"),
      hasAfter: false,
      checked: records,
      settingSentencePress: {
        switchProps: {
          checked: records,
          onCheckedChange: (on: boolean) => save("recordsTime", on),
        },
      },
    },
    ...[
      pick(
        "matchMinutes",
        "matchMinutes",
        match.choices,
        match.current,
        {
          before: t("trade.teamSettings.setting.timeWithin.before"),
          after: t("trade.teamSettings.setting.timeWithin.after"),
        },
        save,
        true,
      ),
      pick(
        "enterDays",
        "enterDays",
        enter.choices,
        enter.current,
        {
          before: t("trade.teamSettings.setting.staffCanEnterTimeThey.before"),
          after: t("trade.teamSettings.setting.staffCanEnterTimeThey.after"),
        },
        save,
        true,
      ),
      pick(
        "finishMissingHours",
        "finishMissingHours",
        missing.choices,
        missing.current,
        {
          before: t("trade.teamSettings.setting.aFinishIsMarkedMissing.before"),
          after: t("trade.teamSettings.setting.aFinishIsMarkedMissing.after"),
        },
        save,
        true,
      ),
    ],
  ];

  const period = text("payPeriod") || "fortnightly";
  const periodChoices = (settings.settings.payPeriod?.options ?? []).map((o) => ({
    value: o.value,
    label: PERIOD_WORDS[o.value] ?? o.label,
  }));
  const monday = weekOf(today);
  const start = text("payPeriodStart");
  const span = period === "weekly" ? 7 : 14;
  const startRow =
    period === "monthly"
      ? pick(
          "payPeriodDay",
          "payPeriodDay",
          numberChoices(
            Array.from({ length: 28 }, (_, i) => i + 1),
            num("payPeriodDay", 1),
            String,
          ),
          String(num("payPeriodDay", 1)),
          { before: "Pay periods start on day", after: "of each month." },
          save,
          true,
        )
      : pick(
          "payPeriodStart",
          "payPeriodStart",
          dateChoices(
            Array.from({ length: span }, (_, i) => addDays(monday, i - (span - 7))),
            start,
            locale,
            "Not set",
          ),
          start,
          start
            ? {
                before: t("trade.teamSettings.setting.payPeriodsStartOn.before"),
                after: `and every ${period === "weekly" ? "week" : "fortnight"} after.`,
              }
            : {
                before: t("trade.teamSettings.setting.payPeriodsStartOn.before"),
                says: "Until it is set, no pay period is totalled.",
              },
          save,
          false,
        );
  // Pay can count recorded hours from the start of a coming pay period (the host refuses a date
  // in a locked one).
  const from = text("recordedFrom");
  const comings =
    period === "monthly" || !start
      ? Array.from({ length: 4 }, (_, i) => addDays(monday, 7 * (i + 1)))
      : (() => {
          const out: string[] = [];
          let d = start;
          for (let i = 0; i < 200 && out.length < 4; i++) {
            if (d > today) out.push(d);
            d = addDays(d, span);
          }
          return out;
        })();
  const pay = [
    pick(
      "payPeriod",
      "payPeriod",
      periodChoices,
      period,
      {
        before: t("trade.teamSettings.setting.aPayPeriodIs.before"),
        after: t("trade.teamSettings.setting.aPayPeriodIs.after"),
        says: t("trade.teamSettings.setting.aPayPeriodIs.says"),
      },
      save,
      false,
    ),
    startRow,
    pick(
      "recordedFrom",
      "recordedFrom",
      dateChoices(comings, from, locale, "Not yet"),
      from,
      from
        ? {
            before: t("trade.teamSettings.setting.payForHourlyStaffCounts.before"),
            says: t("trade.teamSettings.setting.payForHourlyStaffCounts.says"),
          }
        : {
            before: t("trade.teamSettings.setting.payForHourlyStaffCounts.before"),
            says: "Until then, pay counts the roster.",
          },
      save,
      false,
    ),
  ];

  // The view draws each sentence the design does; its words (a pay period's start says different
  // words when it is monthly or not set) and its choice come with its press.
  const all = [...roster, ...time, ...pay].map(sentence);
  const s = (i: number) => all[i] ?? { value: "", checked: false, press: {} };
  return {
    value: s(0).value,
    settingSentencePress: s(0).press,
    value2: s(1).value,
    settingSentencePress2: s(1).press,
    value3: s(2).value,
    settingSentencePress3: s(2).press,
    checked: s(3).checked,
    settingSentencePress4: s(3).press,
    value4: s(4).value,
    settingSentencePress5: s(4).press,
    value5: s(5).value,
    settingSentencePress6: s(5).press,
    value6: s(6).value,
    settingSentencePress7: s(6).press,
    value7: s(7).value,
    settingSentencePress8: s(7).press,
    value8: s(8).value,
    settingSentencePress9: s(8).press,
    value9: s(9).value,
    settingSentencePress10: s(9).press,
  };
}

export function TeamSettings({
  rostering,
  links,
  locale = "en-AU",
}: {
  rostering: Hooks;
  links?: ScreenLinks;
  locale?: string;
}) {
  const me = rostering.useMe();
  const settings = rostering.useSettings();
  const save = rostering.useSaveSettings();
  const duties = rostering.useDuties();
  const series = rostering.useDutySeries();
  const checklists = rostering.useChecklists();
  if (me.isPending || settings.isPending || duties.isPending) {
    return <PageSkeleton shape="form" label="the settings" />;
  }
  const error = me.error ?? settings.error ?? duties.error ?? series.error ?? checklists.error;
  if (error) return <FieldError>{rosterRefusal(error).message}</FieldError>;
  // The latest answer: what the last save returned, else what was read.
  const current = save.data ?? settings.data?.items.find((s) => s.extension === "rostering");
  if (!current || !me.data) return null;
  const rows = dutyRows(
    duties.data?.items ?? [],
    series.data?.items ?? [],
    checklists.data?.items ?? [],
  ).map((row, i) => ({ ...row, divider: i > 0 }));
  return (
    <>
      <TeamSettingsView
        {...settingsProps(
          current,
          me.data.today,
          (name, value) => save.mutate({ extension: "rostering", values: { [name]: value } }),
          locale,
        )}
        workRows={rows}
        count={rows.length}
        {...(links ? { addDutyPress: { onClick: () => links.go(links.list(DUTY_OBJECT)) } } : {})}
      />
      {save.error && <FieldError>{rosterRefusal(save.error).message}</FieldError>}
    </>
  );
}
