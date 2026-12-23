// What to do next with a job, in its page's header beside its name (ADR 1880): send its quote, or
// book its first visit once there is no quote to wait for. Nothing when neither is next.
//
// The person signed in makes the draft and sends it with core's own operations, as themselves.
// A deposit over the state's limit, or prices that have changed since the draft was written, is
// said here before the quote goes, whichever tab is open, and is theirs to decide.
import type { ScreenLinks } from "@composable-os/client";
import type { JobQuote, JobsHooks } from "@composable-os/pack-jobs/client";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { whyNot } from "./quote.tsx";

type Hooks = Pick<
  JobsHooks,
  "useJobQuote" | "useQuoteFor" | "useCreateQuote" | "useSendQuote" | "useJobSummary"
>;

type Quote = NonNullable<JobQuote["quote"]>;

/** Whether two answers from the host say the same. */
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Whether the host says the job is one that goes without a quote: by the hour, or nothing priced. */
function goesUnquoted(error: unknown): boolean {
  const rule = (error as { details?: { rule?: string } } | null)?.details?.rule;
  return rule === "not_quoted" || rule === "no_lines";
}

/** What the person should know about a draft before it goes, in the host's words, or null. */
function toCheck(quote: Quote, inStep: boolean | null | undefined): string | null {
  const says = [
    quote.depositWarning?.message,
    inStep === false && "The job's prices have changed since this quote was written.",
  ].filter(Boolean);
  return says.length ? says.join(" ") : null;
}

/** The next thing to do with a job. */
export function JobHeader({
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
  const draft = quote?.state === "draft";
  const supplied = jobs.useQuoteFor(jobId, held.data !== undefined && (!quote || draft));
  const create = jobs.useCreateQuote();
  const send = jobs.useSendQuote();
  const ready = Boolean(held.data?.jobAccepted) || (!quote && goesUnquoted(supplied.error));
  const job = jobs.useJobSummary(ready ? jobId : null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // The draft, at its version, and what was said about it: the next press sends that one.
  const [warned, setWarned] = useState<string | null>(null);

  // The page's own panels say what could not be loaded.
  if (!held.data) return null;

  const read = async () => {
    const answer = ((await held.refetch?.()) ?? {}) as { data?: JobQuote; error?: unknown };
    if (answer.error || !answer.data)
      throw answer.error ?? new Error("We could not load the quote.");
    return answer.data.quote;
  };

  /** The job's prices and customer beside its draft, asked again: never the page's older answer. */
  const compare = async () => {
    const answer = ((await supplied.refetch?.()) ?? {}) as Pick<typeof supplied, "data" | "error">;
    if (answer.error || !answer.data)
      throw answer.error ?? new Error("We could not load the job's prices.");
    return answer.data;
  };

  /**
   * What the host says of the job's prices and its draft now, when the job and its quote are still
   * what the page shows, else null. The page may have been open while the job's customer changed or
   * someone else sent a quote, and what is sent is what was read. Compared after the quote is read:
   * a draft changed in between has another version, and the host refuses to send the one read.
   */
  async function asShown() {
    const now = await read();
    const says = await compare();
    return same(now, quote) && same(says.create, supplied.data?.create) ? says : null;
  }

  /** Writes the draft where there is none, and sends it, once anything to check has been said. */
  async function press() {
    if (busy) return;
    setBusy(true);
    setSaid(null);
    setProblem(null);
    try {
      let says = await asShown();
      if (!says) {
        await links?.refresh?.();
        setProblem("This job has changed since you opened it. Check the quote before you send it.");
        return;
      }
      let toSend = quote;
      if (!toSend) {
        await create.mutateAsync(says.create);
        toSend = await read();
        if (toSend?.state !== "draft") {
          setProblem("The quote was not sent. Try again.");
          return;
        }
        says = await compare();
      }
      if (says.sameCustomer === false) {
        await links?.refresh?.();
        setProblem("The job's customer has changed since this quote was written. Check the quote.");
        return;
      }
      const check = toCheck(toSend, says.inStep);
      const about = `${toSend.quoteId} ${toSend.version} ${check}`;
      if (check && warned !== about) {
        setWarned(about);
        setProblem(
          `The quote is not sent yet. ${check} Press Send quote again to send it as it is.`,
        );
        return;
      }
      const sent = await send.mutateAsync({ id: toSend.quoteId, version: toSend.version });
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

  // A draft made out to somebody else is put right on the quote itself, never sent from here.
  const maySend =
    (!quote || draft) &&
    Boolean(supplied.data) &&
    !supplied.error &&
    supplied.data?.sameCustomer !== false;
  const visits = (job.data?.visits ?? []).filter((v) => v.state !== "cancelled");
  const toBook = ready && job.data?.status === "open" && !visits.length;
  return (
    <div className="flex items-center gap-3 max-md:flex-wrap">
      <p role="status" className="text-sm text-muted-foreground empty:-mr-3 md:max-w-72">
        {said}
      </p>
      {problem && <FieldError className="md:max-w-72">{problem}</FieldError>}
      {maySend ? (
        <Button disabled={busy} onClick={() => void press()}>
          Send quote
        </Button>
      ) : (
        links &&
        toBook && (
          <Button asChild>
            <a href={links.screen("schedule", jobId)}>Book a visit</a>
          </Button>
        )
      )}
    </div>
  );
}
