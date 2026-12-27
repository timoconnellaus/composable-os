// What leaving takes, in the plan editor (stage 161, ADR 2210): the notice members give, what leaving
// during a contract costs, the reasons that make it free, and the joining fees kept when somebody
// leaves in the cooling-off days. It is asked of nobody until the business turns it on in Settings,
// and the section says so. What each person owes is the host's.
//
// Drawn from the mock-up .kim/mockups/gym/plan-prices/gym.html, "New plan", "Cancelling". What happens
// when a contract ends is on each price's own line, because prices differ. The sentence on
// cooling-off days is not in the mock-up.
import { priceWords } from "@composable-os/client";
import {
  everyOf,
  hasContract,
  type LeavingForm,
  NOTICE_CHOICES,
  noticeValue,
  type PlanForm,
  type PlanProblems,
  priceOf,
  withHeld,
} from "@composable-os/pack-memberships/client";
import { t } from "@composable-os/pack-memberships/messages";
import { useId, useState } from "react";
import { Field, FieldDescription, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { AmountInput } from "./amount-input.tsx";
import { Chips, Sentence } from "./sentence.tsx";

const OTHER = "other";
const NONE = "none";
const CHOOSE = "choose";
const HALF = "half";

type Notice = Pick<LeavingForm, "noticeCount" | "noticeUnit">;
const UNITS = {
  days: "gym.memberships.plans.noticeDays",
  weeks: "gym.memberships.plans.weeks",
  months: "gym.memberships.plans.months",
  payments: "gym.memberships.plans.noticePayments",
} as const;

/** "2 weeks", "1 more payment", "no". */
export function noticeLabel({ noticeCount, noticeUnit }: Notice): string {
  if (!noticeCount) return t("gym.memberships.plans.noticeNone");
  const unit = t(UNITS[noticeUnit]);
  return `${noticeCount} ${noticeCount === "1" ? unit.slice(0, -1) : unit}`;
}

export function Cancelling({
  form,
  currency,
  leaving,
  problems,
  onChange,
}: {
  form: PlanForm;
  currency: string | null;
  leaving: { on: boolean; coolingOffDays: number };
  problems: PlanProblems | null;
  onChange: (change: Partial<PlanForm>) => void;
}) {
  const [other, setOther] = useState(false);
  const id = useId();
  const contracts = form.prices.filter(hasContract);
  const early =
    form.leaveEarly === null
      ? CHOOSE
      : form.leaveEarly === "share" && form.leaveShare === "50"
        ? HALF
        : form.leaveEarly;
  const priceLabel = (key: string) => {
    const typed = contracts.find((p) => p.key === key);
    const price = typed && priceOf(typed);
    return price ? priceWords(price.amount, currency, everyOf(price)) : "";
  };
  const asks = form.noticeCount !== "" || (contracts.length > 0 && form.leaveEarly !== null);
  const kept = form.fees.filter((f) => f.kept).map((f) => f.key);
  return (
    <>
      <Sentence
        before={t("gym.memberships.plans.noticeBefore")}
        after={t("gym.memberships.plans.noticeAfter")}
        choices={[
          ...withHeld(
            NOTICE_CHOICES,
            { noticeCount: form.noticeCount, noticeUnit: form.noticeUnit } as Notice,
            noticeValue,
          )
            .filter((n) => !other || noticeValue(n) !== noticeValue(form) || !form.noticeCount)
            .map((n) => ({ value: noticeValue(n), label: noticeLabel(n) })),
          { value: OTHER, label: t("gym.memberships.plans.noticeOther") },
        ]}
        value={other ? OTHER : noticeValue(form)}
        onPick={(value) => {
          setOther(value === OTHER);
          if (value === OTHER) return;
          const [unit, count] = value.split(":");
          onChange(
            value === NONE
              ? { noticeCount: "" }
              : { noticeCount: count ?? "", noticeUnit: unit as Notice["noticeUnit"] },
          );
        }}
      />
      {other ? (
        <div className="flex flex-wrap items-center gap-2">
          <Input
            className="w-20 max-sm:h-11"
            inputMode="numeric"
            autoComplete="off"
            aria-label={t("gym.memberships.plans.noticeCount")}
            aria-invalid={problems?.notice ? true : undefined}
            value={form.noticeCount}
            onChange={(e) => onChange({ noticeCount: e.target.value.trim() })}
          />
          <Select
            value={form.noticeUnit}
            onValueChange={(unit) => onChange({ noticeUnit: unit as Notice["noticeUnit"] })}
          >
            <SelectTrigger className="w-auto" aria-label={t("gym.memberships.plans.noticeUnit")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(UNITS) as Notice["noticeUnit"][]).map((unit) => (
                <SelectItem key={unit} value={unit}>
                  {t(UNITS[unit])}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}
      {problems?.notice ? <FieldError>{problems.notice}</FieldError> : null}

      {contracts.length ? (
        <>
          <Sentence
            before={t("gym.memberships.plans.leaveBefore")}
            invalid={problems?.leaveEarly !== undefined}
            choices={[
              ...(form.leaveEarly === null
                ? [{ value: CHOOSE, label: t("gym.memberships.plans.leaveChoose") }]
                : []),
              { value: "free", label: t("gym.memberships.plans.leaveFree") },
              { value: "amount", label: t("gym.memberships.plans.leaveAmount") },
              { value: HALF, label: t("gym.memberships.plans.leaveHalf") },
              { value: "share", label: t("gym.memberships.plans.leaveShare") },
              { value: "staff", label: t("gym.memberships.plans.leaveStaff") },
            ]}
            value={early}
            onPick={(value) => {
              if (value === CHOOSE) return;
              if (value === HALF) onChange({ leaveEarly: "share", leaveShare: "50" });
              else if (value === "share") onChange({ leaveEarly: "share", leaveShare: "" });
              else onChange({ leaveEarly: value as PlanForm["leaveEarly"] });
            }}
          />
          {problems?.leaveEarly ? <FieldError>{problems.leaveEarly}</FieldError> : null}
          {early === "share" ? (
            <div className="flex items-center gap-2 text-sm">
              <Input
                className="w-20 max-sm:h-11"
                inputMode="numeric"
                autoComplete="off"
                aria-label={t("gym.memberships.plans.leaveShareLabel")}
                aria-invalid={problems?.leaveShare ? true : undefined}
                value={form.leaveShare}
                onChange={(e) => onChange({ leaveShare: e.target.value.trim() })}
              />
              %
            </div>
          ) : null}
          {problems?.leaveShare ? <FieldError>{problems.leaveShare}</FieldError> : null}
          {form.leaveEarly === "amount"
            ? contracts.map((p) => {
                const wrong = problems?.amounts[p.key];
                const errorId = `plan-leave-${p.key}-error`;
                const words = priceLabel(p.key);
                return (
                  <div key={p.key} className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <AmountInput
                        label={t("gym.memberships.plans.leaveAmountFor", { price: words })}
                        currency={currency}
                        value={p.leaveAmount}
                        errorId={wrong ? errorId : undefined}
                        onChange={(leaveAmount) =>
                          onChange({
                            prices: form.prices.map((q) =>
                              q.key === p.key ? { ...q, leaveAmount } : q,
                            ),
                          })
                        }
                      />
                      {contracts.length > 1 && words
                        ? t("gym.memberships.plans.leaveAmountWith", { price: words })
                        : null}
                    </div>
                    {wrong ? <FieldError id={errorId}>{wrong}</FieldError> : null}
                  </div>
                );
              })
            : null}
          {form.leaveEarly !== null && form.leaveEarly !== "free" ? (
            <Field className="w-full gap-2">
              <FieldLabel htmlFor={`${id}-reasons`}>
                {t("gym.memberships.plans.leaveReasons")}
              </FieldLabel>
              <Input
                id={`${id}-reasons`}
                autoComplete="off"
                maxLength={600}
                aria-invalid={problems?.leaveReasons ? true : undefined}
                value={form.leaveReasons}
                onChange={(e) => onChange({ leaveReasons: e.target.value })}
              />
              <FieldDescription>{t("gym.memberships.plans.leaveReasonsSays")}</FieldDescription>
              {problems?.leaveReasons ? <FieldError>{problems.leaveReasons}</FieldError> : null}
            </Field>
          ) : null}
        </>
      ) : null}

      {leaving.coolingOffDays > 0 && form.fees.length ? (
        <>
          <p className="text-sm">
            {t(
              kept.length
                ? "gym.memberships.plans.coolingKept"
                : "gym.memberships.plans.coolingKeptNone",
              { count: leaving.coolingOffDays },
            )}
          </p>
          <Chips
            label={t("gym.memberships.plans.coolingKept", { count: leaving.coolingOffDays })}
            choices={form.fees.map((f) => ({ value: f.key, label: f.name }))}
            value={kept}
            onChange={(keys) =>
              onChange({ fees: form.fees.map((f) => ({ ...f, kept: keys.includes(f.key) })) })
            }
          />
        </>
      ) : null}

      {!leaving.on && asks ? (
        <p className="text-sm text-muted-foreground">{t("gym.memberships.plans.leaveOff")}</p>
      ) : null}
    </>
  );
}
