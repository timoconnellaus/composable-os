// A plan's joining fees in the plan editor (stage 160, ADR 2200): each a name and an amount on one
// line, and which price it goes with once the plan has more than one. Taken once, with the first
// payment; who is charged is the host's.
//
// Drawn from the mock-up .kim/mockups/gym/plan-prices/gym.html, "New plan", "Joining". The choice of a
// price is not in it: a gym with a contract and no joining fee beside a joining fee and no contract
// needs it, so it shows only where there are two prices to tell apart.
import { priceWords } from "@composable-os/client";
import {
  amountOf,
  everyOf,
  FEES_MAX,
  type FeeForm,
  lengthWords,
  newFee,
  type PlanForm,
  type PlanProblems,
  priceOf,
} from "@composable-os/pack-memberships/client";
import { t } from "@composable-os/pack-memberships/messages";
import { PlusIcon, XIcon } from "lucide-react";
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
import { AmountInput } from "./amount-input.tsx";

const EVERY = "every";

export function JoiningFees({
  form,
  currency,
  locations,
  problems,
  onChange,
}: {
  form: PlanForm;
  currency: string | null;
  /** Where one can be another amount; empty while there is one location. */
  locations: { id: string; name: string }[];
  problems: PlanProblems["fees"] | undefined;
  onChange: (fees: FeeForm[]) => void;
}) {
  const prices = form.prices.flatMap((p) => {
    const price = priceOf(p);
    if (!price) return [];
    const words = priceWords(price.amount, currency, everyOf(price));
    return [
      { key: p.key, words: price.length ? `${words}, ${lengthWords(price).toLowerCase()}` : words },
    ];
  });
  const change = (key: string, to: Partial<FeeForm>) =>
    onChange(form.fees.map((f) => (f.key === key ? { ...f, ...to } : f)));
  return (
    <>
      {form.fees.length ? (
        <div className="flex w-full flex-col gap-3">
          {form.fees.map((fee, at) => {
            const n = at + 1;
            const wrong = problems?.[fee.key];
            const errorId = `plan-fee-${fee.key}-error`;
            const held = prices.find((p) => p.key === fee.price);
            return (
              <div
                key={fee.key}
                className="relative flex flex-col gap-2 rounded-md border border-border p-3 pr-12"
                data-cos="part:memberships.plan.fee"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    className="w-44 max-sm:h-11"
                    autoComplete="off"
                    maxLength={60}
                    aria-label={t("gym.memberships.plans.feeName", { n })}
                    aria-invalid={wrong?.name ? true : undefined}
                    aria-describedby={wrong?.name ? errorId : undefined}
                    value={fee.name}
                    onChange={(e) => change(fee.key, { name: e.target.value })}
                  />
                  <AmountInput
                    label={t("gym.memberships.plans.feeAmount", { n })}
                    currency={currency}
                    value={fee.amount}
                    errorId={wrong?.amount ? errorId : undefined}
                    onChange={(amount) => change(fee.key, { amount })}
                  />
                  {prices.length > 1 || held ? (
                    <Select
                      value={fee.price ?? EVERY}
                      onValueChange={(value) =>
                        change(fee.key, { price: value === EVERY ? null : value })
                      }
                    >
                      <SelectTrigger
                        className="w-auto"
                        aria-label={t("gym.memberships.plans.feeWhich", { n })}
                      >
                        <SelectValue>
                          {held
                            ? t("gym.memberships.plans.feeWith", { price: held.words })
                            : t("gym.memberships.plans.feeEvery")}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={EVERY}>{t("gym.memberships.plans.feeEvery")}</SelectItem>
                        {prices.map((p) => (
                          <SelectItem key={p.key} value={p.key}>
                            {t("gym.memberships.plans.feeWith", { price: p.words })}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : null}
                </div>
                {wrong ? <FieldError id={errorId}>{wrong.name ?? wrong.amount}</FieldError> : null}
                <DifferentAt
                  locations={locations}
                  label={t("gym.memberships.plans.feeAmount", { n })}
                  value={fee.at}
                  start={fee.amount}
                  onChange={(at) => change(fee.key, { at })}
                >
                  {({ value, set, label }) => (
                    <AmountInput
                      label={label}
                      currency={currency}
                      value={value}
                      errorId={wrong?.amount && !amountOf(value) ? errorId : undefined}
                      onChange={set}
                    />
                  )}
                </DifferentAt>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-touch"
                  className="absolute top-1.5 right-1.5"
                  aria-label={t("gym.memberships.plans.feeRemove", { n })}
                  onClick={() => onChange(form.fees.filter((f) => f.key !== fee.key))}
                >
                  <XIcon />
                </Button>
              </div>
            );
          })}
          <p className="text-sm text-muted-foreground">{t("gym.memberships.plans.feeSays")}</p>
        </div>
      ) : null}
      {form.fees.length < FEES_MAX ? (
        <Button
          type="button"
          variant="ghost"
          className="-ml-3 max-sm:h-11"
          onClick={() => onChange([...form.fees, newFee(form.fees)])}
        >
          <PlusIcon />
          {t(
            form.fees.length
              ? "gym.memberships.plans.feeAddAnother"
              : "gym.memberships.plans.feeAdd",
          )}
        </Button>
      ) : null}
    </>
  );
}
