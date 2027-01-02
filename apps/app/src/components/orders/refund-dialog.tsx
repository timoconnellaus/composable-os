// Ask for a refund of an order's payments (order.refund). Nothing is sent from here: each refund
// goes to the Approvals inbox, and a person with the refund permission approves it there. The
// amount is typed in major units and defaults to everything that can still be refunded.
// What a card, cash or a transfer paid can go back as credit instead, when the buyer agreed
// (order.refundAsCredit, stage 155): that happens at once. What credit or a gift card paid always
// goes back onto it. What the desk took itself (cash, a transfer, its card machine) no provider can
// send back: a person gives it back, and it is recorded here (order.recordRefund).
import { creditNameInline } from "@composable-os/client";
import { Button } from "@composable-os/ui/components/button";
import { Checkbox } from "@composable-os/ui/components/checkbox";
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
import { RadioGroup, RadioGroupItem } from "@composable-os/ui/components/radio-group";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { Textarea } from "@composable-os/ui/components/textarea";
import { Link } from "@tanstack/react-router";
import { type FormEvent, useEffect, useState } from "react";
import { formatMoney, fromMajorInput, toMajorInput } from "#/lib/money";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";
import { byHandWords, refundParts } from "./refund-parts.ts";

export function RefundDialog({
  orderId,
  currency,
  canCredit = false,
  open,
  onOpenChange,
}: {
  orderId: string;
  currency: string;
  /** The order is for a person, who could have credit instead. */
  canCredit?: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const payments = useOp("order.payments", { id: orderId }, { enabled: open });
  const refund = useOpMutation("order.refund", { invalidates: ["approval."] });
  const asCredit = useOpMutation("order.refundAsCredit", { invalidates: ["credit."] });
  const recordBack = useOpMutation("order.recordRefund");
  const [way, setWay] = useState<"back" | "credit">("back");
  const [agreed, setAgreed] = useState(false);
  const left = (methods: (method: string) => boolean) =>
    payments.data?.refundable
      .filter((p) => methods(p.method))
      .reduce((sum, p) => sum + p.refundable, 0);
  const all = left(() => true);
  const notCredit = left((method) => method !== "stored_value");
  const offersCredit = canCredit && Boolean(notCredit);
  const refundable = way === "credit" ? notCredit : all;
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [waits, setWaits] = useState(false);

  useEffect(() => {
    if (!open) return;
    setReason("");
    setError(null);
    setDone(null);
    setWaits(false);
    setWay("back");
    setAgreed(false);
  }, [open]);

  useEffect(() => {
    if (open && refundable !== undefined) setAmount(toMajorInput(refundable, currency));
  }, [open, refundable, currency]);

  const money = (minor: number) => formatMoney(minor, currency);
  const parts = refundParts(
    fromMajorInput(amount, currency) ?? 0,
    payments.data?.refundable ?? [],
    payments.data?.payments ?? [],
  );
  const byHand = way === "back" ? parts.byHand : [];
  const busy = refund.isPending || asCredit.isPending || recordBack.isPending;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const minor = fromMajorInput(amount, currency);
    if (minor === null || minor <= 0) {
      setError("Enter an amount greater than zero");
      return;
    }
    if (refundable !== undefined && minor > refundable) {
      setError(`At most ${formatMoney(refundable, currency)} can be refunded`);
      return;
    }
    if (!reason.trim()) {
      setError("Say why");
      return;
    }
    if (way === "credit" && !agreed) {
      setError("Ask them first: they have a right to their money back");
      return;
    }
    const input = {
      id: orderId,
      reason: reason.trim(),
      ...(minor === refundable ? {} : { amount: minor }),
    };
    try {
      if (way === "credit") {
        const given = await asCredit.mutateAsync({ ...input, agreed: true });
        setDone(`${formatMoney(given.amount, currency)} added to their ${creditNameInline()}.`);
        return;
      }
      const asked = parts.sent
        ? await refund.mutateAsync({
            id: orderId,
            reason: input.reason,
            ...(minor === refundable && !byHand.length ? {} : { amount: parts.sent }),
          })
        : { refunds: [], credited: 0 };
      for (const part of byHand) {
        await recordBack.mutateAsync({ id: orderId, reason: input.reason, ...part });
      }
      setWaits(asked.refunds.length > 0);
      setDone(
        [
          ...(byHand.length ? [`Recorded: you gave back ${byHandWords(byHand, money)}.`] : []),
          ...(asked.refunds.length ? ["Refund sent for approval."] : []),
          ...(asked.credited
            ? [
                `${formatMoney(asked.credited, currency)} is back on the credit or gift card that paid it.`,
              ]
            : []),
        ].join(" "),
      );
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="refund-dialog">
        <DialogHeader>
          <DialogTitle>Refund</DialogTitle>
          <DialogDescription>
            Money sent back waits in Approvals until a person with the refund permission approves
            it. What credit or a gift card paid goes back on it.
          </DialogDescription>
        </DialogHeader>
        {done !== null ? (
          <div className="grid gap-4">
            <p className="text-sm" role="status" data-testid="refund-requested">
              {done}{" "}
              {waits && (
                <Link to="/approvals" className="font-medium underline underline-offset-4">
                  Open Approvals
                </Link>
              )}
            </p>
            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>Done</Button>
            </DialogFooter>
          </div>
        ) : payments.isPending ? (
          <Skeleton className="h-32" />
        ) : refundable === 0 ? (
          <div className="grid gap-4">
            <p className="text-sm text-muted-foreground">Nothing on this order can be refunded.</p>
            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Close
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <Form onSubmit={onSubmit} className="grid gap-4">
            {offersCredit && (
              <RadioGroup
                value={way}
                onValueChange={(next) => setWay(next as "back" | "credit")}
                aria-label="How to give it back"
              >
                <FieldLabel className="min-h-11 items-center gap-3 font-normal">
                  <RadioGroupItem value="back" />
                  The way they paid
                </FieldLabel>
                <FieldLabel className="min-h-11 items-center gap-3 font-normal">
                  <RadioGroupItem value="credit" />
                  As {creditNameInline()}, to spend at once
                </FieldLabel>
              </RadioGroup>
            )}
            <Field need="required" missing="Add an amount" className="grid gap-2">
              <FieldLabel htmlFor="refund-amount">Amount ({currency})</FieldLabel>
              <Input
                id="refund-amount"
                data-testid="refund-amount"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
              {refundable !== undefined && (
                <p className="text-xs text-muted-foreground">
                  Up to {formatMoney(refundable, currency)} can be refunded.
                </p>
              )}
            </Field>
            <Field need="required" missing="Add a reason" className="grid gap-2">
              <FieldLabel htmlFor="refund-reason">Reason</FieldLabel>
              <Textarea
                id="refund-reason"
                data-testid="refund-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={500}
              />
            </Field>
            {byHand.length > 0 && (
              <p className="text-sm" data-testid="refund-by-hand">
                Give back {byHandWords(byHand, money)} yourself. This records that you did.
              </p>
            )}
            {way === "credit" && (
              <FieldLabel className="min-h-11 items-center gap-3 font-normal">
                <Checkbox checked={agreed} onCheckedChange={(on) => setAgreed(on === true)} />
                They agreed to credit instead of their money back
              </FieldLabel>
            )}
            {(error || payments.isError) && (
              <FieldError>{error ?? errorMessage(payments.error)}</FieldError>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" data-testid="refund-submit" disabled={busy}>
                {busy
                  ? "Sending…"
                  : way === "credit"
                    ? "Give as credit"
                    : byHand.length && !parts.sent
                      ? "Record the refund"
                      : "Ask for refund"}
              </Button>
            </DialogFooter>
          </Form>
        )}
      </DialogContent>
    </Dialog>
  );
}
