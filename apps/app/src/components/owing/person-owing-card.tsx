// What a person owes and what their next payment will take (stage 160, ADRs 2201 to 2203), in the
// Payments tab of their page, for staff who manage subscriptions: each amount owed, which a failed
// payment can stop being asked for; each next payment with every line on it; and an amount added to
// it or taken off before it is taken (`owing.get`, `charge.add`, `charge.remove`,
// `owing.writeOff`). Drawn as the credit card beside it is.
import { formatDay } from "@composable-os/client";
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
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { Link } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { ErrorState } from "#/components/empty-state";
import { useHoldAccess } from "#/components/people/hold-access";
import { formatMoney, fromMajorInput } from "#/lib/money";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";
import { type Debt, triedWords } from "./words";

const READS = ["owing.", "order.", "person."];

export function PersonOwingCard({
  personId,
  personName,
  readOnly = false,
}: {
  personId: string;
  personName: string;
  readOnly?: boolean;
}) {
  // The same right that manages their subscriptions.
  const { pauses: manages } = useHoldAccess();
  const owing = useOp("owing.get", { personId }, { enabled: manages, staleTime: 30_000 });
  const takeOff = useOpMutation("charge.remove", { invalidates: READS });
  const putBack = useOpMutation("charge.add", { invalidates: READS });
  const [adding, setAdding] = useState(false);
  const [stopping, setStopping] = useState<Debt | null>(null);
  if (!manages) return null;
  if (owing.isPending) return <Skeleton className="h-28" />;
  if (owing.isError) {
    return (
      <ErrorState
        title="Could not load what they owe"
        error={owing.error}
        onRetry={() => void owing.refetch()}
      />
    );
  }
  const { owed, next } = owing.data;
  return (
    <Card className="gap-3 py-4" data-cos="part:person.owing">
      <CardHeader className="px-4">
        <CardTitle className="text-sm">Owed and coming up</CardTitle>
        {!readOnly && (
          <CardAction>
            <Button
              size="sm"
              variant="outline"
              className="max-sm:h-11"
              onClick={() => setAdding(true)}
            >
              Add an amount
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="grid gap-4 px-4 text-sm">
        {!owed.length && !next.length && (
          <p className="text-muted-foreground">Nothing is owed and no payment is coming.</p>
        )}
        {owed.length > 0 && (
          <ul className="divide-y" aria-label="What they owe">
            {owed.map((debt) => (
              <li key={debt.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2">
                <span className="grid min-w-0 flex-1 gap-0.5 max-sm:basis-full">
                  <span className="font-medium break-words">
                    {debt.kind === "order" ? (
                      <Link to="/orders/$id" params={{ id: debt.id }} className="hover:underline">
                        {debt.title || "Order"}
                      </Link>
                    ) : (
                      debt.title
                    )}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {[
                      `Owed since ${formatDay(debt.since, { weekday: "short", year: false })}`,
                      triedWords(debt),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                <span className="font-medium tabular-nums max-sm:flex-1">
                  {formatMoney(debt.amount, debt.currency)}
                </span>
                {debt.kind === "payment" && !readOnly && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="max-sm:h-11"
                    onClick={() => setStopping(debt)}
                  >
                    Stop asking
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {next.map((payment) => (
          <div key={payment.subscriptionId} className="grid gap-1">
            <p className="flex justify-between gap-4 font-medium">
              <span>
                {`Next payment, ${formatDay(payment.at, { weekday: "short", year: false })}`}
              </span>
              <span className="tabular-nums">{formatMoney(payment.total, payment.currency)}</span>
            </p>
            {payment.charges.length > 0 && (
              <ul>
                {payment.plan > 0 && (
                  <li className="flex justify-between gap-4 py-1 text-muted-foreground">
                    <span className="min-w-0 break-words">{payment.title}</span>
                    <span className="tabular-nums">
                      {formatMoney(payment.plan, payment.currency)}
                    </span>
                  </li>
                )}
                {payment.charges.map((charge) => (
                  <li
                    key={charge.id ?? charge.title}
                    className="flex items-center gap-4 py-1 text-muted-foreground"
                  >
                    <span className="min-w-0 flex-1 break-words">{charge.title}</span>
                    {!readOnly && charge.id !== null && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="max-sm:h-11"
                        aria-label={`Take off ${charge.title}`}
                        disabled={takeOff.isPending}
                        onClick={() =>
                          takeOff.mutate(
                            { id: charge.id as string },
                            {
                              onSuccess: () =>
                                toast.success(`${charge.title} is taken off`, {
                                  action: {
                                    label: "Undo",
                                    onClick: () =>
                                      putBack.mutate(
                                        { personId, title: charge.title, amount: charge.amount },
                                        { onError: (error) => toast.error(errorMessage(error)) },
                                      ),
                                  },
                                }),
                              onError: (error) => toast.error(errorMessage(error)),
                            },
                          )
                        }
                      >
                        Take off
                      </Button>
                    )}
                    <span className="tabular-nums">
                      {formatMoney(charge.amount, payment.currency)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </CardContent>
      {adding && (
        <AddAmountDialog
          personId={personId}
          personName={personName}
          joins={next.length > 0}
          onClose={() => setAdding(false)}
        />
      )}
      {stopping && <StopAskingDialog debt={stopping} onClose={() => setStopping(null)} />}
    </Card>
  );
}

function AddAmountDialog({
  personId,
  personName,
  joins,
  onClose,
}: {
  personId: string;
  personName: string;
  /** They have a payment coming that it joins. */
  joins: boolean;
  onClose: () => void;
}) {
  const settings = useOp("order.settings.get", {}, { staleTime: 5 * 60_000 });
  const add = useOpMutation("charge.add", { invalidates: READS });
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const currency = settings.data?.currency ?? null;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const minor = currency ? fromMajorInput(amount, currency) : null;
    if (minor === null || minor <= 0) {
      setProblem("Enter an amount greater than zero");
      return;
    }
    try {
      const added = await add.mutateAsync({ personId, title: title.trim(), amount: minor });
      toast.success(
        added.orderId ? "They have an order to pay" : `${title.trim()} is on their next payment`,
      );
      onClose();
    } catch (error) {
      setProblem(errorMessage(error));
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add an amount</DialogTitle>
          <DialogDescription>
            {joins
              ? `Taken with ${personName}'s next payment, as its own line. They see it in their account first, and you can take it off until then.`
              : `${personName} has no payment coming, so this makes an order for them to pay.`}
          </DialogDescription>
        </DialogHeader>
        <Form className="grid gap-4" onSubmit={(event) => void onSubmit(event)}>
          <Field need="required" missing="Say what it is for" className="grid gap-2">
            <FieldLabel htmlFor="charge-title">What it is for</FieldLabel>
            <Input
              id="charge-title"
              maxLength={120}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
          </Field>
          <Field need="required" missing="Add an amount" className="grid gap-2">
            <FieldLabel htmlFor="charge-amount">
              {currency ? `Amount (${currency})` : "Amount"}
            </FieldLabel>
            <Input
              id="charge-amount"
              inputMode="decimal"
              value={amount}
              onChange={(event) => {
                setAmount(event.target.value);
                setProblem(null);
              }}
            />
          </Field>
          {problem && <FieldError>{problem}</FieldError>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={add.isPending || !settings.data}>
              {add.isPending ? "Adding…" : "Add"}
            </Button>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

function StopAskingDialog({ debt, onClose }: { debt: Debt; onClose: () => void }) {
  const stop = useOpMutation("owing.writeOff", { invalidates: READS });
  const [reason, setReason] = useState("");
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{`Stop asking for ${formatMoney(debt.amount, debt.currency)}`}</DialogTitle>
          <DialogDescription>
            They no longer owe it here, and it stops holding their bookings. The payment company may
            still try their card.
          </DialogDescription>
        </DialogHeader>
        <Form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            stop.mutate({ id: debt.id, reason: reason.trim() }, { onSuccess: onClose });
          }}
        >
          <Field need="required" missing="Say why" className="grid gap-2">
            <FieldLabel htmlFor="write-off-reason">Reason</FieldLabel>
            <Input
              id="write-off-reason"
              maxLength={300}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
          {stop.isError && <FieldError>{errorMessage(stop.error)}</FieldError>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={stop.isPending}>
              Stop asking
            </Button>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
