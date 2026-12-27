// The rules' sentences, each once: Class settings writes them about every class, and a class
// type's own rules about its classes. A sentence is given what it holds and what to save.

import { formatMajor } from "@composable-os/client";
import {
  BEFORE_MINUTES,
  choicesOf,
  daysWords,
  LATE_MINUTES,
  minutesWords,
  minuteWords,
  OPENS_AT,
  OPENS_DAYS,
  REMINDER_MINUTES,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import type { ReactNode } from "react";
import { SettingLine } from "../ui-setting-sentence/setting-sentence.tsx";
import { type AtLocations, RulesAt } from "./at-locations.tsx";
import { RulePick } from "./rule-choice.tsx";

/** A week in minutes: the most any "minutes before" rule takes. */
const WEEK = 10_080;

export interface NumberRule {
  value: number | null;
  onPick: (value: number | null) => void;
  /** The words for no value of its own, where there may be none ("the usual 7 days"). */
  none?: string;
}

/** The choice of how many days ahead: "7 days". */
export function OpensPick({
  label,
  rule,
  most,
}: {
  label: string;
  rule: NumberRule;
  most: number;
}) {
  return (
    <RulePick
      label={label}
      value={rule.value}
      choices={choicesOf(OPENS_DAYS, rule.value, daysWords)}
      other={{
        title: t("gym.classSettings.opens.title"),
        unit: "days",
        min: 0,
        max: most,
        step: 0.5,
      }}
      onPick={rule.onPick}
      {...(rule.none ? { none: rule.none } : {})}
    />
  );
}

/** The choice of the time of day: "the same time of day", or a clock time. */
export function OpensAtPick({
  rule,
  same,
  label = t("gym.classSettings.opens.atLabel"),
}: {
  rule: NumberRule;
  same: string;
  label?: string;
}) {
  return (
    <RulePick
      label={label}
      value={rule.value}
      choices={choicesOf(OPENS_AT, rule.value, minuteWords)}
      none={same}
      other={{ title: t("gym.classSettings.opens.atTitle"), unit: "clock", min: 0, max: 1439 }}
      onPick={rule.onPick}
    />
  );
}

/** How long before a class something is, where 0 is the start itself. */
export function BeforePick({
  label,
  title,
  start,
  usual = BEFORE_MINUTES,
  most = WEEK,
  rule,
}: {
  label: string;
  title: string;
  /** The words for 0: "when the class starts". */
  start: string;
  usual?: readonly number[];
  most?: number;
  rule: NumberRule;
}) {
  return (
    <RulePick
      label={label}
      value={rule.value}
      choices={choicesOf([0, ...usual], rule.value, (n) => (n === 0 ? start : minutesWords(n)))}
      other={{ title, unit: "minutes", min: 0, max: most }}
      onPick={rule.onPick}
      {...(rule.none ? { none: rule.none } : {})}
    />
  );
}

/** "before" after a length of time; nothing after "when the class starts" or the usual. */
export const beforeWord = (value: number | null) =>
  value ? <span>{t("gym.classSettings.before")}</span> : null;

/** What one of the lines below is given: its rule, and what differs at a location. */
export interface LineProps {
  rule: NumberRule;
  at: AtLocations;
  says?: ReactNode;
}

const cancelPick = (rule: NumberRule, label: string) => (
  <>
    <BeforePick
      label={label}
      title={t("gym.classSettings.cancel.title")}
      start={t("gym.classSettings.theClassStarts")}
      usual={LATE_MINUTES}
      rule={rule}
    />
    {beforeWord(rule.value)}
  </>
);

export function CancelLine({ rule, at, says }: LineProps) {
  const label = t("gym.classSettings.cancel.label");
  return (
    <>
      <SettingLine says={says}>
        <span>{t("gym.classSettings.cancel.free")}</span>
        {cancelPick(rule, label)}
      </SettingLine>
      <RulesAt at={at} label={label} usual={{ lateMinutes: rule.value }}>
        {({ lateMinutes }, named) => cancelPick(lateMinutes, named)}
      </RulesAt>
    </>
  );
}

const waitlistPick = (rule: NumberRule, label: string) => (
  <>
    <BeforePick
      label={label}
      title={t("gym.classSettings.waitlist.title")}
      start={t("gym.classSettings.theClassStarts")}
      rule={rule}
    />
    {beforeWord(rule.value)}
  </>
);

export function WaitlistLine({ rule, at, says }: LineProps) {
  const label = t("gym.classSettings.waitlist.label");
  return (
    <>
      <SettingLine says={says}>
        <span>{t("gym.classSettings.waitlist.next")}</span>
        {waitlistPick(rule, label)}
      </SettingLine>
      <RulesAt at={at} label={label} usual={{ promotionMinutes: rule.value }}>
        {({ promotionMinutes }, named) => waitlistPick(promotionMinutes, named)}
      </RulesAt>
    </>
  );
}

const reminderPick = (rule: NumberRule, label: string, title: string) => (
  <>
    <BeforePick
      label={label}
      title={title}
      start={t("gym.classSettings.asItStarts")}
      usual={REMINDER_MINUTES}
      most={2880}
      rule={rule}
    />
    {beforeWord(rule.value)}
  </>
);

export function ReminderLine({
  rule,
  at,
  setting = "reminderMinutes",
  label = t("gym.classSettings.reminder.label"),
  title = t("gym.classSettings.reminder.title"),
}: LineProps & {
  /** The setting it is, and what the choice is called, where it is not about a class. */
  setting?: "reminderMinutes" | "appointmentReminderMinutes";
  label?: string;
  title?: string;
}) {
  return (
    <>
      <SettingLine>
        <span>{t("gym.classSettings.reminder.remind")}</span>
        {reminderPick(rule, label, title)}
      </SettingLine>
      <RulesAt at={at} label={label} usual={{ [setting]: rule.value }}>
        {(values, named) => reminderPick(values[setting] as NumberRule, named, title)}
      </RulesAt>
    </>
  );
}

const pricePick = (rule: NumberRule, label: string, currency: string | null) => (
  <RulePick
    label={label}
    value={rule.value}
    choices={choicesOf([], rule.value, (n) => formatMajor(n, currency))}
    none={rule.none ?? t("gym.classSettings.price.none")}
    other={{ title: t("gym.classSettings.price.label"), unit: "money", min: 0, max: 100_000 }}
    onPick={rule.onPick}
  />
);

export function PriceLine({ rule, at, currency }: LineProps & { currency: string | null }) {
  const label = t("gym.classSettings.price.label");
  return (
    <>
      <SettingLine>
        <span>{t("gym.classSettings.price.costs")}</span>
        {pricePick(rule, label, currency)}
      </SettingLine>
      <RulesAt at={at} label={label} usual={{ dropInPrice: rule.value }}>
        {({ dropInPrice }, named) =>
          pricePick(
            // Nothing of its own there is the usual price, never "not sold".
            { ...dropInPrice, none: t("gym.classSettings.asUsual") },
            named,
            currency,
          )
        }
      </RulesAt>
    </>
  );
}
