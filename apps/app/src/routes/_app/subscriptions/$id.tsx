// One subscription (stage 32a): its plan and price as agreed, its state, trial, period and end,
// who pays and who holds it, and the paid order of each period. Staff with subscriptions:manage
// end it after the notice, when its contract ends, on a day they choose or now, with a reason, and
// answer somebody who asked to leave (leaving.tsx, stage 161), or keep it going; each asks the payment
// provider, and the state changes only once the provider confirms (the host refuses the rest).
// A period's refund is the order's own (order.refund, through approval).
// Stage 32b (ADRs 0530, 0531): staff move it to another plan (an upgrade now, prorated; a downgrade
// from the next period: the host decides which), pause it for a set time within the plan's
// bounds, or end a pause; each asks the provider, and shows once the provider confirms.
// Stage 44 step 7 (ADR 0647): whether a new member may still cool off (the host says, with the
// last day), and a cooling off asked for: staff end it for them (subscriptions:manage, a person),
// and ask the provider again when its answer was lost or refused. Its refunds wait in Approvals.
import { formatDay } from "@composable-os/client";
import type { CoreInput, CoreOutput } from "@composable-os/core";
import { Button } from "@composable-os/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@composable-os/ui/components/card";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@composable-os/ui/components/table";
import { createFileRoute, Link } from "@tanstack/react-router";
import { type FormEvent, type ReactNode, useState } from "react";
import { toast } from "sonner";
import { ErrorState } from "#/components/empty-state";
import { PageLayout } from "#/components/layout/page-layout";
import { OrderStateBadge } from "#/components/orders/order-state-badge";
import {
  EndSubscriptionDialog,
  LeavingCard,
  useLeavingOf,
} from "#/components/subscriptions/leaving";
import {
  notStarted,
  SubscriptionStateBadge,
} from "#/components/subscriptions/subscription-state-badge";
import { formatDate, formatDateTime } from "#/lib/format";
import { formatMoney, paidEvery } from "#/lib/money";
import { opensWith, read } from "#/lib/page-reads";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

export const Route = createFileRoute("/_app/subscriptions/$id")({
  staticData: { pageWidth: "standard", skeleton: "record" },
  loader: (page) =>
    opensWith(page, [
      async (client) => {
        const { state } = await read("subscription.get", { id: page.params.id })(client);
        if (!FINAL.has(state))
          await read("subscription.leaving", { ids: [page.params.id] })(client);
      },
      read("subscription.coolingOff", { ids: [page.params.id] }),
      read("order.list", periodOrders(page.params.id)),
    ]),
  component: SubscriptionPage,
});

/** The orders of a subscription's paid periods, newest first. */
const periodOrders = (subscriptionId: string): CoreInput<"order.list"> => ({
  filter: { field: "subscriptionId", op: "eq", value: subscriptionId },
  sort: { field: "createdAt", direction: "desc" },
  limit: 50,
});

type SubscriptionData = CoreOutput<"subscription.get">;

const RUNNING = new Set(["trialing", "active", "past_due"]);
const FINAL = new Set(["ended", "expired"]);

function SubscriptionPage() {
  const { id } = Route.useParams();
  const sub = useOp("subscription.get", { id });
  const back = { to: "/subscriptions", label: "Subscriptions" } as const;
  if (sub.isPending) {
    return (
      <PageLayout title="Subscription" back={back}>
        <Skeleton className="h-40" aria-busy="true" />
      </PageLayout>
    );
  }
  if (sub.isError) {
    return (
      <PageLayout title="Subscription" back={back}>
        <ErrorState
          title="Could not load this subscription"
          error={sub.error}
          onRetry={() => void sub.refetch()}
        />
      </PageLayout>
    );
  }
  const s = sub.data;
  return (
    <PageLayout
      title={s.planTitle}
      titleAddon={<SubscriptionStateBadge subscription={s} testId="subscription-state" />}
      back={back}
      actions={<SubscriptionActions subscription={s} />}
    >
      <div className="grid gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Subscription {s.id}</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-2 text-sm">
              <Detail label="Price">
                {`${formatMoney(s.amount, s.currency)} ${paidEvery(s.interval, s.intervalCount)}${s.taxed ? ", tax included" : ""}`}
              </Detail>
              {s.committedUntil && (
                <Detail label="Contract to">{formatDate(s.committedUntil)}</Detail>
              )}
              {s.movesAt && s.movesTo && (
                <Detail label="Then">
                  {`${formatMoney(s.movesTo.amount, s.currency)} ${paidEvery(s.movesTo.interval, s.movesTo.intervalCount)} from ${formatDate(s.movesAt)}, as agreed at joining`}
                </Detail>
              )}
              <Detail label="Payer">
                <PersonLink id={s.payerPersonId ?? null} fallback={s.email ?? ""} />
              </Detail>
              <Detail label="Holder">
                <PersonLink id={s.holderPersonId} fallback="" />
              </Detail>
              {s.trialEnd && <Detail label="Trial ends">{formatDateTime(s.trialEnd)}</Detail>}
              {notStarted(s) ? (
                <Detail label="First payment">
                  No day yet. It starts once their hold is lifted.
                </Detail>
              ) : (
                <Detail label="Period">
                  {`${formatDate(s.currentPeriodStart)} to ${formatDate(s.currentPeriodEnd)}`}
                </Detail>
              )}
              {s.cancelAtPeriodEnd && (
                <Detail label="Ends">
                  {`When this period does (${formatDateTime(s.currentPeriodEnd)})`}
                </Detail>
              )}
              {s.cancelAt && <Detail label="Ends on">{formatDateTime(s.cancelAt)}</Detail>}
              {s.failingSince && (
                <Detail label="Failing since">{formatDateTime(s.failingSince)}</Detail>
              )}
              {s.endedAt && (
                <Detail label="Ended">
                  {`${formatDateTime(s.endedAt)}${s.endReason ? ` (${s.endReason})` : ""}`}
                </Detail>
              )}
              {s.change && <Detail label="Change">{changeText(s)}</Detail>}
              <Detail label="Started">{formatDateTime(s.createdAt)}</Detail>
            </dl>
          </CardContent>
        </Card>
        <LeavingCard subscription={s} />
        <CoolingOff subscription={s} />
        <PeriodOrders subscriptionId={s.id} />
      </div>
    </PageLayout>
  );
}

/** The plan change or pause the host shows on the subscription, in words. */
function changeText(s: SubscriptionData): string {
  const c = s.change;
  if (!c) return "";
  // What the provider answered, when it is not a plain yes (review of 32b): staff see it and act.
  const answer =
    c.callOutcome === "unknown"
      ? " The payment provider's answer was lost: its next event decides, or withdraw it."
      : c.callOutcome === "pending"
        ? " Waiting for approval."
        : "";
  if (c.kind === "pause") {
    const ending =
      c.endOutcome === "refused"
        ? " Ending it early was refused by the payment provider: try again."
        : c.endOutcome === "unknown"
          ? " Ending it early did not finish (the provider's answer was lost): try again."
          : "";
    return c.state === "applied"
      ? `Paused until ${formatDateTime(c.pauseUntil)}.${ending}`
      : `Pause asked: from ${c.pauseFrom ? formatDateTime(c.pauseFrom) : "now"} until ${formatDateTime(c.pauseUntil)}.${answer}${ending}`;
  }
  const price = `${formatMoney(c.toAmount ?? 0, s.currency)} ${paidEvery(c.toInterval ?? s.interval, c.toIntervalCount ?? s.intervalCount)}`;
  if (c.kind === "move") {
    return `The payment provider was asked to charge ${price} from ${formatDateTime(c.effectiveAt)}, as agreed at joining.${answer}`;
  }
  const to = `${c.toPlanTitle} (${price})`;
  // A withdraw whose undo at the provider did not finish keeps the change open (second review).
  const withdrawing =
    c.endOutcome === "refused"
      ? " Withdrawing it was refused by the payment provider: try again."
      : c.endOutcome === "unknown"
        ? " Withdrawing it did not finish (the provider's answer was lost): try again."
        : "";
  if (c.state === "lapsed")
    return `The change to ${to} was never shown by the provider, so it did not happen`;
  if (c.kind === "upgrade") {
    return c.actionUrl
      ? `Upgrading to ${to}: the payer must confirm its charge on the provider's page.${answer}${withdrawing}`
      : `Upgrading to ${to}, once its prorated charge is paid.${answer}${withdrawing}`;
  }
  return `Changes to ${to} on ${formatDateTime(c.effectiveAt)}.${answer}${withdrawing}`;
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 sm:justify-start">
      <dt className="text-muted-foreground sm:w-28 sm:shrink-0">{label}</dt>
      <dd className="min-w-0 break-words text-right sm:text-left">{children}</dd>
    </div>
  );
}

function PersonLink({ id, fallback }: { id: string | null; fallback: string }) {
  if (!id) return <>{fallback}</>;
  return (
    <Link to="/people/$id" params={{ id }} className="hover:underline">
      {fallback || id}
    </Link>
  );
}

function PeriodOrders({ subscriptionId }: { subscriptionId: string }) {
  const orders = useOp("order.list", periodOrders(subscriptionId));
  return (
    <Card>
      <CardHeader>
        <CardTitle>Paid periods</CardTitle>
      </CardHeader>
      <CardContent>
        {orders.isPending ? (
          <Skeleton className="h-10" />
        ) : orders.isError ? (
          <FieldError>{errorMessage(orders.error)}</FieldError>
        ) : !orders.data.items.length ? (
          <p className="text-sm text-muted-foreground" data-testid="subscription-orders">
            No period has been paid yet.
          </p>
        ) : (
          <Table aria-label="Paid periods" data-testid="subscription-orders">
            <TableHeader>
              <TableRow>
                <TableHead>Order</TableHead>
                <TableHead>State</TableHead>
                <TableHead className="text-right">Paid</TableHead>
                <TableHead>Created</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orders.data.items.map((o) => (
                <TableRow key={o.id}>
                  <TableCell>
                    <Link
                      to="/orders/$id"
                      params={{ id: o.id }}
                      className="font-mono text-xs hover:underline"
                    >
                      {o.id}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <OrderStateBadge state={o.state} />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatMoney(o.paid, o.currency)}
                  </TableCell>
                  <TableCell>{formatDate(o.createdAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

const NOT_OFFERED_WORDS: Record<string, string> = {
  off: "The business has no cooling-off period set.",
  continuation: "Not a new member's: it was not started here as a new membership.",
  ended: "It has ended.",
  window_passed: "Its cooling-off period has passed.",
  used: "This member has cooled off before: it is once per member.",
  nothing_paid: "Nothing has been paid on it yet (a free trial): an ordinary cancel ends it.",
};

/** A day `YYYY-MM-DD` in the business's zone, as the host gave it, never shifted. */
function localDay(date: string | null): string {
  return formatDay(date) || (date ?? "");
}

function CoolingOff({ subscription: s }: { subscription: SubscriptionData }) {
  const status = useOp("subscription.coolingOff", { ids: [s.id] });
  const coolOff = useOpMutation("subscription.coolOff");
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const c = status.data?.items[0];
  // A plan with no cooling off says nothing here.
  if (!c || (c.why === "not_covered" && !c.coolOff)) return null;
  async function onCoolOff() {
    setError(null);
    try {
      const out = await coolOff.mutateAsync({ id: s.id });
      setConfirming(false);
      if (out.asked === "unknown") {
        toast.warning(
          "Asked the payment provider to end it; its answer was lost. Ask again if it does not end",
        );
      } else if (out.asked === "pending") {
        toast.success("Ending it waits for approval at the payments gatekeeper");
      } else if (out.state === "lapsed") {
        toast.success(
          "Asked the payment provider to end it now; the cooling off is finished once it ends",
        );
      } else {
        toast.success(
          "Asked the payment provider to end it now; the refunds are owed once it ends",
        );
      }
    } catch (err) {
      setConfirming(false);
      setError(errorMessage(err));
    }
  }
  const own = c.coolOff;
  // The host says whether staff may ask again (after the period too, for an ask made in it).
  const again = own?.askAgain === true;
  const words = own
    ? own.state === "lapsed"
      ? own.lapsedBecause === "used"
        ? "Asked in its cooling-off period, but the member had already cooled off another membership: this one did not count, and nothing is owed as cooled off."
        : own.finishing === "stuck"
          ? "Its cooling off lapsed, and finishing it could not be done: the payment provider has not ended the membership (it refused, the cancel was turned down, or no end was confirmed). Finish it again: once the provider confirms the end, the cooling off is finished and what was paid in the period is owed. Ending the membership as usual does not finish it."
          : own.finishing === "pending"
            ? "Its cooling off lapsed, and finishing it waits for approval at the payments gatekeeper: once the payment provider ends the membership, what was paid in the period is owed."
            : own.finishing
              ? "Its cooling off lapsed, and staff asked to finish it: the payment provider is asked to end the membership. Once it confirms the end, what was paid in the period is owed and the bookings ahead are cancelled."
              : "Its cooling off lapsed (it did not end the membership by its deadline): nothing is owed as cooled off yet, and the membership can be cancelled as usual. To refund what was paid in the period, finish the cooling off here (it then counts as the member's one); do not refund it by hand from the orders."
      : own.state === "ended"
        ? `${own.finished ? "Finished by staff" : "Ended in its cooling-off period"}${own.endedAt ? ` on ${formatDateTime(own.endedAt)}` : ""}. ` +
          (own.refunds === "refunded"
            ? `Refunded ${formatMoney(own.refunded, c.currency)}.`
            : own.refunds === "held"
              ? `A refund of ${formatMoney(own.paid - own.refunded, c.currency)} is owed and was not approved or could not be asked: refund it from the orders below.`
              : `A full refund of ${formatMoney(own.paid - own.refunded, c.currency)} is owed: each period's refund waits in Approvals.`)
        : `Asked ${own.askedBy === "staff" ? "by staff" : "by the payer"} on ${formatDateTime(own.askedAt)}; open until ${formatDateTime(own.deadline)}, when it lapses if the membership has not ended. ` +
          (own.asked === "refused"
            ? "The payment provider refused: ask again."
            : own.asked === "pending"
              ? own.waiting
                ? "Ending it waits for approval at the payments gatekeeper: approve or turn it down there."
                : "Ending it waits at the payments gatekeeper."
              : own.asked === "sent"
                ? "Waiting for the payment provider to confirm."
                : "The payment provider's answer was lost: the host asks again; you may too.")
    : c.offered
      ? `A new member's cooling-off period of ${c.days} days runs to the end of ${localDay(c.until)}. Ending it now owes a full refund of ${formatMoney(c.refund, c.currency)}, each period's refund approved in Approvals.`
      : (NOT_OFFERED_WORDS[c.why ?? ""] ?? "Not in its cooling-off period.");
  return (
    <Card>
      <CardHeader>
        <CardTitle>Cooling off</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3 text-sm">
        <p data-testid="subscription-cooling-off">{words}</p>
        {error && <FieldError>{error}</FieldError>}
        {(c.offered || again) && (
          <div>
            <Button size="sm" variant="outline" onClick={() => setConfirming(true)}>
              {own?.state === "lapsed"
                ? "Finish the cooling off"
                : again
                  ? "Ask the payment provider again"
                  : "End it with a full refund"}
            </Button>
          </div>
        )}
        <Dialog open={confirming} onOpenChange={(o) => !o && setConfirming(false)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>End it in its cooling-off period?</DialogTitle>
              <DialogDescription>
                {`The payment provider ends it now. Then a full refund of every paid period (${formatMoney(c.refund, c.currency)} so far) is owed, each waiting in Approvals for someone who may refund.`}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setConfirming(false)}>
                Keep it
              </Button>
              <Button type="button" disabled={coolOff.isPending} onClick={() => void onCoolOff()}>
                End it with a full refund
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}

type Asking = "end" | "now" | null;
type Changing = "plan" | "pause" | null;

function SubscriptionActions({ subscription: s }: { subscription: SubscriptionData }) {
  const cancel = useOpMutation("subscription.cancel");
  const resume = useOpMutation("subscription.resume");
  const unpause = useOpMutation("subscription.unpause");
  const withdraw = useOpMutation("subscription.change.withdraw");
  const [asking, setAsking] = useState<Asking>(null);
  const [changing, setChanging] = useState<Changing>(null);
  const [error, setError] = useState<string | null>(null);
  const { item } = useLeavingOf(s.id, FINAL.has(s.state));
  const leaving = item?.leaving?.state === "leaving" && item.leaving.how !== "stops";
  const ending = s.cancelAtPeriodEnd || s.cancelAt !== null || leaving;
  const open = s.change && (s.change.state === "requested" || s.change.state === "waiting");
  const pausing = s.state === "paused" || s.change?.kind === "pause";

  async function onUnpause() {
    setError(null);
    try {
      const out = await unpause.mutateAsync({ id: s.id, reason: "Ended early by staff" });
      const paused = s.state === "paused";
      if (out.asked === "unknown") {
        toast.warning(
          paused
            ? "Asked the payment provider to end the pause; its answer was lost. Ask again if it stays paused"
            : "Asked the payment provider to withdraw the pause; its answer was lost. Ask again if it still shows here",
        );
      } else if (out.asked === "pending") {
        toast.success(
          paused
            ? "Ending the pause waits for approval at the payments gatekeeper"
            : "Withdrawing the pause waits for approval at the payments gatekeeper",
        );
      } else {
        toast.success(
          paused
            ? "Asked the payment provider to end the pause"
            : "Asked the payment provider to withdraw the pause",
        );
      }
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onResume() {
    setError(null);
    try {
      const out = await resume.mutateAsync({ id: s.id });
      if (out.asked === "unknown") {
        toast.warning(
          "Asked the payment provider to keep it going; its answer was lost. Ask again if it still says it ends",
        );
      } else if (out.asked === "pending") {
        toast.success("Keeping it going waits for approval at the payments gatekeeper");
      } else {
        toast.success("Asked the payment provider to keep it going");
      }
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  if (FINAL.has(s.state)) return null;
  return (
    <>
      {error && <FieldError className="w-full sm:w-auto">{error}</FieldError>}
      {(s.cancelAtPeriodEnd || leaving) && RUNNING.has(s.state) && (
        <Button size="sm" onClick={() => void onResume()} disabled={resume.isPending}>
          Keep it going
        </Button>
      )}
      {s.state === "active" && !ending && !open && (
        <>
          <Button size="sm" variant="outline" onClick={() => setChanging("plan")}>
            Change plan
          </Button>
          <Button size="sm" variant="outline" onClick={() => setChanging("pause")}>
            Pause
          </Button>
        </>
      )}
      {open && s.change?.kind !== "pause" && (
        <Button
          size="sm"
          variant="outline"
          disabled={withdraw.isPending}
          onClick={() => {
            setError(null);
            withdraw
              .mutateAsync({ id: s.id, reason: "Withdrawn by staff" })
              .then((out) =>
                out.asked === "sent" || out.asked === "not_needed"
                  ? toast.success("The change is withdrawn")
                  : out.asked === "pending"
                    ? toast.success(
                        "Withdrawing the change waits for approval at the payments gatekeeper",
                      )
                    : toast.warning(
                        "Asked the payment provider to undo it; its answer was lost. It shows here until it is undone: try again",
                      ),
              )
              .catch((err: unknown) => setError(errorMessage(err)));
          }}
        >
          Withdraw the change
        </Button>
      )}
      {pausing && (
        <Button
          size="sm"
          variant="outline"
          onClick={() => void onUnpause()}
          disabled={unpause.isPending}
        >
          {s.state === "paused" ? "End the pause now" : "Withdraw the pause"}
        </Button>
      )}
      {(RUNNING.has(s.state) || s.state === "paused") && !ending && !item?.leaving && (
        <Button size="sm" variant="outline" onClick={() => setAsking("end")}>
          End it
        </Button>
      )}
      <ChangePlanDialog
        subscription={s}
        open={changing === "plan"}
        onDone={() => setChanging(null)}
      />
      <PauseDialog subscription={s} open={changing === "pause"} onDone={() => setChanging(null)} />
      <Button size="sm" variant="outline" onClick={() => setAsking("now")}>
        End now
      </Button>
      <EndSubscriptionDialog
        subscription={s}
        open={asking === "end"}
        onDone={() => setAsking(null)}
      />
      <EndNowDialog
        open={asking === "now"}
        onDone={() => setAsking(null)}
        pending={cancel.isPending}
        onCancel={async (reason) => {
          const out = await cancel.mutateAsync({ id: s.id, reason, now: true });
          if (out.asked === "pending") {
            toast.success("Ending it waits for approval at the payments gatekeeper");
          } else if (out.asked === "unknown") {
            toast.warning(
              "Asked the payment provider to end it; its answer was lost. Ask again if it does not end",
            );
          } else {
            toast.success("Asked the payment provider to end it now");
          }
        }}
      />
    </>
  );
}

function EndNowDialog({
  open,
  onDone,
  onCancel,
  pending,
}: {
  open: boolean;
  onDone: () => void;
  onCancel: (reason: string) => Promise<void>;
  pending: boolean;
}) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      await onCancel(reason.trim());
      setReason("");
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    }
  }
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onDone()}>
      <DialogContent>
        <Form onSubmit={(e) => void onSubmit(e)} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>End it now?</DialogTitle>
            <DialogDescription>
              Nothing more is charged, no leaving fee either, and what it gives stops once the
              payment provider confirms. Nothing is refunded: refund a period from its order.
            </DialogDescription>
          </DialogHeader>
          <Field need="required" missing="Add a reason" className="grid gap-2">
            <FieldLabel htmlFor="subscription-cancel-reason">Reason</FieldLabel>
            <Input
              id="subscription-cancel-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={500}
            />
          </Field>
          {error && <FieldError>{error}</FieldError>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onDone}>
              Keep it
            </Button>
            <Button type="submit" disabled={pending}>
              End now
            </Button>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

function ChangePlanDialog({
  subscription: s,
  open,
  onDone,
}: {
  subscription: SubscriptionData;
  open: boolean;
  onDone: () => void;
}) {
  const plans = useOp(
    "record.list",
    { object: s.planObject, limit: 100 },
    { enabled: open, staleTime: 30_000 },
  );
  const change = useOpMutation("subscription.change");
  const [planId, setPlanId] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      const asked = await change.mutateAsync({ id: s.id, planId, reason: reason.trim() });
      toast.success(
        asked.kind === "upgrade"
          ? "Asked the payment provider: it charges the rest of the period now"
          : `It changes when this period ends, on ${formatDate(asked.effectiveAt)}`,
      );
      setPlanId("");
      setReason("");
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    }
  }
  const options = (plans.data?.items ?? []).filter((p) => p.id !== s.planId);
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onDone()}>
      <DialogContent>
        <Form onSubmit={(e) => void onSubmit(e)} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Change plan?</DialogTitle>
            <DialogDescription>
              A dearer plan starts now: the payment provider charges the rest of this period at
              once, and the new plan applies only once that is paid. A cheaper one starts when this
              period ends, with nothing refunded.
            </DialogDescription>
          </DialogHeader>
          <Field need="required" missing="Choose a plan" className="grid gap-2">
            <FieldLabel htmlFor="subscription-change-plan">New plan</FieldLabel>
            <Select value={planId} onValueChange={setPlanId}>
              <SelectTrigger id="subscription-change-plan" className="w-full">
                <SelectValue placeholder="Choose a plan" />
              </SelectTrigger>
              <SelectContent>
                {options.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.title ?? p.id}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field need="required" missing="Add a reason" className="grid gap-2">
            <FieldLabel htmlFor="subscription-change-reason">Reason</FieldLabel>
            <Input
              id="subscription-change-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={500}
            />
          </Field>
          {error && <FieldError>{error}</FieldError>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onDone}>
              Keep this plan
            </Button>
            <Button type="submit" disabled={change.isPending}>
              Change plan
            </Button>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

function PauseDialog({
  subscription: s,
  open,
  onDone,
}: {
  subscription: SubscriptionData;
  open: boolean;
  onDone: () => void;
}) {
  const pause = useOpMutation("subscription.pause");
  const [from, setFrom] = useState("");
  const [until, setUntil] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      await pause.mutateAsync({
        id: s.id,
        ...(from ? { from: new Date(`${from}T00:00:00`).toISOString() } : {}),
        until: new Date(`${until}T00:00:00`).toISOString(),
        reason: reason.trim(),
      });
      toast.success("Asked the payment provider to pause it");
      setFrom("");
      setUntil("");
      setReason("");
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    }
  }
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onDone()}>
      <DialogContent>
        <Form onSubmit={(e) => void onSubmit(e)} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Pause this subscription?</DialogTitle>
            <DialogDescription>
              Nothing is charged and what it gives stops while it is paused. On the end date the
              payment provider resumes it and charges a new period, less the unused part of this
              one. The plan sets the shortest and longest pause.
            </DialogDescription>
          </DialogHeader>
          <Field need="optional" className="grid gap-2">
            <FieldLabel htmlFor="subscription-pause-from">From (now, if left empty)</FieldLabel>
            <Input
              id="subscription-pause-from"
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </Field>
          <Field need="required" missing="Add the date the pause ends" className="grid gap-2">
            <FieldLabel htmlFor="subscription-pause-until">Until</FieldLabel>
            <Input
              id="subscription-pause-until"
              type="date"
              value={until}
              onChange={(e) => setUntil(e.target.value)}
            />
          </Field>
          <Field need="required" missing="Add a reason" className="grid gap-2">
            <FieldLabel htmlFor="subscription-pause-reason">Reason</FieldLabel>
            <Input
              id="subscription-pause-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={500}
            />
          </Field>
          {error && <FieldError>{error}</FieldError>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onDone}>
              Keep it running
            </Button>
            <Button type="submit" disabled={pause.isPending}>
              Pause
            </Button>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
