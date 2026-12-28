// What pausing takes, in the plan editor (stage 162, ADR 2220): who starts a pause, how long it can
// be, how many weeks a year, and what it costs. What a gym rarely sets sits behind "+ More pausing
// rules" until it is opened or holds something. It counts for people who join from now on, and the
// host holds the rules.
//
// Drawn from the mock-up .kim/mockups/gym/plan-prices/gym.html, "New plan", "Pausing". The rules
// behind the second "+" link are not in the mock-up.
import { priceWords } from "@composable-os/client";
import {
  everyOf,
  hasContract,
  hasMorePausing,
  PAUSE_CHOICES,
  PAUSE_FIRSTS,
  PAUSE_NOTICE,
  PAUSE_STEPS,
  PAUSE_TIMES,
  type PausingForm,
  type PlanForm,
  type PlanProblems,
  type PriceForm,
  type PricePausingForm,
  pauseLength,
  priceOf,
  startPausing,
  withHeld,
  withLengths,
  withUnit,
} from "@composable-os/pack-memberships/client";
import { t } from "@composable-os/pack-memberships/messages";
import { useState } from "react";
import { FieldError } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { SelectItem } from "../ui-select/select.tsx";
import {
  SettingChoice,
  SettingLine,
  SettingSentence,
} from "../ui-setting-sentence/setting-sentence.tsx";
import { AmountInput } from "./amount-input.tsx";
import { AddLink, type Choice, Sentence } from "./sentence.tsx";

const NOBODY = "nobody";
const NONE = "none";
const AS_PLAN = "plan";

const lengths = (usual: readonly number[], held: number | null, unit: PausingForm["unit"]) =>
  (held === null ? [...usual] : withHeld(usual, held, String))
    .sort((a, b) => a - b)
    .map((n) => ({ value: String(n), label: pauseLength(n, unit) }));
const countOf = (value: string) => (value === NONE || value === AS_PLAN ? null : Number(value));
const firstValue = ({ firstUnit, first }: Pick<PausingForm, "firstUnit" | "first">) =>
  firstUnit === null ? NONE : `${firstUnit}:${first ?? ""}`;
const firstLabel = ({ firstUnit, first }: Pick<PausingForm, "firstUnit" | "first">) =>
  firstUnit === null
    ? t("gym.memberships.plans.pauseFirstNone")
    : firstUnit === "contract"
      ? t("gym.memberships.plans.pauseFirstContract")
      : t("gym.memberships.plans.pauseFirstAfter", { length: pauseLength(first ?? 1, firstUnit) });

/** A choice inside a sentence that has others. */
function Choose({
  label,
  value,
  choices,
  onPick,
}: {
  label: string;
  value: string;
  choices: readonly Choice[];
  onPick: (value: string) => void;
}) {
  return (
    <SettingChoice
      aria-label={label}
      value={value}
      shown={choices.find((c) => c.value === value)?.label}
      onValueChange={onPick}
    >
      {choices.map((c) => (
        <SelectItem key={c.value} value={c.value}>
          {c.label}
        </SelectItem>
      ))}
    </SettingChoice>
  );
}

/** One price's own pausing: as the plan says, not at all, or its own longest, most and fee. */
function PricePausing({
  price,
  plan,
  currency,
  problem,
  onChange,
}: {
  price: PriceForm;
  plan: PausingForm;
  currency: string | null;
  problem: string | undefined;
  onChange: (change: Partial<PricePausingForm>) => void;
}) {
  const typed = priceOf(price);
  const words = typed ? priceWords(typed.amount, currency, everyOf(typed)) : "";
  const { rule, max, most, feeAmount } = price.pausing;
  const usual = PAUSE_CHOICES[plan.unit];
  const errorId = `plan-pause-${price.key}-error`;
  const asPlan = { value: AS_PLAN, label: t("gym.memberships.plans.pauseAsPlan") };
  if (!words) return null;
  return (
    <div className="flex w-full flex-col gap-1">
      <Sentence
        before={t("gym.memberships.plans.pauseWith", { price: words })}
        choices={[
          { value: "same", label: t("gym.memberships.plans.pauseSame") },
          { value: "own", label: t("gym.memberships.plans.pauseOwn") },
          { value: "none", label: t("gym.memberships.plans.pauseNotIncluded") },
        ]}
        value={rule}
        onPick={(value) => onChange({ rule: value as PricePausingForm["rule"] })}
      />
      {rule === "own" ? (
        <div className="flex flex-col gap-1 border-l border-border pl-3">
          <SettingLine>
            {t("gym.memberships.plans.pauseLongest")}
            <Choose
              label={t("gym.memberships.plans.pauseLongestWith", { price: words })}
              value={max === null ? AS_PLAN : String(max)}
              choices={[asPlan, ...lengths(usual.max, max, plan.unit)]}
              onPick={(value) => onChange({ max: countOf(value) })}
            />
          </SettingLine>
          <SettingLine>
            {t("gym.memberships.plans.pauseMostBefore")}
            <Choose
              label={t("gym.memberships.plans.pauseMostWith", { price: words })}
              value={most === null ? AS_PLAN : String(most)}
              choices={[asPlan, ...lengths(usual.most, most, plan.unit)]}
              onPick={(value) => onChange({ most: countOf(value) })}
            />
            {t("gym.memberships.plans.pauseMostAfter")}
          </SettingLine>
          <SettingLine says={t("gym.memberships.plans.pauseFeeOwnSays")}>
            {t("gym.memberships.plans.pauseFeeOwn")}
            <AmountInput
              label={t("gym.memberships.plans.pauseFeeWith", { price: words })}
              currency={currency}
              value={feeAmount}
              errorId={problem ? errorId : undefined}
              onChange={(next) => onChange({ feeAmount: next })}
            />
          </SettingLine>
          {problem ? <FieldError id={errorId}>{problem}</FieldError> : null}
        </div>
      ) : null}
    </div>
  );
}

export function Pausing({
  form,
  currency,
  reasons,
  problems,
  onChange,
}: {
  form: PlanForm;
  currency: string | null;
  /** The special reasons kept in Settings, which any plan's members can be paused for. */
  reasons: readonly string[];
  problems: PlanProblems | null;
  onChange: (change: Partial<PlanForm>) => void;
}) {
  const [opened, setOpened] = useState(false);
  const p = form.pausing;
  const set = (change: Partial<PausingForm>) => p && onChange({ pausing: { ...p, ...change } });
  const errorId = "plan-pause-error";
  const ownPrices = form.prices.some((price) => price.pausing.rule !== "same");
  const more = p !== null && (opened || hasMorePausing(p) || ownPrices);
  const rules = p !== null && p.who !== "special";
  const usual = PAUSE_CHOICES[p?.unit ?? "weeks"];
  const contracts = form.prices.some(hasContract);
  return (
    <>
      <Sentence
        before={t("gym.memberships.plans.pauseWho")}
        choices={[
          { value: "members", label: t("gym.memberships.plans.pauseMembers") },
          { value: "ask", label: t("gym.memberships.plans.pauseAsk") },
          { value: "special", label: t("gym.memberships.plans.pauseSpecial") },
          { value: NOBODY, label: t("gym.memberships.plans.pauseStaff") },
        ]}
        value={p?.who ?? NOBODY}
        onPick={(value) => {
          if (value === NOBODY) return onChange({ pausing: null });
          const who = value as PausingForm["who"];
          onChange({
            pausing: {
              ...(p ?? startPausing()),
              who,
              // Nothing is asked for a special reason but what its own line in Settings says.
              ...(who === "special" ? { fee: "free" as const } : {}),
            },
          });
        }}
      />
      {rules ? (
        <>
          <SettingLine>
            <Choose
              label={t("gym.memberships.plans.pauseShortest")}
              value={String(p.min)}
              choices={lengths(usual.min, p.min, p.unit)}
              onPick={(value) => onChange({ pausing: withLengths(p, { min: Number(value) }) })}
            />
            {t("gym.memberships.plans.pauseTo")}
            <Choose
              label={t("gym.memberships.plans.pauseLongest")}
              value={String(p.max)}
              choices={lengths(usual.max, p.max, p.unit)}
              onPick={(value) => onChange({ pausing: withLengths(p, { max: Number(value) }) })}
            />
            {t("gym.memberships.plans.pauseAtATime")}
          </SettingLine>
          <Sentence
            before={t("gym.memberships.plans.pauseMostBefore")}
            after={t("gym.memberships.plans.pauseMostAfter")}
            choices={[
              ...lengths(usual.most, p.most, p.unit),
              { value: NONE, label: t("gym.memberships.plans.pauseMostAny") },
            ]}
            value={p.most === null ? NONE : String(p.most)}
            onPick={(value) => onChange({ pausing: withLengths(p, { most: countOf(value) }) })}
          />
          <SettingLine>
            {t("gym.memberships.plans.pauseCosts")}
            <Choose
              label={t("gym.memberships.plans.pauseCosts")}
              value={p.fee}
              choices={[
                { value: "free", label: t("gym.memberships.plans.pauseFree") },
                { value: "week", label: t("gym.memberships.plans.pauseWeekly") },
                { value: "month", label: t("gym.memberships.plans.pauseMonthly") },
                { value: "once", label: t("gym.memberships.plans.pauseOnce") },
                { value: "share", label: t("gym.memberships.plans.pauseShare") },
              ]}
              onPick={(value) => set({ fee: value as PausingForm["fee"] })}
            />
            {p.fee === "share" ? (
              <span className="flex items-center gap-2">
                <Input
                  className="w-20 max-sm:h-11"
                  inputMode="numeric"
                  autoComplete="off"
                  aria-label={t("gym.memberships.plans.pauseShareLabel")}
                  aria-invalid={problems?.pausing ? true : undefined}
                  aria-describedby={problems?.pausing ? errorId : undefined}
                  value={p.feeShare}
                  onChange={(e) => set({ feeShare: e.target.value.trim() })}
                />
                %
              </span>
            ) : p.fee === "free" ? null : (
              <AmountInput
                label={t("gym.memberships.plans.pauseFee")}
                currency={currency}
                value={p.feeAmount}
                errorId={problems?.pausing ? errorId : undefined}
                onChange={(feeAmount) => set({ feeAmount })}
              />
            )}
          </SettingLine>
          {problems?.pausing ? <FieldError id={errorId}>{problems.pausing}</FieldError> : null}
          {contracts ? (
            <SettingSentence
              control="switch"
              before={t("gym.memberships.plans.pauseAdds")}
              hasAfter={false}
              switchProps={{ checked: p.adds, onCheckedChange: (adds) => set({ adds }) }}
            />
          ) : null}
        </>
      ) : null}
      {p ? (
        <p className="text-sm text-muted-foreground">
          {reasons.length
            ? t("gym.memberships.plans.pauseReasons", { reasons: reasons.join(", ") })
            : t("gym.memberships.plans.pauseReasonsNone")}
        </p>
      ) : null}
      {rules && more ? (
        <>
          <Sentence
            before={t("gym.memberships.plans.pauseCounted")}
            choices={[
              { value: "weeks", label: t("gym.memberships.plans.weeks") },
              { value: "months", label: t("gym.memberships.plans.months") },
            ]}
            value={p.unit}
            onPick={(value) => onChange({ pausing: withUnit(p, value as PausingForm["unit"]) })}
          />
          <Sentence
            before={t("gym.memberships.plans.pauseStep")}
            choices={[
              { value: NONE, label: t("gym.memberships.plans.pauseStepAny") },
              ...lengths(PAUSE_STEPS, p.step, p.unit),
            ]}
            value={p.step === null ? NONE : String(p.step)}
            onPick={(value) => set({ step: countOf(value) })}
          />
          <Sentence
            before={t("gym.memberships.plans.pauseTimesBefore")}
            after={t("gym.memberships.plans.pauseMostAfter")}
            choices={[
              { value: NONE, label: t("gym.memberships.plans.pauseTimesAny") },
              ...(p.times === null
                ? [...PAUSE_TIMES]
                : withHeld<number>(PAUSE_TIMES, p.times, String)
              ).map((n) => ({
                value: String(n),
                label: t(
                  n === 1
                    ? "gym.memberships.plans.pauseTimesOne"
                    : "gym.memberships.plans.pauseTimes",
                  { count: n },
                ),
              })),
            ]}
            value={p.times === null ? NONE : String(p.times)}
            onPick={(value) => set({ times: countOf(value) })}
          />
          <Sentence
            before={t("gym.memberships.plans.pauseYear")}
            choices={[
              { value: "year", label: t("gym.memberships.plans.pauseYearCalendar") },
              { value: "rolling", label: t("gym.memberships.plans.pauseYearRolling") },
            ]}
            value={p.mostIn}
            onPick={(value) => set({ mostIn: value as PausingForm["mostIn"] })}
          />
          <Sentence
            before={t("gym.memberships.plans.noticeBefore")}
            after={t("gym.memberships.plans.noticeAfter")}
            choices={withHeld<number>(PAUSE_NOTICE, p.notice, String).map((n) => ({
              value: String(n),
              label:
                n === 0
                  ? t("gym.memberships.plans.noticeNone")
                  : t(
                      n === 1
                        ? "gym.memberships.plans.pauseDay"
                        : "gym.memberships.plans.pauseDays",
                      { count: n },
                    ),
            }))}
            value={String(p.notice)}
            onPick={(value) => set({ notice: Number(value) })}
          />
          <Sentence
            before={t("gym.memberships.plans.pauseStarts")}
            choices={[
              { value: "any", label: t("gym.memberships.plans.pauseStartsAny") },
              { value: "payment", label: t("gym.memberships.plans.pauseStartsPayment") },
            ]}
            value={p.starts}
            onPick={(value) => set({ starts: value as PausingForm["starts"] })}
          />
          <Sentence
            before={t("gym.memberships.plans.pauseFirst")}
            choices={withHeld<Pick<PausingForm, "firstUnit" | "first">>(
              [
                { firstUnit: null, first: null },
                ...PAUSE_FIRSTS.filter((f) => contracts || f.firstUnit !== "contract"),
              ],
              p,
              firstValue,
            ).map((f) => ({ value: firstValue(f), label: firstLabel(f) }))}
            value={firstValue(p)}
            onPick={(value) => {
              const [unit, first] = value.split(":");
              set(
                value === NONE
                  ? { firstUnit: null, first: null }
                  : {
                      firstUnit: unit as PausingForm["firstUnit"],
                      first: first ? Number(first) : null,
                    },
              );
            }}
          />
          {form.prices.length > 1 || ownPrices
            ? form.prices.map((price) => (
                <PricePausing
                  key={price.key}
                  price={price}
                  plan={p}
                  currency={currency}
                  problem={problems?.pausingOf[price.key]}
                  onChange={(change) =>
                    onChange({
                      prices: form.prices.map((q) =>
                        q.key === price.key ? { ...q, pausing: { ...q.pausing, ...change } } : q,
                      ),
                    })
                  }
                />
              ))
            : null}
        </>
      ) : rules ? (
        <AddLink onClick={() => setOpened(true)}>{t("gym.memberships.plans.pauseMore")}</AddLink>
      ) : null}
    </>
  );
}
