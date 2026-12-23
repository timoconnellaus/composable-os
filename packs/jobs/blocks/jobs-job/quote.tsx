// A job's quote, on the job's own page (stage 104 step 18): its lines with what each comes to, the
// total and its dates; sending it; and booking the first visit once its customer has accepted.
//
// Jobs writes no quote. What a quote for the job says is the host's answer (`x.jobs.quoteFor`),
// and the person signed in makes the draft and sends it with core's own operations, as themselves.
// A deposit over the state's limit is said before the quote goes, and is theirs to decide.
import { formatDay, formatMinor, type ScreenLinks } from "@composable-os/client";
import type { JobQuote, JobsHooks } from "@composable-os/pack-jobs/client";
import { useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "../ui-alert/alert.tsx";
import { Button } from "../ui-button/button.tsx";
import { FieldError } from "../ui-field/field.tsx";

type Hooks = Pick<
  JobsHooks,
  | "useJobQuote"
  | "useQuoteFor"
  | "useCreateQuote"
  | "useSendQuote"
  | "useJobSummary"
  | "useCurrency"
>;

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

/** Whether two answers from the host say the same. */
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Why a job has no quote to send, from the host's rule. */
function whyNot(error: unknown): string {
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
  const supplied = jobs.useQuoteFor(jobId, held.data !== undefined && (!quote || open));
  const create = jobs.useCreateQuote();
  const send = jobs.useSendQuote();
  const currency = jobs.useCurrency();
  const job = jobs.useJobSummary(held.data?.jobAccepted ? jobId : null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  if (held.isPending) return <p aria-busy="true">Loading…</p>;
  if (held.error || !held.data) return <FieldError>We could not load the quote.</FieldError>;

  const read = async () => {
    const answer = ((await held.refetch?.()) ?? {}) as { data?: JobQuote; error?: unknown };
    if (answer.error || !answer.data)
      throw answer.error ?? new Error("We could not load the quote.");
    return answer.data.quote;
  };

  /**
   * Whether the job and its quote are still what the page shows. The page may have been open while
   * the job's customer changed or someone else sent a quote, and what is sent is what was read.
   */
  async function asShown(): Promise<boolean> {
    const [now, answer] = await Promise.all([read(), supplied.refetch?.()]);
    if (!same(now, quote)) return false;
    const says = (answer ?? {}) as Pick<typeof supplied, "data" | "error">;
    if (says.error) throw says.error;
    return same(says.data?.create, supplied.data?.create);
  }

  /** Writes the draft where there is none, and sends it, unless its deposit needs a look first. */
  async function press() {
    if (busy) return;
    setBusy(true);
    setSaid(null);
    setProblem(null);
    try {
      if (!(await asShown())) {
        setProblem("This job has changed since you opened it. Check the quote before you send it.");
        return;
      }
      let draft = quote;
      if (!draft) {
        if (!supplied.data) return;
        await create.mutateAsync(supplied.data.create);
        draft = await read();
        if (draft?.state !== "draft") {
          setProblem("The quote was not sent. Try again.");
          return;
        }
        // Said beside the button now: the next press sends it.
        if (draft.depositWarning) return;
      }
      const sent = await send.mutateAsync({ id: draft.quoteId, version: draft.version });
      const email = sent.email;
      setSaid(
        email?.status === "waiting"
          ? "Quote sent. Its email is waiting for approval."
          : email?.status === "not_sent"
            ? `Quote sent, but not by email. ${email.reason ?? ""}`.trim()
            : "Quote sent",
      );
    } catch (error) {
      setProblem(whyNot(error));
    } finally {
      // What was written is shown, whether or not it went, and the next press goes on from it.
      await held.refetch?.();
      setBusy(false);
    }
  }

  const visits = (job.data?.visits ?? []).filter((v) => v.state !== "cancelled");
  const toBook = Boolean(job.data && job.data.status === "open" && !visits.length);
  const outOfStep = open && supplied.data?.inStep === false;
  // A draft made out to somebody else is put right on the quote itself, never sent from here.
  const wrongCustomer = open && supplied.data?.sameCustomer === false;
  const maySend =
    (!quote || quote.state === "draft") &&
    Boolean(supplied.data) &&
    !supplied.error &&
    !wrongCustomer;
  const money = quote?.currency ?? currency.data?.baseCurrency;

  if (!quote && supplied.isPending) return <p aria-busy="true">Loading…</p>;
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
      {quote?.state === "draft" && Boolean(supplied.error) && (
        <p className="text-sm text-muted-foreground">{whyNot(supplied.error)}</p>
      )}
      {quote?.state === "draft" && quote.depositWarning && (
        <Alert>
          <AlertTitle>Check the deposit</AlertTitle>
          <AlertDescription>{quote.depositWarning.message}</AlertDescription>
        </Alert>
      )}
      <div className="flex flex-wrap gap-2 empty:hidden">
        {maySend && (
          <Button disabled={busy} onClick={() => void press()}>
            Send quote
          </Button>
        )}
        {links && toBook && (
          <Button asChild>
            <a href={links.screen("schedule", jobId)}>Book a visit</a>
          </Button>
        )}
        {links && quote && (
          <Button asChild variant="outline">
            <a href={links.record("quote", quote.quoteId)}>Open quote</a>
          </Button>
        )}
      </div>
      <p role="status" className="text-sm empty:hidden">
        {said}
      </p>
      {problem && <FieldError>{problem}</FieldError>}
    </div>
  );
}
