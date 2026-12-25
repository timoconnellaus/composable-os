// The guest's order page (stage 25; public, no sign-in): the order its link's token opens, and a
// Pay button that sends the buyer to the payment provider's own page. Coming back from there
// marks nothing paid: the page asks again every 2 seconds for up to a minute until the
// provider's confirmation has changed the order. A gift card's code can be used here first (stage
// 155): the total drops before anything is paid, and one that covers it all pays at once.

import { Alert, AlertDescription } from "@composable-os/ui/components/alert";
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@composable-os/ui/components/card";
import { Field, FieldError, FieldLabel, Form } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { pageWidthClass } from "@composable-os/ui/components/page-layout";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@composable-os/ui/components/table";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { type FormEvent, type ReactNode, useEffect, useState } from "react";
import { formatDueDay } from "../lib/format.ts";
import {
  guestOrder,
  guestPay,
  guestRemoveGiftCard,
  guestToPay,
  guestUseGiftCard,
} from "../lib/guest-api.ts";
import {
  formatMoney,
  fromMajorInput,
  ORDER_STATE_LABELS,
  ORDER_STATE_VARIANTS,
  toMajorInput,
} from "../lib/money.ts";

export const Route = createFileRoute("/order/$id")({
  validateSearch: (search: Record<string, unknown>): { token?: string } =>
    typeof search.token === "string" && search.token ? { token: search.token } : {},
  head: () => ({ meta: [{ name: "robots", content: "noindex" }] }),
  component: GuestOrderPage,
});

const POLL_MS = 2_000;
const POLL_FOR_MS = 60_000;

/** Set just before the buyer leaves for the provider: when, and the state the order was in. */
interface PayingMark {
  at: number;
  state: string;
}

const markKey = (id: string) => `cos-order-paying:${id}`;

function readMark(id: string): PayingMark | null {
  try {
    const raw = sessionStorage.getItem(markKey(id));
    const mark = raw ? (JSON.parse(raw) as PayingMark) : null;
    return mark && Date.now() - mark.at < POLL_FOR_MS * 5 ? mark : null;
  } catch {
    return null;
  }
}

function writeMark(id: string, mark: PayingMark | null) {
  try {
    if (mark) sessionStorage.setItem(markKey(id), JSON.stringify(mark));
    else sessionStorage.removeItem(markKey(id));
  } catch {
    // No storage: the page still works, it just does not wait for the provider.
  }
}

function GuestOrderPage() {
  const { id } = Route.useParams();
  const { token } = Route.useSearch();
  // Read after hydration: sessionStorage is the browser's.
  const [mark, setMark] = useState<PayingMark | null>(null);
  const [pollStarted] = useState(() => Date.now());
  const [gaveUp, setGaveUp] = useState(false);
  useEffect(() => setMark(readMark(id)), [id]);
  useEffect(() => {
    if (!mark) return;
    const timer = setTimeout(() => setGaveUp(true), POLL_FOR_MS - (Date.now() - pollStarted));
    return () => clearTimeout(timer);
  }, [mark, pollStarted]);

  const order = useQuery({
    queryKey: ["guestOrder", id, token],
    enabled: Boolean(token),
    queryFn: () => guestOrder({ data: { id, token: token ?? "" } }),
    retry: false,
    refetchInterval: (query) => {
      const result = query.state.data;
      if (!mark || gaveUp || !result?.ok || result.data.state !== mark.state) return false;
      return Date.now() - pollStarted < POLL_FOR_MS ? POLL_MS : false;
    },
  });

  const result = order.data;
  const sameState = mark !== null && result?.ok === true && result.data.state === mark.state;
  const waiting = sameState && !gaveUp;

  // The provider's confirmation changed the order: stop waiting for it.
  useEffect(() => {
    if (mark && result?.ok && result.data.state !== mark.state) {
      writeMark(id, null);
      setMark(null);
    }
  }, [id, mark, result]);

  return (
    <div className="flex min-h-svh justify-center px-4 py-8 sm:items-center sm:p-6">
      <div className={pageWidthClass("narrow")}>
        {!token || (result && !result.ok && result.error.code === "not_found") ? (
          <Shell title="Your order">
            <Alert data-testid="guest-invalid">
              <AlertDescription>This link is not valid or has expired.</AlertDescription>
            </Alert>
          </Shell>
        ) : order.isPending ? (
          <Shell title="Your order">
            <Skeleton className="h-40" />
          </Shell>
        ) : order.isError || !result ? (
          <Shell title="Your order">
            <FieldError>Could not load your order. Try again in a moment.</FieldError>
          </Shell>
        ) : !result.ok ? (
          <Shell title="Your order">
            <FieldError>{result.error.message}</FieldError>
          </Shell>
        ) : (
          <OrderView
            order={result.data}
            token={token}
            waiting={waiting}
            notYet={sameState && gaveUp}
            onLeaving={(state) => writeMark(id, { at: Date.now(), state })}
          />
        )}
      </div>
    </div>
  );
}

function Shell({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

type GuestOrder = Extract<Awaited<ReturnType<typeof guestOrder>>, { ok: true }>["data"];

function OrderView({
  order,
  token,
  waiting,
  notYet,
  onLeaving,
}: {
  order: GuestOrder;
  token: string;
  waiting: boolean;
  notYet: boolean;
  onLeaving: (state: string) => void;
}) {
  const money = (amount: number) => formatMoney(amount, order.currency);
  const payable = order.state === "pending" || order.state === "part_paid";

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          Your order
          <Badge
            variant={ORDER_STATE_VARIANTS[order.state]}
            data-testid="guest-order-state"
            data-state={order.state}
          >
            {ORDER_STATE_LABELS[order.state]}
          </Badge>
        </CardTitle>
        <CardDescription className="break-all font-mono text-xs">{order.id}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5">
        <Table aria-label="What you ordered">
          <TableHeader>
            <TableRow>
              <TableHead>Item</TableHead>
              <TableHead className="text-right">Quantity</TableHead>
              <TableHead className="text-right">Total</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {order.lines.map((line) => (
              <TableRow key={line.id}>
                <TableCell>{line.title}</TableCell>
                <TableCell className="text-right tabular-nums">{line.quantity}</TableCell>
                <TableCell className="text-right tabular-nums">{money(line.total)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        <dl className="grid gap-1 text-sm">
          <Amount label="Total">{money(order.total)}</Amount>
          <Amount label="Paid">{money(order.paid)}</Amount>
          <Amount label="Balance">{money(order.balance)}</Amount>
          {order.refunded > 0 && <Amount label="Refunded">{money(order.refunded)}</Amount>}
          {order.state === "part_paid" && order.balanceDueAt && (
            <Amount label="Balance due">
              {/* A whole-day deadline is stored as the day's end in UTC: its UTC day is the day. */}
              {formatDueDay(order.balanceDueAt)}
            </Amount>
          )}
        </dl>

        {waiting ? (
          <p
            className="rounded-md border bg-muted/50 px-3 py-2 text-sm"
            role="status"
            data-testid="guest-waiting"
          >
            Waiting for the payment provider to confirm. This page updates by itself.
          </p>
        ) : payable ? (
          <>
            {notYet && (
              <p className="rounded-md border bg-muted/50 px-3 py-2 text-sm" role="status">
                The payment provider has not confirmed a payment yet. If you paid, open this link
                again in a few minutes to see it.
              </p>
            )}
            <PayForm order={order} token={token} onLeaving={onLeaving} />
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}

function Amount({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="tabular-nums">{children}</dd>
    </div>
  );
}

function PayForm({
  order,
  token,
  onLeaving,
}: {
  order: GuestOrder;
  token: string;
  onLeaving: (state: string) => void;
}) {
  const part = order.state === "part_paid";
  const [amount, setAmount] = useState(() => toMajorInput(order.balance, order.currency));
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // Until React hydrates, a click would submit the form natively; keep it disabled until then.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const client = useQueryClient();
  const toPay = useQuery({
    queryKey: ["guestToPay", order.id, token],
    queryFn: () => guestToPay({ data: { id: order.id, token } }),
    enabled: order.state === "pending",
    retry: false,
  });
  // Without an answer the page works as before: the host still says what is charged.
  const left = toPay.data?.ok ? toPay.data.data : null;
  const money = (minor: number) => formatMoney(minor, order.currency);
  const again = () => client.invalidateQueries({ queryKey: ["guestToPay", order.id] });

  async function onTakeOff() {
    setError(null);
    setPending(true);
    try {
      const result = await guestRemoveGiftCard({ data: { id: order.id, token } });
      if (!result.ok) setError(result.error.message);
      await again();
    } catch {
      setError("Could not take the gift card off. Try again in a moment.");
    } finally {
      setPending(false);
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    let minor: number | undefined;
    if (part) {
      const parsed = fromMajorInput(amount, order.currency);
      if (parsed === null || parsed <= 0) {
        setError("Enter an amount greater than zero");
        return;
      }
      minor = parsed;
    }
    setPending(true);
    try {
      const result = await guestPay({
        data: { id: order.id, token, ...(minor !== undefined ? { amount: minor } : {}) },
      });
      if (!result.ok) {
        setError(result.error.message);
        setPending(false);
        return;
      }
      // A gift card covered it all: it is paid, and there is no payment page to come back from.
      if (result.data.amount === 0) {
        await client.invalidateQueries({ queryKey: ["guestOrder", order.id] });
        setPending(false);
        return;
      }
      onLeaving(order.state);
      window.location.href = result.data.url;
    } catch {
      setError("Could not reach the payment provider. Try again in a moment.");
      setPending(false);
    }
  }

  return (
    <div className="grid gap-3">
      {left && left.giftCard > 0 && (
        <div className="grid gap-1 text-sm" data-cos="part:order.giftCard" aria-live="polite">
          <dl className="grid gap-1">
            <Amount label="Gift card">−{money(left.giftCard)}</Amount>
            <Amount label="Left to pay">{money(left.card)}</Amount>
          </dl>
          <Button
            type="button"
            variant="link"
            className="min-h-11 justify-self-start p-0"
            disabled={pending}
            onClick={() => void onTakeOff()}
          >
            Take the gift card off
          </Button>
        </div>
      )}
      {left?.takesGiftCard && left.card > 0 && (
        <GiftCardCode order={order} token={token} another={left.giftCard > 0} onUsed={again} />
      )}
      <Form onSubmit={onSubmit} className="grid gap-3">
        {part && (
          <Field need="required" missing="Add an amount to pay" className="grid gap-2">
            <FieldLabel htmlFor="guest-amount">Amount to pay ({order.currency})</FieldLabel>
            <Input
              id="guest-amount"
              data-testid="guest-amount"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </Field>
        )}
        {error && <FieldError>{error}</FieldError>}
        <Button type="submit" data-testid="guest-pay" disabled={!hydrated || pending}>
          {pending
            ? left?.card === 0
              ? "Paying…"
              : "Opening the payment page…"
            : left?.giftCard
              ? left.card === 0
                ? "Pay with the gift card"
                : `Pay ${money(left.card)}`
              : "Pay"}
        </Button>
        {left?.card !== 0 && (
          <p className="text-xs text-muted-foreground">
            You pay on the payment provider's own page, then come back here.
          </p>
        )}
      </Form>
    </div>
  );
}

/** "+ Use a gift card", which opens the box for its code. */
function GiftCardCode({
  order,
  token,
  another,
  onUsed,
}: {
  order: GuestOrder;
  token: string;
  /** There is one on the order already. */
  another: boolean;
  onUsed: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const code = String(new FormData(event.currentTarget).get("code") ?? "").trim();
    setPending(true);
    try {
      const result = await guestUseGiftCard({ data: { id: order.id, token, code } });
      if (result.ok) {
        setOpen(false);
        await onUsed();
      } else setError(result.error.message);
    } catch {
      setError("Could not check the code. Try again in a moment.");
    } finally {
      setPending(false);
    }
  }

  if (!open) {
    return (
      <Button
        type="button"
        variant="link"
        className="min-h-11 justify-self-start p-0"
        onClick={() => setOpen(true)}
      >
        {another ? "+ Use another gift card" : "+ Use a gift card"}
      </Button>
    );
  }
  return (
    <Form onSubmit={onSubmit} className="grid gap-2">
      <Field need="required" missing="Add the code from the email" className="grid gap-2">
        <FieldLabel htmlFor="guest-gift-code">Gift card code</FieldLabel>
        <div className="flex flex-wrap gap-2">
          <Input
            id="guest-gift-code"
            name="code"
            className="min-w-0 flex-1"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={60}
          />
          <Button type="submit" variant="outline" disabled={pending}>
            {pending ? "Checking…" : "Use it"}
          </Button>
        </div>
      </Field>
      {error && <FieldError>{error}</FieldError>}
    </Form>
  );
}
