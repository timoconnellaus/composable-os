// A job's quote, on the job's own page (stage 104 step 18): its lines with what each comes to, the
// total and its dates, or what a quote for the job would say before there is one. Sending it is in
// the page's header (header.tsx).
//
// Jobs writes no quote: what one for the job says is the host's answer (`x.jobs.quoteFor`).
import { formatDay, formatMinor, type ScreenLinks } from "@composable-os/client";
import type { JobQuote, JobsHooks } from "@composable-os/pack-jobs/client";
import { Alert, AlertDescription, AlertTitle } from "../ui-alert/alert.tsx";
import { Button } from "../ui-button/button.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";

type Hooks = Pick<JobsHooks, "useJobQuote" | "useQuoteFor" | "useCurrency">;

interface Line {
  words: string;
  /** "2 hours", "× 3"; nothing for one of a thing. */
  many: string;
  amount: string;
}

/** How many of a line: its unit's words, "× 3" for things counted, nothing for one. */
function manyWords(quantity: number, unit: string | null | undefined): string {
  if (unit && unit !== "each") return `${quantity} ${unit}`;
  return quantity === 1 ? "" : `× ${quantity}`;
}

const day = (value: string | null) => formatDay(value, { weekday: "short", year: false });

/** When the quote went and what became of it: "Sent Wed 9 Dec · valid until Wed 23 Dec". */
export function quoteDates(quote: NonNullable<JobQuote["quote"]>): string {
  const sent = quote.sentAt ? `Sent ${day(quote.sentAt)}` : "";
  const until = quote.validUntil ? `valid until ${day(quote.validUntil)}` : "";
  const then: Record<typeof quote.state, string> = {
    draft: until,
    sent: until,
    accepted: quote.acceptedAt ? `accepted ${day(quote.acceptedAt)}` : "accepted",
    declined: "declined",
    expired: quote.validUntil ? `ran out ${day(quote.validUntil)}` : "ran out",
    withdrawn: "withdrawn",
  };
  const first = quote.state === "draft" ? "Not sent yet" : sent;
  const words = [first, then[quote.state]].filter(Boolean).join(" · ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function messageOf(error: unknown): string {
  if ((error as { name?: unknown } | null)?.name === "NetworkError") {
    return "We could not connect. Check your connection and try again.";
  }
  const message = (error as { message?: unknown } | null)?.message;
  return typeof message === "string" && message ? message : "That did not work. Try again.";
}

/** Whether a quote came to nothing: the customer said no, it ran out, or it was withdrawn. */
export const hasEnded = (quote: JobQuote["quote"]): boolean =>
  quote?.state === "declined" || quote?.state === "expired" || quote?.state === "withdrawn";

/** Whether a call failed with no answer from the host about it, so it may have been done. */
export function lostAnswer(error: unknown): boolean {
  const failed = error as { name?: unknown; code?: unknown } | null;
  return failed?.name === "NetworkError" || failed?.code === "internal";
}

/** Why a job has no quote to send, from the host's rule. */
export function whyNot(error: unknown): string {
  const rule = (error as { details?: { rule?: string } } | null)?.details?.rule;
  if (rule === "not_quoted") return "This job is charged by the hour.";
  if (rule === "no_lines") return "Nothing to quote yet. Add a price to the job first.";
  if (rule === "accepted") return "The customer accepted this job without a quote.";
  if (rule === "lost") return "This job is lost.";
  return messageOf(error);
}

function Lines({ lines, total, amount }: { lines: Line[]; total: string; amount: string }) {
  return (
    <dl className="grid w-full max-w-md gap-2 text-sm">
      {lines.map((line, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: two lines of a quote may say the same.
        <div key={i} className="flex items-baseline justify-between gap-4">
          <dt className="min-w-0 text-foreground">
            {line.words}
            {line.many && <span className="text-muted-foreground"> {line.many}</span>}
          </dt>
          <dd className="shrink-0 tabular-nums">{line.amount}</dd>
        </div>
      ))}
      <div className="flex items-baseline justify-between gap-4 border-t border-border pt-2 font-semibold">
        <dt>{total}</dt>
        <dd className="shrink-0 tabular-nums">{amount}</dd>
      </div>
    </dl>
  );
}

/** The quote section of a job's page. */
export function JobQuoteSection({
  jobs,
  jobId,
  links,
}: {
  jobs: Hooks;
  jobId: string;
  links?: ScreenLinks;
}) {
  const held = jobs.useJobQuote(jobId);
  const quote = held.data?.quote ?? null;
  // A quote its customer has not answered is checked against the job's prices as they are now.
  const open = quote?.state === "draft" || quote?.state === "sent";
  const ended = hasEnded(quote);
  const supplied = jobs.useQuoteFor(jobId, held.data !== undefined && (!quote || open || ended));
  const currency = jobs.useCurrency();
  // Why a draft cannot go, or why a new quote cannot follow one that came to nothing.
  const stopped = (quote?.state === "draft" || ended) && Boolean(supplied.error);

  if (held.isPending) return <PageSkeleton inPage shape="list" label="the quote" />;
  if (held.error || !held.data) return <FieldError>We could not load the quote.</FieldError>;

  const outOfStep = open && supplied.data?.inStep === false;
  // A draft made out to somebody else is put right on the quote itself, never sent from here.
  const wrongCustomer = open && supplied.data?.sameCustomer === false;
  const money = quote?.currency ?? currency.data?.baseCurrency;

  if (!quote && supplied.isPending) return <PageSkeleton inPage shape="list" label="the quote" />;
  return (
    <div className="grid justify-items-start gap-3">
      {quote ? (
        <>
          <Lines
            lines={quote.items.map((l) => ({
              words: l.description,
              many: manyWords(l.quantity, l.unit),
              amount: formatMinor(l.total, money),
            }))}
            total={quote.tax ? `Total including ${quote.tax}` : "Total"}
            amount={formatMinor(quote.total, money)}
          />
          <p className="text-sm text-muted-foreground">{quoteDates(quote)}</p>
        </>
      ) : supplied.data ? (
        <Lines
          lines={supplied.data.create.lines.map((l, i) => ({
            words: l.description,
            many: manyWords(l.quantity, l.unit),
            amount: formatMinor(supplied.data?.lineTotals[i], money),
          }))}
          total="Total before tax"
          amount={formatMinor(supplied.data.netTotal, money)}
        />
      ) : (
        <p className="text-sm text-muted-foreground">{whyNot(supplied.error)}</p>
      )}
      {outOfStep && (
        <p className="text-sm text-muted-foreground">
          The job's prices have changed since this quote was written.
        </p>
      )}
      {wrongCustomer && (
        <p className="text-sm text-muted-foreground">
          The job's customer has changed since this quote was written.
        </p>
      )}
      {stopped && <p className="text-sm text-muted-foreground">{whyNot(supplied.error)}</p>}
      {quote?.state === "draft" && quote.depositWarning && (
        <Alert>
          <AlertTitle>Check the deposit</AlertTitle>
          <AlertDescription>{quote.depositWarning.message}</AlertDescription>
        </Alert>
      )}
      {links && quote && (
        <Button asChild variant="outline">
          <a href={links.record("quote", quote.quoteId)}>Open quote</a>
        </Button>
      )}
    </div>
  );
}
