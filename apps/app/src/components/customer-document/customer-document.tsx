// The parts the customer's quote page and invoice page share (stage 35 step 8, ADR 1640): the
// frame of a public page, the document drawn as paper, the card that pays an invoice, and the
// wait for the payment provider after the customer comes back. Public, no sign-in: everything
// shown is what `quote.view` and `invoice.view` answered for the link's token.

import { Alert, AlertDescription } from "@composable-os/ui/components/alert";
import { Button } from "@composable-os/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@composable-os/ui/components/card";
import { FieldError } from "@composable-os/ui/components/field";
import { pageWidthClass } from "@composable-os/ui/components/page-layout";
import { MoneyLine, Paper, PaperHead, PaperText } from "@composable-os/ui/components/paper";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { type ReactNode, useEffect, useState } from "react";
import { formatDate } from "../../lib/format.ts";
import {
  type GuestInvoice,
  type GuestQuote,
  type GuestResult,
  guestPayInvoice,
} from "../../lib/guest-api.ts";
import { formatMoney } from "../../lib/money.ts";

type Document = GuestQuote | GuestInvoice;

export const POLL_MS = 2_000;
export const POLL_FOR_MS = 60_000;

/** Set just before the customer leaves for the provider: when, and what was paid by then. */
interface PayingMark {
  at: number;
  paid: number;
}

const markKey = (id: string) => `cos-document-paying:${id}`;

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

/**
 * The wait after coming back from the payment provider: coming back marks nothing paid, so the
 * page asks again until the provider's confirmation has changed what is paid, for up to a minute.
 */
export function usePayingWait(invoiceId: string | null, paid: number | null) {
  const [mark, setMark] = useState<PayingMark | null>(null);
  const [started] = useState(() => Date.now());
  const [gaveUp, setGaveUp] = useState(false);
  useEffect(() => setMark(invoiceId ? readMark(invoiceId) : null), [invoiceId]);
  useEffect(() => {
    if (!mark) return;
    const timer = setTimeout(() => setGaveUp(true), POLL_FOR_MS - (Date.now() - started));
    return () => clearTimeout(timer);
  }, [mark, started]);
  const same = mark !== null && paid !== null && paid === mark.paid;
  // The provider's confirmation changed what is paid: stop waiting for it.
  useEffect(() => {
    if (invoiceId && mark && paid !== null && paid !== mark.paid) {
      writeMark(invoiceId, null);
      setMark(null);
    }
  }, [invoiceId, mark, paid]);
  return {
    waiting: same && !gaveUp,
    notYet: same && gaveUp,
    poll: same && !gaveUp && Date.now() - started < POLL_FOR_MS ? POLL_MS : (false as const),
    leaving: (id: string, paidNow: number) => writeMark(id, { at: Date.now(), paid: paidNow }),
  };
}

/** Calls `again` every `every` milliseconds while `every` is a number. */
export function useWaitPoll(every: number | false, again: () => unknown) {
  useEffect(() => {
    if (every === false) return;
    const timer = setInterval(() => void again(), every);
    return () => clearInterval(timer);
  }, [every, again]);
}

/** The page around a document: narrow, with the business's name above it. */
export function PublicFrame({
  business,
  title,
  sub,
  children,
}: {
  business?: string;
  title: string;
  sub?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-svh justify-center px-4 py-8 sm:p-6">
      <main className={`${pageWidthClass("narrow")} flex flex-col gap-5`}>
        {business && <span className="text-base font-semibold text-foreground">{business}</span>}
        <div className="flex flex-col gap-0.5">
          <h1 className="font-heading text-2xl tracking-tight text-foreground">{title}</h1>
          {sub && <span className="text-sm text-muted-foreground">{sub}</span>}
        </div>
        {children}
      </main>
    </div>
  );
}

/** What the page shows before, or in place of, a document. */
export function PublicState({
  title,
  state,
  message,
}: {
  title: string;
  state: "invalid" | "loading" | "failed";
  message?: string;
}) {
  return (
    <PublicFrame title={title}>
      {state === "loading" ? (
        <Skeleton className="h-64" />
      ) : state === "invalid" ? (
        <Alert data-testid="document-invalid">
          <AlertDescription>
            This link is not valid or has expired. Ask the business to send it again.
          </AlertDescription>
        </Alert>
      ) : (
        <FieldError>{message ?? "Could not load this page. Try again in a moment."}</FieldError>
      )}
    </PublicFrame>
  );
}

/** "GST" when every taxed line is at one rate, else "tax". */
export function taxWord(doc: Document): string {
  const labels = [...new Set(doc.taxByRate.filter((r) => r.tax > 0).map((r) => r.label))];
  return labels.length === 1 ? (labels[0] as string) : "tax";
}

/** "8 hours at $110.00", "2 at $95.00". */
function lineDetail(line: Document["lines"][number], currency: string): string {
  const each = formatMoney(line.unitPrice, currency);
  return line.unit ? `${line.quantity} ${line.unit} at ${each}` : `${line.quantity} at ${each}`;
}

/** The document as paper: who it is from and for, its lines and its totals. */
export function DocumentPaper({
  doc,
  kind,
  under,
  forLabel,
  facts = [],
  after = [],
}: {
  doc: Document;
  /** "Quote" or "Invoice", as the paper's title. */
  kind: string;
  /** Under the title: the number and a date. */
  under: string;
  /** "Quote for" or "Bill to". */
  forLabel: string;
  /** More labelled facts beside the bill-to: valid until, due. */
  facts?: [label: string, value: string][];
  /** Lines after the total: what was paid, what is due. */
  after?: [what: string, amount: string, strong?: boolean][];
}) {
  const money = (amount: number) => formatMoney(amount, doc.currency);
  const { details } = doc.business;
  const fromLines = [
    details.taxNumber ? `${details.taxNumberLabel ?? "Tax number"} ${details.taxNumber}` : null,
    ...details.addressLines,
  ]
    .filter(Boolean)
    .join("\n");
  const billTo = [
    doc.billTo.name,
    doc.billTo.address,
    doc.billTo.taxNumber ? `${details.taxNumberLabel ?? "Tax number"} ${doc.billTo.taxNumber}` : null,
  ]
    .filter(Boolean)
    .join("\n");
  const pairs: [string, string][] = [
    [forLabel, billTo],
    ...facts,
    ...(doc.siteAddress ? ([["Site", doc.siteAddress]] as [string, string][]) : []),
    ...(doc.title ? ([["Work", doc.title]] as [string, string][]) : []),
  ];
  const taxed = doc.taxByRate.filter((r) => r.tax > 0);
  return (
    <Paper
      className="self-stretch"
      data-testid="document-paper"
      content={
        <>
          <PaperHead
            className="self-stretch"
            from={doc.business.name}
            fromLines={fromLines}
            title={kind}
            number={under}
          />
          <dl className="grid gap-4 self-stretch sm:grid-cols-2">
            {pairs.map(([label, value]) => (
              <div key={label} className="flex flex-col gap-0.5">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="whitespace-pre-line text-sm text-foreground">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-col self-stretch">
            {doc.lines.map((line) => (
              <MoneyLine
                key={line.position}
                className="self-stretch"
                what={line.description}
                hasDetail={!line.deduction}
                detail={lineDetail(line, doc.currency)}
                amount={money(line.deduction ? line.total : line.net + line.discount)}
              />
            ))}
            {doc.lines.some((l) => l.discount > 0) && (
              <MoneyLine
                className="self-stretch"
                kind="subtotal"
                what="Discount"
                amount={money(-doc.lines.reduce((sum, l) => sum + l.discount, 0))}
              />
            )}
            {taxed.length > 0 && (
              <MoneyLine
                className="self-stretch"
                kind="subtotal"
                what="Subtotal"
                amount={money(doc.netTotal)}
              />
            )}
            {taxed.map((rate) => (
              <MoneyLine
                key={rate.key}
                className="self-stretch"
                kind="subtotal"
                what={rate.label}
                amount={money(rate.tax)}
              />
            ))}
            <MoneyLine
              className="self-stretch"
              kind="total"
              what={taxed.length > 0 ? `Total, including ${taxWord(doc)}` : "Total"}
              amount={money(doc.total)}
            />
            {after.map(([what, amount, strong]) => (
              <MoneyLine
                key={what}
                className="self-stretch"
                kind={strong ? "total" : "subtotal"}
                what={what}
                amount={amount}
              />
            ))}
          </div>
          {doc.notes && <PaperText className="self-stretch" kind="muted" text={doc.notes} />}
          {doc.business.footer && (
            <PaperText className="self-stretch" kind="muted" text={doc.business.footer} />
          )}
        </>
      }
    />
  );
}

/** "Account name Fixture Pty, BSB 000-000", as the business entered its bank details. */
function bankWords(doc: Document): string | null {
  if (!doc.business.bank.length) return null;
  return doc.business.bank.map((b) => `${b.label} ${b.value}`).join(", ");
}

/** The card that pays an invoice: what is owed, the Pay button, and the bank details. */
export function PayCard({
  title,
  doc,
  invoice,
  sums,
  payOnline,
  token,
  quoteId,
  waiting,
  notYet,
  onLeaving,
}: {
  title: string;
  /** The document whose business and currency this is. */
  doc: Document;
  invoice: { id: string; number: string | null; balance: number; paid: number };
  sums: [what: string, amount: string, strong?: boolean][];
  payOnline: boolean;
  token: string;
  /** For a quote's deposit invoice: the quote whose token this is. */
  quoteId?: string;
  waiting: boolean;
  notYet: boolean;
  onLeaving: (invoiceId: string, paid: number) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // Until React hydrates a press would do nothing: keep the button off until then.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const amount = formatMoney(invoice.balance, doc.currency);
  const bank = bankWords(doc);

  async function pay() {
    setError(null);
    setPending(true);
    let result: GuestResult<{ url: string }>;
    try {
      result = await guestPayInvoice({
        data: { id: invoice.id, token, ...(quoteId ? { quoteId } : {}) },
      });
    } catch {
      setError("Could not reach the payment provider. Try again in a moment.");
      setPending(false);
      return;
    }
    if (!result.ok) {
      setError(result.error.message);
      setPending(false);
      return;
    }
    onLeaving(invoice.id, invoice.paid);
    window.location.href = result.data.url;
  }

  return (
    <Card data-testid="document-pay">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="flex flex-col">
          {sums.map(([what, value, strong]) => (
            <MoneyLine
              key={what}
              kind={strong ? "total" : "subtotal"}
              what={what}
              amount={value}
            />
          ))}
        </div>
        {waiting ? (
          <p
            className="rounded-md border bg-muted/50 px-3 py-2 text-sm"
            role="status"
            data-testid="document-waiting"
          >
            Waiting for the payment provider to confirm. This page updates by itself.
          </p>
        ) : (
          <>
            {notYet && (
              <p className="rounded-md border bg-muted/50 px-3 py-2 text-sm" role="status">
                The payment provider has not confirmed a payment yet. If you paid, open this link
                again in a few minutes to see it.
              </p>
            )}
            {error && <FieldError>{error}</FieldError>}
            {payOnline && (
              <div className="flex flex-col gap-2">
                <Button
                  type="button"
                  data-testid="document-pay-button"
                  disabled={!hydrated || pending}
                  onClick={pay}
                >
                  {pending ? "Opening the payment page…" : `Pay ${amount} by card`}
                </Button>
                <span className="text-xs text-muted-foreground">
                  You pay on the payment provider's own page, then come back here.
                </span>
              </div>
            )}
          </>
        )}
        {bank && (
          <span className="text-[13px] leading-4.5 text-muted-foreground">
            {payOnline ? "Or pay" : "Pay"} by bank transfer to {doc.business.name}: {bank}
            {invoice.number ? `, quoting ${invoice.number}.` : "."}
          </span>
        )}
      </CardContent>
    </Card>
  );
}

/** A day as a document says it. */
export const day = (value: string | null | undefined) => formatDate(value);
