// One price in the plan editor (stage 151): the amount, how often it is paid and how long it lasts
// in one line, what members see it as under it, and after a length whether it keeps going, moves to
// another of the plan's prices or stops (stage 161).
import { priceWords } from "@composable-os/client";
import {
  afterChoices,
  amountOf,
  EVERY_CHOICES,
  everyLabel,
  everyOf,
  everyValue,
  forSome,
  LENGTH_CHOICES,
  lengthLabel,
  lengthValue,
  movesToChoices,
  type PlanForm,
  type PriceForm,
  priceOf,
  shownAsWords,
  withHeld,
} from "@composable-os/pack-memberships/client";
import { t } from "@composable-os/pack-memberships/messages";
import { PlusIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { DifferentAt } from "../ui-different-at/different-at.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { SettingSentence } from "../ui-setting-sentence/setting-sentence.tsx";
import { type WhoChoice, WhoPick } from "../ui-who-pick/who-pick.tsx";
import { AmountInput } from "./amount-input.tsx";

/** What staff can pick from for "Who can have it": the plan's, and each price's. */
export interface WhoChoices {
  proofs: readonly WhoChoice[];
  plans: readonly WhoChoice[];
  proofsHref?: string | undefined;
}

const OTHER = "other";
const KEEPS = "keeps";
const STOPS = "stops";
const USUAL = "usual";

export function PriceRow({
  form,
  price,
  at,
  currency,
  locations,
  problem,
  who,
  onChange,
  onRemove,
}: {
  form: PlanForm;
  price: PriceForm;
  /** Its place in the plan, from 0. */
  at: number;
  currency: string | null;
  /** Where it can be another amount; empty while there is one location. */
  locations: { id: string; name: string }[];
  problem?: string | undefined;
  who: WhoChoices;
  onChange: (change: Partial<PriceForm>) => void;
  onRemove?: (() => void) | undefined;
}) {
  const [other, setOther] = useState(false);
  const [asks, setAsks] = useState(false);
  const n = at + 1;
  const once = price.unit === "once";
  const lengths = withHeld(LENGTH_CHOICES, price, lengthValue).filter(
    (l) => !once || l.lengthUnit !== "none",
  );
  const shownAs = shownAsWords(price, form.showAs, currency);
  const moves = movesToChoices(form, price).filter((p) => priceOf(p));
  const next = moves.find((p) => p.key === price.next);
  const some = forSome(price);
  const afters = some && !once ? afterChoices(form, price).filter((p) => priceOf(p)) : [];
  const after = afters.find((p) => p.key === price.after);
  const wordsOf = (p: PriceForm) => {
    const typed = priceOf(p);
    return typed ? priceWords(typed.amount, currency, everyOf(typed)) : "";
  };
  const movesWords = (p: PriceForm) => t("gym.memberships.plans.afterMoves", { price: wordsOf(p) });
  const errorId = `plan-price-${price.key}-error`;
  return (
    <div
      className="relative flex flex-col gap-2 rounded-md border border-border p-3 pr-12"
      data-cos="part:memberships.plan.price"
    >
      <div className="flex flex-wrap items-center gap-2">
        <AmountInput
          label={t("gym.memberships.plans.amount", { n })}
          currency={currency}
          value={price.amount}
          errorId={problem ? errorId : undefined}
          onChange={(amount) => onChange({ amount })}
        />
        <Select
          value={everyValue(price)}
          onValueChange={(value) => {
            const [unit, count] = value.split(":");
            onChange({ unit: unit as PriceForm["unit"], count: Number(count) });
          }}
        >
          <SelectTrigger className="w-auto" aria-label={t("gym.memberships.plans.howOften")}>
            <SelectValue>{everyLabel(price)}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {withHeld(EVERY_CHOICES, { unit: price.unit, count: price.count }, everyValue).map(
              (e) => (
                <SelectItem key={everyValue(e)} value={everyValue(e)}>
                  {everyLabel(e)}
                </SelectItem>
              ),
            )}
          </SelectContent>
        </Select>
        <Select
          value={other ? OTHER : lengthValue(price)}
          onValueChange={(value) => {
            setOther(value === OTHER);
            if (value === OTHER) {
              if (price.lengthUnit === "none") onChange({ lengthUnit: "weeks", length: null });
              return;
            }
            const [unit, length] = value.split(":");
            onChange({
              lengthUnit: unit as PriceForm["lengthUnit"],
              length: length ? Number(length) : null,
            });
          }}
        >
          <SelectTrigger className="w-auto" aria-label={t("gym.memberships.plans.howLong")}>
            <SelectValue>
              {other ? t("gym.memberships.plans.lengthOther") : lengthLabel(price)}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {lengths
              .filter((l) => l.lengthUnit === "none" || l.length)
              .map((l) => (
                <SelectItem key={lengthValue(l)} value={lengthValue(l)}>
                  {lengthLabel(l)}
                </SelectItem>
              ))}
            <SelectItem value={OTHER}>{t("gym.memberships.plans.lengthOther")}</SelectItem>
          </SelectContent>
        </Select>
        {other ? (
          <>
            <Input
              className="w-20 max-sm:h-11"
              inputMode="numeric"
              aria-label={t("gym.memberships.plans.lengthCount")}
              value={price.length ?? ""}
              onChange={(e) =>
                onChange({
                  length: /^\d{1,3}$/.test(e.target.value) ? Number(e.target.value) : null,
                })
              }
            />
            <Select
              value={price.lengthUnit}
              onValueChange={(unit) => onChange({ lengthUnit: unit as PriceForm["lengthUnit"] })}
            >
              <SelectTrigger className="w-auto" aria-label={t("gym.memberships.plans.lengthUnit")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="weeks">{t("gym.memberships.plans.weeks")}</SelectItem>
                <SelectItem value="months">{t("gym.memberships.plans.months")}</SelectItem>
                {once ? null : (
                  <SelectItem value="payments">{t("gym.memberships.plans.payments")}</SelectItem>
                )}
              </SelectContent>
            </Select>
          </>
        ) : null}
      </div>
      {problem ? (
        <FieldError id={errorId}>{problem}</FieldError>
      ) : (
        // Its line is kept while the price is empty, so typing one does not move the form.
        <span className="min-h-4 text-xs text-muted-foreground">{shownAs}</span>
      )}
      <DifferentAt
        locations={locations}
        label={t("gym.memberships.plans.amount", { n })}
        value={price.at}
        start={price.amount}
        onChange={(at) => onChange({ at })}
      >
        {({ value, set, label }) => (
          <AmountInput
            currency={currency}
            label={label}
            errorId={problem && amountOf(value) === null ? errorId : undefined}
            value={value}
            onChange={set}
          />
        )}
      </DifferentAt>
      {price.length && !once ? (
        <SettingSentence
          control="pick"
          before={t("gym.memberships.plans.afterLength", { length: lengthLabel(price) })}
          hasAfter={false}
          value={
            next
              ? movesWords(next)
              : t(
                  price.stops
                    ? "gym.memberships.plans.afterStops"
                    : "gym.memberships.plans.afterKeeps",
                )
          }
          selectTriggerProps={{
            value: next?.key ?? (price.stops ? STOPS : KEEPS),
            onValueChange: (value) =>
              onChange({
                next: value === KEEPS || value === STOPS ? null : value,
                stops: value === STOPS,
              }),
          }}
          selectTriggerChildren={
            <>
              <SelectItem value={KEEPS}>{t("gym.memberships.plans.afterKeeps")}</SelectItem>
              {moves.map((p) => (
                <SelectItem key={p.key} value={p.key}>
                  {movesWords(p)}
                </SelectItem>
              ))}
              <SelectItem value={STOPS}>{t("gym.memberships.plans.afterStops")}</SelectItem>
            </>
          }
        />
      ) : null}
      {next && price.length ? (
        // A short price to begin with holds nobody; a contract that then costs more does.
        <SettingSentence
          control="switch"
          before={t("gym.memberships.plans.afterContract", { length: lengthLabel(price) })}
          hasAfter={false}
          switchProps={{
            checked: price.contract,
            onCheckedChange: (contract) => onChange({ contract }),
          }}
        />
      ) : null}
      {some || asks ? (
        <div className="flex flex-col items-start gap-2 border-t border-border pt-3">
          <span className="text-sm font-medium">{t("gym.memberships.plans.who")}</span>
          <WhoPick
            value={price.who}
            onChange={(next) => {
              setAsks(true);
              onChange({ who: { ...price.who, ...next } });
            }}
            proofs={who.proofs}
            plans={who.plans}
            proofsHref={who.proofsHref}
          />
          {afters.length ? (
            <SettingSentence
              control="pick"
              before={t("gym.memberships.plans.whoAfter")}
              hasAfter={false}
              value={after ? wordsOf(after) : t("gym.memberships.plans.whoAfterUsual")}
              selectTriggerProps={{
                value: after?.key ?? USUAL,
                onValueChange: (value) => onChange({ after: value === USUAL ? null : value }),
              }}
              selectTriggerChildren={
                <>
                  <SelectItem value={USUAL}>{t("gym.memberships.plans.whoAfterUsual")}</SelectItem>
                  {afters.map((p) => (
                    <SelectItem key={p.key} value={p.key}>
                      {wordsOf(p)}
                    </SelectItem>
                  ))}
                </>
              }
            />
          ) : null}
        </div>
      ) : (
        <Button
          type="button"
          variant="ghost"
          className="-ml-3 self-start max-sm:h-11"
          aria-label={t("gym.memberships.plans.whoN", { n })}
          onClick={() => setAsks(true)}
        >
          <PlusIcon />
          {t("gym.memberships.plans.who")}
        </Button>
      )}
      {onRemove ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-touch"
          className="absolute top-1.5 right-1.5"
          aria-label={t("gym.memberships.plans.removeN", { n })}
          onClick={onRemove}
        >
          <XIcon />
        </Button>
      ) : null}
    </div>
  );
}
