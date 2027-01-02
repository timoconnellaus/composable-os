// A person's credit with the business (stage 155), in the Payments tab of their page: what they
// have to spend, what went in and out with who did it and why, Give credit and Take back
// (credit.get, credit.give, credit.takeBack). Follows the payments list of the plans mock-up
// (.kim/mockups/gym/gym-credit/member.html, `?s=member`). Credit over the giver's limit waits in
// Approvals, as a discount does, and the card says so.

import { creditName, creditNameInline, formatDay, signedMoney } from "@composable-os/client";
import type { CoreOutput } from "@composable-os/core";
import { Button } from "@composable-os/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@composable-os/ui/components/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@composable-os/ui/components/dialog";
import { Field, FieldError, FieldLabel, Form } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { Link } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { ErrorState } from "#/components/empty-state";
import { formatDateTime, localDay } from "#/lib/format";
import { formatMoney, fromMajorInput, toMajorInput } from "#/lib/money";
import { OperationCallError } from "#/lib/operations";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";
import { useCreditAccess } from "./access.ts";

type Credit = CoreOutput<"credit.get">;

/** How many lines show before "Show all". */
const FIRST_LINES = 5;

export function PersonCreditCard({
  personId,
  personName,
  readOnly = false,
}: {
  personId: string;
  personName: string;
  readOnly?: boolean;
}) {
  const { gives } = useCreditAccess();
  const credit = useOp("credit.get", { personId }, { staleTime: 30_000 });
  const [dialog, setDialog] = useState<"give" | "take" | null>(null);
  const [all, setAll] = useState(false);
  // Nothing is sold here yet, so there is no currency and no credit.
  if (credit.error instanceof OperationCallError && credit.error.code === "conflict") return null;
  if (credit.isPending) return <Skeleton className="h-28" />;
  if (credit.isError) {
    return (
      <ErrorState
        title={`Could not load their ${creditNameInline()}`}
        error={credit.error}
        onRetry={() => void credit.refetch()}
      />
    );
  }
  const { balance, held, nextExpiry, history, currency } = credit.data;
  const shown = all ? history : history.slice(0, FIRST_LINES);
  const close = () => setDialog(null);
  return (
    <Card className="gap-3 py-4" data-cos="part:person.credit">
      <CardHeader className="px-4">
        <CardTitle className="text-sm">
          {creditName()}{" "}
          <span className="tabular-nums" data-cos="part:person.credit.balance">
            {formatMoney(balance, currency)}
          </span>
        </CardTitle>
        {gives && !readOnly && (
          <CardAction className="flex flex-wrap justify-end gap-2">
            {balance > 0 && (
              <Button size="sm" variant="outline" onClick={() => setDialog("take")}>
                Take back
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={() => setDialog("give")}>
              Give credit
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="grid gap-3 px-4 text-sm">
        {held > 0 && (
          <p className="text-muted-foreground">
            {formatMoney(held, currency)} more is kept for an order that isn't paid yet.
          </p>
        )}
        {nextExpiry && (
          <p className="text-muted-foreground">
            {formatMoney(nextExpiry.amount, currency)} runs out after {formatDay(nextExpiry.useBy)}.
          </p>
        )}
        {history.length ? (
          <ul className="divide-y" aria-label="What went in and out">
            {shown.map((line) => (
              <HistoryLine key={line.id} line={line} currency={currency} />
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">Nothing has gone in or out yet.</p>
        )}
        {history.length > FIRST_LINES && (
          <div>
            <Button size="sm" variant="ghost" onClick={() => setAll(!all)}>
              {all ? "Show fewer" : `Show all ${history.length}`}
            </Button>
          </div>
        )}
      </CardContent>
      {dialog === "give" && (
        <GiveCreditDialog
          personId={personId}
          personName={personName}
          currency={currency}
          onClose={close}
        />
      )}
      {dialog === "take" && (
        <TakeBackDialog
          personId={personId}
          personName={personName}
          currency={currency}
          balance={balance}
          onClose={close}
        />
      )}
    </Card>
  );
}

function HistoryLine({ line, currency }: { line: Credit["history"][number]; currency: string }) {
  const notes = [
    formatDateTime(line.at),
    ...(line.byName ? [`by ${line.byName}`] : []),
    ...(line.useBy ? [`use by ${formatDay(line.useBy)}`] : []),
  ];
  return (
    <li className="flex items-start justify-between gap-4 py-2">
      <div className="grid min-w-0 gap-0.5">
        <span className="break-words">
          {line.orderId ? (
            <Link
              to="/orders/$id"
              params={{ id: line.orderId }}
              className="font-medium hover:underline"
            >
              {line.words}
            </Link>
          ) : (
            <span className="font-medium">{line.words}</span>
          )}
        </span>
        <span className="text-xs text-muted-foreground">{notes.join(", ")}</span>
        {line.why && <span className="break-words text-muted-foreground">{line.why}</span>}
      </div>
      <span className="shrink-0 tabular-nums">{signedMoney(line.amount, currency)}</span>
    </li>
  );
}

type RunsOut = "usual" | "never" | "day";

/** When it can run out: what the payment settings say first, which may be never. */
const runsOutChoices = (months: number | null): [RunsOut, string][] => [
  ...(months
    ? ([["usual", `After ${months} ${months === 1 ? "month" : "months"}, as usual`]] as [
        RunsOut,
        string,
      ][])
    : []),
  ["never", "Never"],
  ["day", "After a day I choose"],
];

export function GiveCreditDialog({
  personId,
  personName,
  currency,
  onClose,
}: {
  personId: string;
  personName: string;
  currency: string;
  onClose: () => void;
}) {
  const give = useOpMutation("credit.give", { invalidates: ["credit.", "approval."] });
  const takeBack = useOpMutation("credit.takeBack", { invalidates: ["credit."] });
  const settings = useOp("order.settings.get", {}, { staleTime: 60_000 });
  const months = settings.data?.creditMonths ?? null;
  const [chosen, setChosen] = useState<RunsOut | null>(null);
  const runsOut = chosen ?? (months ? "usual" : "never");
  const [error, setError] = useState<string | null>(null);
  const [waits, setWaits] = useState(false);

  async function undo(amount: number) {
    try {
      await takeBack.mutateAsync({ personId, amount, why: "Given by mistake" });
      toast.success("Taken back");
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const form = new FormData(event.currentTarget);
    const amount = fromMajorInput(String(form.get("amount") ?? ""), currency);
    if (!amount) return setError("Enter an amount greater than zero");
    const why = String(form.get("why") ?? "").trim();
    const day = String(form.get("day") ?? "");
    if (runsOut === "day" && !day) return setError("Choose the last day they can use it");
    try {
      await give.mutateAsync({
        personId,
        amount,
        why,
        // Nothing chosen: the host goes by the payment settings.
        ...(chosen === null || chosen === "usual"
          ? {}
          : { runsOutOn: chosen === "never" ? null : day }),
      });
      toast.success(`${formatMoney(amount, currency)} given to ${personName}`, {
        action: { label: "Undo", onClick: () => void undo(amount) },
      });
      onClose();
    } catch (err) {
      if (err instanceof OperationCallError && err.code === "pending_approval") setWaits(true);
      else setError(errorMessage(err));
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent data-cos="dialog:credit.give">
        <DialogHeader>
          <DialogTitle>Give credit</DialogTitle>
          <DialogDescription>
            {personName} can spend it on anything here except a membership. It can't be swapped for
            cash.
          </DialogDescription>
        </DialogHeader>
        {waits ? (
          <div className="grid gap-4">
            <p className="text-sm" role="status">
              With what you gave in the last 30 days, this is over the limit in the payment
              settings. It waits in Approvals for an admin to approve it.{" "}
              <Link to="/approvals" className="font-medium underline underline-offset-4">
                Open Approvals
              </Link>
            </p>
            <DialogFooter>
              <Button onClick={onClose}>Done</Button>
            </DialogFooter>
          </div>
        ) : (
          <Form onSubmit={onSubmit} className="grid gap-4">
            <AmountField currency={currency} />
            <WhyField />
            <Field className="grid gap-2">
              <FieldLabel htmlFor="credit-runs-out">Runs out</FieldLabel>
              <Select value={runsOut} onValueChange={(v) => setChosen(v as RunsOut)}>
                <SelectTrigger id="credit-runs-out" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {runsOutChoices(months).map(([key, label]) => (
                    <SelectItem key={key} value={key}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            {runsOut === "day" && (
              <Field need="required" missing="Add the last day" className="grid gap-2">
                <FieldLabel htmlFor="credit-day">Last day they can use it</FieldLabel>
                <Input id="credit-day" name="day" type="date" min={localDay()} />
              </Field>
            )}
            <Actions error={error} busy={give.isPending} onCancel={onClose}>
              Give credit
            </Actions>
          </Form>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function TakeBackDialog({
  personId,
  personName,
  currency,
  balance,
  onClose,
}: {
  personId: string;
  personName: string;
  currency: string;
  balance: number;
  onClose: () => void;
}) {
  const takeBack = useOpMutation("credit.takeBack", { invalidates: ["credit."] });
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const form = new FormData(event.currentTarget);
    const amount = fromMajorInput(String(form.get("amount") ?? ""), currency);
    if (!amount) return setError("Enter an amount greater than zero");
    try {
      await takeBack.mutateAsync({ personId, amount, why: String(form.get("why") ?? "").trim() });
      toast.success(`${formatMoney(amount, currency)} taken back`);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent data-cos="dialog:credit.takeBack">
        <DialogHeader>
          <DialogTitle>Take credit back</DialogTitle>
          <DialogDescription>
            {personName} has {formatMoney(balance, currency)} to spend.
          </DialogDescription>
        </DialogHeader>
        <Form onSubmit={onSubmit} className="grid gap-4">
          <AmountField currency={currency} amount={balance} />
          <WhyField />
          <Actions error={error} busy={takeBack.isPending} onCancel={onClose}>
            Take back
          </Actions>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

function AmountField({ currency, amount }: { currency: string; amount?: number }) {
  return (
    <Field need="required" missing="Add an amount" className="grid gap-2">
      <FieldLabel htmlFor="credit-amount">Amount ({currency})</FieldLabel>
      <Input
        id="credit-amount"
        name="amount"
        inputMode="decimal"
        autoComplete="off"
        defaultValue={amount === undefined ? "" : toMajorInput(amount, currency)}
      />
    </Field>
  );
}

function WhyField() {
  return (
    <Field need="required" missing="Say why" className="grid gap-2">
      <FieldLabel htmlFor="credit-why">Why</FieldLabel>
      <Input id="credit-why" name="why" maxLength={500} autoComplete="off" />
      <p className="text-xs text-muted-foreground">Only your team sees this.</p>
    </Field>
  );
}

function Actions({
  error,
  busy,
  onCancel,
  children,
}: {
  error: string | null;
  busy: boolean;
  onCancel: () => void;
  children: string;
}) {
  return (
    <>
      {error && <FieldError>{error}</FieldError>}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : children}
        </Button>
      </DialogFooter>
    </>
  );
}
