// Settings, Orders: credit and gift cards (stage 155; order.settings.get and .update). Each is a
// sentence and saves as it is changed. Everything starts as it was before there was credit: it
// never runs out, and no gift card is sold.

import { creditName } from "@composable-os/client";
import type { CoreInput } from "@composable-os/core";
import { Button } from "@composable-os/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@composable-os/ui/components/card";
import { Field, FieldError, FieldLabel, Form } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { SelectItem } from "@composable-os/ui/components/select";
import { SettingSentence } from "@composable-os/ui/components/setting-sentence";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { formatMoney, fromMajorInput, toMajorInput } from "#/lib/money";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

const NEVER = "never";
const MONTHS = [3, 6, 12, 24, 36];
const YEARS = [3, 4, 5, 7, 10];
/** What the picks for a limit and the first gift card amounts are, in whole units of money. */
const LIMITS = [0, 20, 50, 100, 200, 500];
const FIRST_AMOUNTS = [25, 50, 100];

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
/** The usual choices, and what is set now when it is none of them. */
const withNow = (choices: number[], now: number | null) =>
  [...new Set([...choices, ...(now === null ? [] : [now])])].sort((a, b) => a - b);

export function CreditSettings() {
  const settings = useOp("order.settings.get", {});
  const update = useOpMutation("order.settings.update", { invalidates: ["giftCard."] });
  const [error, setError] = useState<string | null>(null);
  // The form above says when the settings can't be read, and that a currency comes first.
  if (!settings.data?.currency) return null;
  const { currency, creditMonths, creditLimit, giftCardAmounts, giftCardYears } = settings.data;
  const minor = (major: number) => fromMajorInput(String(major), currency) ?? 0;
  const money = (amount: number) => formatMoney(amount, currency);

  async function save(values: CoreInput<"order.settings.update">) {
    setError(null);
    try {
      await update.mutateAsync(values);
      toast.success("Saved");
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const months = (n: number) => `after ${count(n, "month")}`;
  const sells = giftCardAmounts.length > 0;
  return (
    <Card data-cos="form:settings.credit">
      <CardHeader>
        <CardTitle>Credit and gift cards</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        <SettingSentence
          before={`${creditName()} runs out`}
          hasAfter={false}
          value={creditMonths === null ? "never" : months(creditMonths)}
          selectTriggerProps={{
            value: creditMonths === null ? NEVER : String(creditMonths),
            disabled: update.isPending,
            onValueChange: (v) => void save({ creditMonths: v === NEVER ? null : Number(v) }),
          }}
          selectTriggerChildren={
            <>
              <SelectItem value={NEVER}>never</SelectItem>
              {withNow(MONTHS, creditMonths).map((n) => (
                <SelectItem key={n} value={String(n)}>
                  {months(n)}
                </SelectItem>
              ))}
            </>
          }
          hasSays
          says="A change is for credit added from now on. Money put back by a refund keeps the day it had."
        />
        <SettingSentence
          before="Each team member can give up to"
          after="of credit in 30 days. More waits for an admin."
          value={money(creditLimit)}
          selectTriggerProps={{
            value: String(creditLimit),
            disabled: update.isPending,
            onValueChange: (v) => void save({ creditLimit: Number(v) }),
          }}
          selectTriggerChildren={withNow(LIMITS.map(minor), creditLimit).map((amount) => (
            <SelectItem key={amount} value={String(amount)}>
              {money(amount)}
            </SelectItem>
          ))}
        />
        <SettingSentence
          control="switch"
          before="Sell gift cards"
          hasSays
          says="Someone buys one for a friend, chooses the day it is emailed, and the friend spends it here."
          switchProps={{
            checked: sells,
            disabled: update.isPending,
            onCheckedChange: (on) =>
              void save({ giftCardAmounts: on ? FIRST_AMOUNTS.map(minor) : [] }),
          }}
        />
        {sells && (
          <>
            <Amounts
              key={giftCardAmounts.join()}
              amounts={giftCardAmounts}
              currency={currency}
              busy={update.isPending}
              onSave={(next) => save({ giftCardAmounts: next })}
            />
            <SettingSentence
              before="A gift card runs out"
              after="after it is bought."
              value={count(giftCardYears, "year")}
              selectTriggerProps={{
                value: String(giftCardYears),
                disabled: update.isPending,
                onValueChange: (v) => void save({ giftCardYears: Number(v) }),
              }}
              selectTriggerChildren={withNow(YEARS, giftCardYears).map((n) => (
                <SelectItem key={n} value={String(n)}>
                  {count(n, "year")}
                </SelectItem>
              ))}
              hasSays
              says="Three years is the least the law allows in Australia."
            />
          </>
        )}
        {error && <FieldError>{error}</FieldError>}
      </CardContent>
    </Card>
  );
}

function Amounts({
  amounts,
  currency,
  busy,
  onSave,
}: {
  amounts: number[];
  currency: string;
  busy: boolean;
  onSave: (amounts: number[]) => Promise<void>;
}) {
  const [error, setError] = useState<string | null>(null);
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const typed = String(new FormData(event.currentTarget).get("amounts") ?? "")
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => fromMajorInput(part, currency));
    if (!typed.length || typed.some((amount) => !amount)) {
      setError("Write amounts with a comma between them, like 25, 50, 100");
      return;
    }
    setError(null);
    void onSave(typed as number[]);
  }
  return (
    <Form onSubmit={onSubmit} className="grid gap-2">
      <Field need="required" missing="Add at least one amount" className="grid gap-2">
        <FieldLabel htmlFor="gift-card-amounts">Gift card amounts ({currency})</FieldLabel>
        <div className="flex flex-wrap gap-2">
          <Input
            id="gift-card-amounts"
            name="amounts"
            className="w-full sm:w-72"
            autoComplete="off"
            defaultValue={amounts
              .map((amount) => toMajorInput(amount, currency).replace(/\.0+$/, ""))
              .join(", ")}
          />
          <Button type="submit" variant="outline" disabled={busy}>
            Save amounts
          </Button>
        </div>
      </Field>
      {error && <FieldError>{error}</FieldError>}
    </Form>
  );
}
