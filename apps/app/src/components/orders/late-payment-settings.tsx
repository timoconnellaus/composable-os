// Settings, Orders: what happens when a payment fails (stage 160, ADR 2202): the fee, when
// bookings go on hold and for whom, and when staff are told. Each is a sentence and saves as it
// is changed. The host works the hold out each time someone books, so paying ends it.
import { Button } from "@composable-os/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@composable-os/ui/components/card";
import { Field, FieldError, FieldLabel, Form } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { SelectItem } from "@composable-os/ui/components/select";
import { SettingSentence } from "@composable-os/ui/components/setting-sentence";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { named } from "@composable-os/ui/lib/cos-name";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { formatMoney, fromMajorInput, toMajorInput } from "#/lib/money";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

const NEVER = "never";
const NONE = "none";
const OTHER = "other";
const HOLD_DAYS = [0, 1, 3, 7, 14, 30];
const TELL_DAYS = [3, 7, 14, 21, 30];
/** What the picks for a fee are, in whole units of money. */
const FEES = [5, 7.5, 10, 15];

const days = (n: number) => (n === 1 ? "1 day" : `${n} days`);
const afterDue = (n: number | null) =>
  n === null ? "never" : n === 0 ? "straight away" : `${days(n)} after it was due`;
/** The usual choices, and what is set now when it is none of them. */
const withNow = (choices: number[], now: number | null) =>
  [...new Set([...choices, ...(now === null ? [] : [now])])].sort((a, b) => a - b);

export function LatePaymentSettings() {
  const hold = useOp("person.hold.settings.get", {});
  const owing = useOp("owing.settings.get", {});
  const order = useOp("order.settings.get", {});
  const saveHold = useOpMutation("person.hold.settings.update");
  const saveOwing = useOpMutation("owing.settings.update");
  const [typing, setTyping] = useState(false);
  if (hold.isPending || owing.isPending || order.isPending) return <Skeleton className="h-72" />;
  if (!hold.data || !owing.data || !order.data) return null;
  const { owingDays, owingChildren, owingEntry } = hold.data;
  const { failedFee, tellStaffDays } = owing.data;
  const { currency } = order.data;
  const busy = saveHold.isPending || saveOwing.isPending;

  async function save(change: Promise<unknown>) {
    try {
      await change;
      setTyping(false);
      toast.success("Saved");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>When a payment fails</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3" {...named("part", "late-payment-settings")}>
        {currency && (
          <>
            <SettingSentence
              before="The fee for a failed payment is"
              hasAfter={false}
              value={failedFee === null ? "no fee" : formatMoney(failedFee, currency)}
              selectTriggerProps={{
                value: typing ? OTHER : failedFee === null ? NONE : String(failedFee),
                disabled: busy,
                onValueChange: (v) => {
                  if (v === OTHER) setTyping(true);
                  else
                    void save(saveOwing.mutateAsync({ failedFee: v === NONE ? null : Number(v) }));
                },
              }}
              selectTriggerChildren={
                <>
                  <SelectItem value={NONE}>no fee</SelectItem>
                  {withNow(
                    FEES.map((fee) => fromMajorInput(String(fee), currency) ?? 0).filter(Boolean),
                    failedFee,
                  ).map((fee) => (
                    <SelectItem key={fee} value={String(fee)}>
                      {formatMoney(fee, currency)}
                    </SelectItem>
                  ))}
                  <SelectItem value={OTHER}>another amount</SelectItem>
                </>
              }
              hasSays
              says="It goes on their next payment. The law limits this fee, so check with a lawyer before you charge one."
            />
            {typing && (
              <OtherFee
                currency={currency}
                now={failedFee}
                busy={busy}
                onSave={(fee) => void save(saveOwing.mutateAsync({ failedFee: fee }))}
              />
            )}
          </>
        )}
        <SettingSentence
          before="Bookings go on hold"
          hasAfter={false}
          value={afterDue(owingDays)}
          selectTriggerProps={{
            value: owingDays === null ? NEVER : String(owingDays),
            disabled: busy,
            onValueChange: (v) =>
              void save(saveHold.mutateAsync({ owingDays: v === NEVER ? null : Number(v) })),
          }}
          selectTriggerChildren={
            <>
              {withNow(HOLD_DAYS, owingDays).map((n) => (
                <SelectItem key={n} value={String(n)}>
                  {afterDue(n)}
                </SelectItem>
              ))}
              <SelectItem value={NEVER}>never</SelectItem>
            </>
          }
          hasSays
          says="They can still pay, change their card and message you, and can book again as soon as they've paid."
        />
        {owingDays !== null && (
          <div>
            <SettingSentence
              control="switch"
              before="Hold their children too"
              switchProps={{
                checked: owingChildren,
                disabled: busy,
                onCheckedChange: (on) => void save(saveHold.mutateAsync({ owingChildren: on })),
              }}
            />
            <SettingSentence
              control="switch"
              before="Stop them getting in too"
              switchProps={{
                checked: owingEntry,
                disabled: busy,
                onCheckedChange: (on) => void save(saveHold.mutateAsync({ owingEntry: on })),
              }}
            />
          </div>
        )}
        <SettingSentence
          before="Tell staff if it is still owed after"
          hasAfter={false}
          value={tellStaffDays === null ? "never" : days(tellStaffDays)}
          selectTriggerProps={{
            value: tellStaffDays === null ? NEVER : String(tellStaffDays),
            disabled: busy,
            onValueChange: (v) =>
              void save(saveOwing.mutateAsync({ tellStaffDays: v === NEVER ? null : Number(v) })),
          }}
          selectTriggerChildren={
            <>
              {withNow(TELL_DAYS, tellStaffDays).map((n) => (
                <SelectItem key={n} value={String(n)}>
                  {days(n)}
                </SelectItem>
              ))}
              <SelectItem value={NEVER}>never</SelectItem>
            </>
          }
        />
      </CardContent>
    </Card>
  );
}

function OtherFee({
  currency,
  now,
  busy,
  onSave,
}: {
  currency: string;
  now: number | null;
  busy: boolean;
  onSave: (fee: number) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fee = fromMajorInput(
      String(new FormData(event.currentTarget).get("fee") ?? "").trim(),
      currency,
    );
    if (!fee) {
      setError("Write an amount, like 12.50");
      return;
    }
    setError(null);
    onSave(fee);
  }
  return (
    <Form onSubmit={onSubmit} className="grid gap-2">
      <Field need="required" missing="Write an amount" className="grid gap-2">
        <FieldLabel htmlFor="failed-fee">Fee ({currency})</FieldLabel>
        <div className="flex flex-wrap gap-2">
          <Input
            id="failed-fee"
            name="fee"
            inputMode="decimal"
            autoComplete="off"
            className="w-full sm:w-36"
            defaultValue={now === null ? "" : toMajorInput(now, currency)}
          />
          <Button type="submit" variant="outline" disabled={busy}>
            Save fee
          </Button>
        </div>
      </Field>
      {error && <FieldError>{error}</FieldError>}
    </Form>
  );
}
