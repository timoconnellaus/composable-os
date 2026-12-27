// The rules of the day itself (stage 173; the mock-up .kim/mockups/gym/classes, `set-more` and
// `type-min`): when check-in opens and closes, the place of somebody who has not come, a class with
// too few people, places for each coach, and places kept for staff. Each is one sentence, on Class
// settings and on a class type's own rules alike.
import { choicesOf, minutesWords } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import type { ReactNode } from "react";
import { SettingLine } from "../ui-setting-sentence/setting-sentence.tsx";
import { type AtLocations, RulesAt } from "./at-locations.tsx";
import { RulePick, WordPick } from "./rule-choice.tsx";
import type { NumberRule } from "./rule-lines.tsx";

/** The rules a sentence holds, by the names of their settings. */
type Rules<Name extends string> = Record<Name, NumberRule>;

interface DayLine<Name extends string> {
  rules: Rules<Name>;
  at: AtLocations;
}

const WEEK = 10_080;
const OPENS = [15, 30, 60, 120] as const;
const CLOSES = [0, 5, 10, 15, 30] as const;
const GIVE_AWAY = [2, 5, 10, 15, 30] as const;
const LOOKED_AT = [60, 120, 180, 720, 1440] as const;

/** A sentence, and what differs at a location under it: the same choices, for each. */
function Line<Name extends string>({
  rules,
  at,
  label,
  says,
  draw,
}: DayLine<Name> & {
  label: string;
  says?: string;
  draw: (rules: Rules<Name>, label: string) => ReactNode;
}) {
  const usual = Object.fromEntries(
    (Object.keys(rules) as Name[]).map((name) => [name, rules[name].value]),
  ) as Record<Name, number | null>;
  return (
    <>
      <SettingLine says={says}>{draw(rules, label)}</SettingLine>
      <RulesAt at={at} label={label} usual={usual}>
        {draw}
      </RulesAt>
    </>
  );
}

const noneOf = (rule: NumberRule, never?: string) => {
  const none = rule.none ?? never;
  return none === undefined ? {} : { none };
};

/** A length of time in a sentence: "2 hours". 0 has its own words where a rule may be off. */
function Time({
  label,
  rule,
  usual,
  least = 1,
  most,
  zero,
}: {
  label: string;
  rule: NumberRule;
  usual: readonly number[];
  least?: number;
  most: number;
  zero?: string;
}) {
  return (
    <RulePick
      label={label}
      value={rule.value}
      choices={choicesOf(zero === undefined ? usual : [0, ...usual], rule.value, (n) =>
        n === 0 && zero !== undefined ? zero : minutesWords(n),
      )}
      other={{ title: label, unit: "minutes", min: least, max: most }}
      onPick={rule.onPick}
      {...noneOf(rule)}
    />
  );
}

/** "Check-in opens [1 hour] before and closes [15 minutes] after the start". */
export function CheckInLine(props: DayLine<"checkInOpensMinutes" | "checkInClosesMinutes">) {
  return (
    <Line
      {...props}
      label={t("gym.classSettings.day.checkIn")}
      draw={({ checkInOpensMinutes: opens, checkInClosesMinutes: closes }, label) => (
        <>
          <span>{t("gym.classSettings.day.opens")}</span>
          <Time label={label} rule={opens} usual={OPENS} least={0} most={1440} />
          <span>{t("gym.classSettings.day.andCloses")}</span>
          <RulePick
            label={t("gym.classSettings.day.closesLabel", { label })}
            value={closes.value}
            choices={choicesOf(CLOSES, closes.value, (n) =>
              n === 0
                ? t("gym.classSettings.day.atStart")
                : t("gym.classSettings.day.afterStart", { time: minutesWords(n) }),
            )}
            noneLast={closes.none === undefined}
            other={{
              title: t("gym.classSettings.day.closes"),
              unit: "minutes",
              min: 0,
              max: 1440,
            }}
            onPick={closes.onPick}
            {...noneOf(closes, t("gym.classSettings.day.atEnd"))}
          />
        </>
      )}
    />
  );
}

/** "Not checked in [5 minutes] before: the place goes to the waitlist". */
export function GiveAwayLine({ own, ...props }: DayLine<"giveAwayMinutes"> & { own?: boolean }) {
  return (
    <Line
      {...props}
      label={t("gym.classSettings.day.giveAway")}
      says={t("gym.classSettings.day.giveAwaySays")}
      draw={({ giveAwayMinutes: rule }, label) => (
        <>
          <span>{t("gym.classSettings.day.notIn")}</span>
          <RulePick
            label={label}
            value={rule.value}
            choices={choicesOf(own ? [0, ...GIVE_AWAY] : GIVE_AWAY, rule.value, (n) =>
              n === 0
                ? t("gym.classSettings.day.keepsIt")
                : t("gym.classSettings.day.goesOn", { time: minutesWords(n) }),
            )}
            noneLast
            other={{ title: label, unit: "minutes", min: 1, max: 120 }}
            onPick={rule.onPick}
            {...noneOf(rule, t("gym.classSettings.day.keepsIt"))}
          />
        </>
      )}
    />
  );
}

export interface WordRule {
  value: string | null;
  none?: string;
  onPick: (value: string | null) => void;
}

const fewer = (n: number) => t("gym.classSettings.day.fewerThan", { count: String(n) });

/** "With fewer than [3] booked [2 hours] before, [ask staff]". */
export function SmallClassLine({
  then,
  own,
  ...props
}: DayLine<"smallClassFewer" | "smallClassMinutes"> & { then: WordRule; own?: boolean }) {
  return (
    <>
      <Line
        {...props}
        label={t("gym.classSettings.day.small")}
        says={t("gym.classSettings.day.smallSays")}
        draw={({ smallClassFewer: least, smallClassMinutes: before }, label) => (
          <>
            <span>{t("gym.classSettings.day.with")}</span>
            <RulePick
              label={label}
              value={least.value}
              choices={choicesOf(own ? [0, 2, 3, 4, 5] : [2, 3, 4, 5], least.value, (n) =>
                n === 0 ? t("gym.classSettings.day.anyNumber") : fewer(n),
              )}
              noneLast
              other={{ title: label, unit: "people", min: 1, max: 100 }}
              onPick={least.onPick}
              {...noneOf(least, t("gym.classSettings.day.anyNumber"))}
            />
            <span>{t("gym.classSettings.day.booked")}</span>
            <Time
              label={t("gym.classSettings.day.whenLabel", { label })}
              rule={before}
              usual={LOOKED_AT}
              most={WEEK}
            />
            {before.value === null ? null : <span>{t("gym.classSettings.before")}</span>}
          </>
        )}
      />
      <SettingLine>
        <span>{t("gym.classSettings.day.then")}</span>
        <WordPick
          label={t("gym.classSettings.day.thenLabel")}
          value={then.value}
          choices={[
            { value: "ask", label: t("gym.classSettings.day.ask") },
            { value: "cancel", label: t("gym.classSettings.day.cancelIt") },
          ]}
          onPick={(value) => then.onPick(value || null)}
          {...(then.none ? { none: then.none } : {})}
        />
      </SettingLine>
    </>
  );
}

const people = (n: number) =>
  n === 1
    ? t("gym.classSettings.waitlist.person")
    : t("gym.classSettings.waitlist.people", { count: String(n) });

/** "At most [10 people] for each coach". */
export function CoachPlacesLine({ own, ...props }: DayLine<"coachPlaces"> & { own?: boolean }) {
  return (
    <Line
      {...props}
      label={t("gym.classSettings.day.coach")}
      says={t("gym.classSettings.day.coachSays")}
      draw={({ coachPlaces: rule }, label) => (
        <>
          <span>{t("gym.classSettings.day.eachHas")}</span>
          <RulePick
            label={label}
            value={rule.value}
            choices={choicesOf([...(own ? [0] : []), 4, 6, 8, 10, 12, 15], rule.value, (n) =>
              n === 0 ? t("gym.classSettings.day.anyNumber") : people(n),
            )}
            noneLast
            other={{ title: label, unit: "people", min: 1, max: 500 }}
            onPick={rule.onPick}
            {...noneOf(rule, t("gym.classSettings.day.anyNumber"))}
          />
        </>
      )}
    />
  );
}

/** "Under [3 years] old, at most [4 children] for each coach": a class type's only. */
export function YoungLine({ rules, at }: DayLine<"youngUnder" | "youngCoachPlaces">) {
  const { youngUnder: under, youngCoachPlaces: each } = rules;
  const years = (n: number) =>
    n === 1 ? t("gym.classType.day.year") : t("gym.classType.day.years", { count: String(n) });
  return (
    <Line
      rules={{ youngUnder: under, youngCoachPlaces: each }}
      at={at}
      label={t("gym.classType.day.young")}
      says={t("gym.classType.day.youngSays")}
      draw={(now, label) => (
        <>
          <span>{t("gym.classType.day.under")}</span>
          <RulePick
            label={label}
            value={now.youngUnder.value}
            choices={choicesOf([1, 2, 3, 5, 8], now.youngUnder.value, years)}
            none={t("gym.classType.day.noAge")}
            noneLast
            other={{ title: label, unit: "count", min: 1, max: 17 }}
            onPick={now.youngUnder.onPick}
          />
          <span>{t("gym.classType.day.each")}</span>
          <RulePick
            label={t("gym.classType.day.eachLabel")}
            value={now.youngCoachPlaces.value}
            choices={choicesOf([2, 3, 4, 5, 6, 8], now.youngCoachPlaces.value, String)}
            none={t("gym.classType.day.asOthers")}
            noneLast
            other={{
              title: t("gym.classType.day.eachLabel"),
              unit: "count",
              min: 1,
              max: 100,
            }}
            onPick={now.youngCoachPlaces.onPick}
          />
        </>
      )}
    />
  );
}

/** "[2 places] are kept for staff until [2 hours] before". */
export function StaffPlacesLine({
  own,
  ...props
}: DayLine<"staffPlaces" | "staffPlacesMinutes"> & { own?: boolean }) {
  const places = (n: number) =>
    n === 0
      ? t("gym.classSettings.day.noPlaces")
      : n === 1
        ? t("gym.classSettings.day.place")
        : t("gym.classSettings.day.places", { count: String(n) });
  return (
    <Line
      {...props}
      label={t("gym.classSettings.day.staff")}
      draw={({ staffPlaces: kept, staffPlacesMinutes: before }, label) => (
        <>
          <span>{t("gym.classSettings.day.keep")}</span>
          <RulePick
            label={label}
            value={kept.value}
            choices={choicesOf(own ? [0, 1, 2, 3, 4] : [1, 2, 3, 4], kept.value, places)}
            noneLast
            other={{ title: label, unit: "places", min: 1, max: 500 }}
            onPick={kept.onPick}
            {...noneOf(kept, t("gym.classSettings.day.noPlaces"))}
          />
          <span>{t("gym.classSettings.day.forStaff")}</span>
          <Time
            label={t("gym.classSettings.day.whenLabel", { label })}
            rule={before}
            usual={LOOKED_AT}
            least={0}
            most={WEEK}
            zero={t("gym.classSettings.theClassStarts")}
          />
          {before.value ? <span>{t("gym.classSettings.before")}</span> : null}
        </>
      )}
    />
  );
}
