// What cancelling late and not turning up cost, as sentences (stage 164, ADRs 2240 to 2242; the
// mock-up .kim/mockups/gym/classes, `set`, `set-fee` and `set-stop`). Fees and stops start off and
// are behind a "+". The host works out every cost, count and stop; nothing here decides one.
import { formatMajor } from "@composable-os/client";
import {
  type BookingSettings,
  choicesOf,
  daysWords,
  freeOnesOf,
  minuteWords,
  NIGHT_AT,
  NIGHT_BEFORE,
  numberOf,
  type SettingChanges,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { SelectItem } from "../ui-select/select.tsx";
import { SettingChoice, SettingLine } from "../ui-setting-sentence/setting-sentence.tsx";
import { RulePick } from "./rule-choice.tsx";
import type { NumberRule } from "./rule-lines.tsx";

/** The most a fee may be: the pack's own (cancelling.ts), which the host holds every value to. */
const FEE_MOST = 1000;

/** A choice of words inside a sentence, for a setting that holds one of a few. */
export function WordPick({
  label,
  value,
  choices,
  onPick,
}: {
  label: string;
  value: string;
  choices: readonly { value: string; label: string }[];
  onPick: (value: string) => void;
}) {
  return (
    <SettingChoice aria-label={label} value={value} onValueChange={onPick}>
      {choices.map((choice) => (
        <SelectItem key={choice.value} value={choice.value}>
          {choice.label}
        </SelectItem>
      ))}
    </SettingChoice>
  );
}

/** "Before 10:00 am, until 9:00 pm the night before": the early classes' own time. */
export function NightLine({ before, at }: { before: NumberRule; at: NumberRule }) {
  const clock = (title: string) => ({ title, unit: "clock", min: 0, max: 1439 }) as const;
  return (
    <SettingLine>
      <span>{t("gym.classSettings.night.before")}</span>
      <RulePick
        label={t("gym.classSettings.night.beforeLabel")}
        value={before.value}
        choices={choicesOf(NIGHT_BEFORE, before.value, minuteWords)}
        none={before.none ?? t("gym.classSettings.night.none")}
        noneLast
        other={clock(t("gym.classSettings.night.beforeLabel"))}
        onPick={before.onPick}
      />
      <span>{t("gym.classSettings.night.until")}</span>
      <RulePick
        label={t("gym.classSettings.night.atLabel")}
        value={at.value}
        choices={choicesOf(NIGHT_AT, at.value, minuteWords)}
        other={clock(t("gym.classSettings.night.atLabel"))}
        onPick={at.onPick}
        {...(at.none ? { none: at.none } : {})}
      />
      <span>{t("gym.classSettings.night.theNight")}</span>
    </SettingLine>
  );
}

/** Whether a class can still be cancelled late: "After that, a cancel uses the class". */
export function AfterLine({
  value,
  none,
  onPick,
}: {
  value: string | null;
  /** The words for no value of its own ("as usual"). */
  none?: string;
  onPick: (value: string | null) => void;
}) {
  return (
    <SettingLine says={t("gym.classSettings.after.noShow")}>
      <span>{t("gym.classSettings.after")}</span>
      <WordPick
        label={t("gym.classSettings.after.label")}
        value={value ?? "usual"}
        choices={[
          ...(none ? [{ value: "usual", label: none }] : []),
          { value: "uses", label: t("gym.classSettings.after.uses") },
          { value: "no", label: t("gym.classSettings.after.no") },
        ]}
        onPick={(next) => onPick(next === "usual" ? null : next)}
      />
    </SettingLine>
  );
}

export function FeePick({
  label,
  rule,
  currency,
}: {
  label: string;
  rule: NumberRule;
  currency: string | null;
}) {
  return (
    <RulePick
      label={label}
      value={rule.value}
      choices={choicesOf([5, 10, 15, 20], rule.value, (n) => formatMajor(n, currency))}
      none={rule.none ?? t("gym.classSettings.fee.none")}
      noneLast
      other={{ title: label, unit: "money", min: 0, max: FEE_MOST }}
      onPick={rule.onPick}
    />
  );
}

/** Beside every fee, wherever one is set: the law limits it (order.md, "until a lawyer"). */
export const FeeWarning = () => (
  <p className="text-[13px] leading-4.5 text-muted-foreground">{t("gym.classSettings.fee.law")}</p>
);

const yesNo = (yes: string, no: string) => [
  { value: "yes", label: yes },
  { value: "no", label: no },
];

export interface CancelRulesProps {
  values: BookingSettings;
  save: (values: SettingChanges) => void;
  currency: string | null;
}

/** Someone who paid for one class: whether they may cancel late, and what comes back. */
export function PerClassLine({ values, save }: Pick<CancelRulesProps, "values" | "save">) {
  const credit = numberOf(values.payPerClassCredit) ?? 0;
  const after = values.payPerClassAfterFree;
  return (
    <SettingLine>
      <span>{t("gym.classSettings.perClass")}</span>
      <WordPick
        label={t("gym.classSettings.perClass.label")}
        value={after === "no" || after === "uses" ? after : "usual"}
        choices={[
          { value: "usual", label: t("gym.classSettings.asUsual") },
          { value: "uses", label: t("gym.classSettings.perClass.uses") },
          { value: "no", label: t("gym.classSettings.after.no") },
        ]}
        onPick={(next) => save({ payPerClassAfterFree: next === "usual" ? null : next })}
      />
      <span>{t("gym.classSettings.perClass.and")}</span>
      <RulePick
        label={t("gym.classSettings.perClass.credit")}
        value={credit}
        choices={choicesOf([0, 25, 50, 75, 100], credit, (n) =>
          n === 0 ? t("gym.classSettings.perClass.nothing") : `${n}%`,
        )}
        other={{
          title: t("gym.classSettings.perClass.credit"),
          unit: "percent",
          min: 0,
          max: 100,
        }}
        onPick={(value) => save({ payPerClassCredit: value })}
      />
      <span>{t("gym.classSettings.perClass.after")}</span>
    </SettingLine>
  );
}

export function FeeLines({ values, save, currency }: CancelRulesProps) {
  return (
    <>
      <SettingLine>
        <span>{t("gym.classSettings.fee.late")}</span>
        <FeePick
          label={t("gym.classSettings.fee.lateLabel")}
          currency={currency}
          rule={{
            value: numberOf(values.lateFee),
            onPick: (value) => save({ lateFee: value }),
          }}
        />
        <span>{t("gym.classSettings.fee.noShow")}</span>
        <FeePick
          label={t("gym.classSettings.fee.noShowLabel")}
          currency={currency}
          rule={{
            value: numberOf(values.noShowFee),
            onPick: (value) => save({ noShowFee: value }),
          }}
        />
        <span>{t("gym.classSettings.fee.for")}</span>
        <WordPick
          label={t("gym.classSettings.fee.forLabel")}
          value={values.feesFor === "memberships" ? "memberships" : "everyone"}
          choices={[
            { value: "everyone", label: t("gym.classSettings.fee.everyone") },
            { value: "memberships", label: t("gym.classSettings.fee.memberships") },
          ]}
          onPick={(value) => save({ feesFor: value })}
        />
      </SettingLine>
      <FeeWarning />
    </>
  );
}

export function FreeOnesLine({ values, save }: Pick<CancelRulesProps, "values" | "save">) {
  const free = freeOnesOf(values);
  const starts = typeof values.freeYearStarts === "string" ? values.freeYearStarts : "jan";
  return (
    <>
      <SettingLine>
        <span>{t("gym.classSettings.free.first")}</span>
        <RulePick
          label={t("gym.classSettings.free.label")}
          value={free}
          choices={choicesOf([0, 1, 2, 3], free, String)}
          other={{ title: t("gym.classSettings.free.label"), unit: "count", min: 0, max: 50 }}
          onPick={(value) => save({ freeMisses: value })}
        />
        <span>{t("gym.classSettings.free.each")}</span>
        {free > 0 && (
          <WordPick
            label={t("gym.classSettings.free.yearLabel")}
            value={starts}
            choices={[
              { value: "jan", label: t("gym.classSettings.free.jan") },
              { value: "jul", label: t("gym.classSettings.free.jul") },
              { value: "joined", label: t("gym.classSettings.free.joined") },
            ]}
            onPick={(value) => save({ freeYearStarts: value })}
          />
        )}
      </SettingLine>
      {free > 0 && (
        <SettingLine>
          <span>{t("gym.classSettings.free.share")}</span>
          <WordPick
            label={t("gym.classSettings.free.share")}
            value={values.freeMissesEach === true ? "yes" : "no"}
            choices={yesNo(t("gym.classSettings.free.apart"), t("gym.classSettings.free.together"))}
            onPick={(value) => save({ freeMissesEach: value === "yes" })}
          />
        </SettingLine>
      )}
    </>
  );
}

/** A late cancel that isn't their doing: never charged or counted, and the class back or not. */
export function NotTheirsLine({ values, save }: Pick<CancelRulesProps, "values" | "save">) {
  return (
    <SettingLine says={t("gym.classSettings.notTheirs.says")}>
      <span>{t("gym.classSettings.notTheirs")}</span>
      <WordPick
        label={t("gym.classSettings.notTheirs.label")}
        value={values.exemptGivesBack === false ? "no" : "yes"}
        choices={yesNo(
          t("gym.classSettings.notTheirs.back"),
          t("gym.classSettings.notTheirs.used"),
        )}
        onPick={(value) => save({ exemptGivesBack: value === "yes" })}
      />
    </SettingLine>
  );
}

export function TooManyLines({ values, save }: Pick<CancelRulesProps, "values" | "save">) {
  const most = numberOf(values.missedMost);
  const days = numberOf(values.missedDays) ?? 30;
  const stop = numberOf(values.missedHoldDays) ?? 7;
  return (
    <>
      <SettingLine>
        <RulePick
          label={t("gym.classSettings.tooMany.most")}
          value={most}
          choices={choicesOf([2, 3, 4, 5], most, String)}
          none={t("gym.classSettings.tooMany.never")}
          noneLast
          other={{ title: t("gym.classSettings.tooMany.most"), unit: "count", min: 1, max: 50 }}
          onPick={(value) => save({ missedMost: value })}
        />
        <span>{t("gym.classSettings.tooMany.in")}</span>
        <RulePick
          label={t("gym.classSettings.tooMany.daysLabel")}
          value={days}
          choices={choicesOf([7, 14, 30, 60, 90], days, daysWords)}
          other={{
            title: t("gym.classSettings.tooMany.daysLabel"),
            unit: "days",
            min: 1,
            max: 365,
          }}
          onPick={(value) => save({ missedDays: value })}
        />
        <span>{t("gym.classSettings.tooMany.stops")}</span>
        <RulePick
          label={t("gym.classSettings.tooMany.stopLabel")}
          value={stop}
          choices={choicesOf([3, 7, 14, 30], stop, daysWords)}
          other={{
            title: t("gym.classSettings.tooMany.stopLabel"),
            unit: "days",
            min: 1,
            max: 365,
          }}
          onPick={(value) => save({ missedHoldDays: value })}
        />
      </SettingLine>
      <SettingLine>
        <span>{t("gym.classSettings.tooMany.booked")}</span>
        <WordPick
          label={t("gym.classSettings.tooMany.booked")}
          value={values.missedCancels === true ? "yes" : "no"}
          choices={yesNo(
            t("gym.classSettings.tooMany.cancelled"),
            t("gym.classSettings.tooMany.kept"),
          )}
          onPick={(value) => save({ missedCancels: value === "yes" })}
        />
      </SettingLine>
      <SettingLine>
        <span>{t("gym.classSettings.tooMany.sameDay")}</span>
        <WordPick
          label={t("gym.classSettings.tooMany.sameDay")}
          value={values.missedSameDay === false ? "no" : "yes"}
          choices={yesNo(t("gym.classSettings.tooMany.may"), t("gym.classSettings.tooMany.mayNot"))}
          onPick={(value) => save({ missedSameDay: value === "yes" })}
        />
      </SettingLine>
    </>
  );
}
