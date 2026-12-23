// What to do next with a job, in its page's header beside its name (ADR 1880): send its quote,
// write a new one after a quote that was declined, ran out or was withdrawn, or book its first
// visit once there is no quote to wait for. Nothing when none is next.
//
// The person signed in makes the draft and sends it with core's own operations, as themselves.
// A deposit over the state's limit, or prices that have changed since the draft was written, is
// said here before the quote goes, whichever tab is open, and is theirs to decide.
//
// When the connection drops, the same call is made again with the same key, which the host answers
// without doing it twice; what is still not known is said, and the next press finds out first.
import type { ScreenLinks } from "@composable-os/client";
import type { JobQuote, JobsHooks } from "@composable-os/pack-jobs/client";
import { useRef, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { hasEnded, lostAnswer, whyNot } from "./quote.tsx";

type Hooks = Pick<
  JobsHooks,
  "useJobQuote" | "useQuoteFor" | "useCreateQuote" | "useSendQuote" | "useJobSummary"
>;

type Quote = NonNullable<JobQuote["quote"]>;
type Email = Awaited<ReturnType<ReturnType<Hooks["useSendQuote"]>["mutateAsync"]>>["email"];
type Supplied = NonNullable<ReturnType<Hooks["useQuoteFor"]>["data"]>;
interface Sending {
  id: string;
  version: number;
}

const EMAIL_NOT_KNOWN =
  "Quote sent, but we don't know if its email went. Check that the customer has it.";

/** Whether two answers from the host say the same. */
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Whether the host is still busy with the call it was sent before. */
const stillRunning = (error: unknown) =>
  (error as { details?: { reason?: string } } | null)?.details?.reason ===
  "idempotency_key_in_flight";

/** Makes a write, and once more when its answer was lost, which `lost` is told of. */
async function again<T>(write: () => Promise<T>, lost: () => void): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (!lostAnswer(error)) throw error;
    lost();
    return await write();
  }
}

/** Waits for a read, but not past the connection: a read waits for it to come back, unanswered. */
function reach(reading: unknown): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const gone = () => {
      window.removeEventListener("offline", gone);
      reject(Object.assign(new Error("Offline"), { name: "NetworkError" }));
    };
    if (window.navigator.onLine === false) return gone();
    window.addEventListener("offline", gone);
    Promise.resolve(reading)
      .then(resolve, reject)
      .finally(() => window.removeEventListener("offline", gone));
  });
}

/** Whether the host says the job is one that goes without a quote: by the hour, or nothing priced. */
function goesUnquoted(error: unknown): boolean {
  const rule = (error as { details?: { rule?: string } } | null)?.details?.rule;
  return rule === "not_quoted" || rule === "no_lines";
}

/** Whether one of a job's quotes has been sent, whichever of them counts now. */
const hasGone = (held: JobQuote, id: string) =>
  held.quotes.some((q) => q.quoteId === id && q.state !== "draft");

/** What the person should know about a draft before it goes, or null. */
function toCheck(quote: Quote, held: JobQuote, inStep: boolean | null | undefined): string | null {
  // A draft that revises the quote the customer holds takes its place, so that one is not another.
  const others = held.quotes.filter(
    (q) => q.quoteId !== quote.quoteId && q.quoteId !== quote.replaces,
  );
  const says = [
    others.some((q) => q.state === "sent") &&
      "The customer already has another quote for this job.",
    others.some((q) => q.state === "draft") && "This job has another quote that is not sent yet.",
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
  const ended = hasEnded(quote);
  const supplied = jobs.useQuoteFor(jobId, held.data !== undefined && (!quote || draft || ended));
  const create = jobs.useCreateQuote();
  const send = jobs.useSendQuote();
  const ready = Boolean(held.data?.jobAccepted) || (!quote && goesUnquoted(supplied.error));
  const job = jobs.useJobSummary(ready ? jobId : null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // The draft, at its version, and what was said about it: the next press sends that one.
  const [warned, setWarned] = useState<string | null>(null);
  // The quote nobody can yet say went or not, and the calls whose answers were lost: each is sent
  // again as the same object, which keeps its key.
  const [unsure, setUnsure] = useState<string | null>(null);
  // A quote said not to have gone, whose answer was lost: it may go yet, and then that is unsaid.
  const [doubted, setDoubted] = useState<string | null>(null);
  // The quote that ended, once a new one is written after it that the page has not read yet.
  const [unread, setUnread] = useState<string | null>(null);
  const sending = useRef<Sending | null>(null);
  const writing = useRef<{ after: string | null; input: Supplied["create"] } | null>(null);

  // The page's own panels say what could not be loaded.
  if (!held.data) return null;

  const read = async () => {
    const answer = ((await reach(held.refetch?.())) ?? {}) as { data?: JobQuote; error?: unknown };
    if (answer.error || !answer.data)
      throw answer.error ?? new Error("We could not load the quote.");
    return answer.data;
  };

  /** The job's prices and customer beside its draft, asked again: never the page's older answer. */
  const compare = async () => {
    const answer = ((await reach(supplied.refetch?.())) ?? {}) as Pick<
      typeof supplied,
      "data" | "error"
    >;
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
    return same(now.quote, quote) && same(says.create, supplied.data?.create)
      ? { now, says }
      : null;
  }

  /**
   * Writes the draft. One input is one draft: the host answers the same input, sent again after its
   * answer was lost, with the draft it made the first time.
   */
  async function write(input: Supplied["create"], lost: () => void = () => {}) {
    const after = quote?.quoteId ?? null;
    const last = writing.current;
    const once = last?.after === after && same(last.input, input) ? last.input : { ...input };
    writing.current = { after, input: once };
    await again(() => create.mutateAsync(once), lost);
    writing.current = null;
  }

  const wasSent = (email: Email | undefined) => {
    sending.current = null;
    setDoubted(null);
    setUnsure(null);
    if (email?.status === "waiting") setSaid("Quote sent. Its email is waiting for approval.");
    else if (email?.status === "not_sent")
      setSaid(`Quote sent, but not by email. ${email.reason ?? ""}`.trim());
    else setSaid(email ? "Quote sent" : EMAIL_NOT_KNOWN);
  };

  /**
   * Says a quote went whose answer was lost. The same call, asked again, answers what it did the
   * first time, which is how its email is known; a quote that has gone is never sent by it.
   */
  async function wentAfterAll(input: Sending) {
    const answer = await send.mutateAsync(input).catch(() => null);
    wasSent(answer?.email);
    // The page's other parts have not heard of it: only an answered write tells them.
    void links?.refresh?.();
  }

  /** Says what became of a send that failed: the quote itself says whether it went. */
  async function settle(input: Sending, error: unknown, lost: boolean) {
    const now = await read().catch(() => undefined);
    if (now && hasGone(now, input.id)) {
      if (lost || lostAnswer(error) || stillRunning(error)) return wentAfterAll(input);
      sending.current = null;
      setUnsure(null);
      setSaid("This quote has already been sent.");
      void links?.refresh?.();
      return;
    }
    if (stillRunning(error) || (now === undefined && (lost || lostAnswer(error)))) {
      setUnsure(input.id);
      return;
    }
    if (lost || lostAnswer(error)) setDoubted(input.id);
    else sending.current = null;
    setUnsure(null);
    setProblem(`The quote was not sent. ${whyNot(error)}`);
  }

  /** Writes the draft where there is none, and sends it, once anything to check has been said. */
  async function press() {
    if (busy) return;
    setBusy(true);
    setSaid(null);
    setProblem(null);
    setDoubted(null);
    setUnread(null);
    const before = sending.current;
    let input: Sending | null = null;
    let settled = false;
    let lost = false;
    try {
      // The last send's answer never came: whether that quote went comes first.
      if (before) {
        if (hasGone(await read(), before.id)) return await wentAfterAll(before);
        setUnsure(null);
      }
      const shown = await asShown();
      if (!shown) {
        await links?.refresh?.();
        setProblem("This job has changed since you opened it. Check the quote before you send it.");
        return;
      }
      let { now, says } = shown;
      let toSend = quote;
      if (!toSend) {
        await write(says.create);
        now = await read();
        toSend = now.quote;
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
      const check = toCheck(toSend, now, says.inStep);
      const about = `${toSend.quoteId} ${toSend.version} ${check}`;
      if (check && warned !== about) {
        setWarned(about);
        setProblem(
          `The quote is not sent yet. ${check} Press Send quote again to send it as it is.`,
        );
        return;
      }
      const wanted: Sending = { id: toSend.quoteId, version: toSend.version };
      // The very input whose answer was lost, so the host answers it rather than sending again.
      const once = before && same(before, wanted) ? before : wanted;
      input = once;
      sending.current = once;
      const { email } = await again(
        () => send.mutateAsync(once),
        () => {
          lost = true;
        },
      );
      wasSent(email);
    } catch (error) {
      if (input) {
        await settle(input, error, lost);
        settled = true;
      } else if (before && unsure) {
        setUnsure(before.id);
      } else {
        setProblem(`The quote was not sent. ${whyNot(error)}`);
      }
    } finally {
      // Nothing yet says what became of the last send, so it may still go.
      if (before && sending.current === before) setDoubted(before.id);
      // What was written is shown, whether or not it went, and the next press goes on from it.
      if (!settled) await read().catch(() => null);
      setBusy(false);
    }
  }

  /** A draft is on the job although no answer said so; someone else may have written it. */
  const foundWritten = () => {
    writing.current = null;
    setUnread(null);
    setSaid("This job has a new quote. Check it before you send it.");
    void links?.refresh?.();
  };

  /** Writes a new draft from the job's prices, after a quote that came to nothing. */
  async function startNew() {
    if (busy) return;
    setBusy(true);
    setSaid(null);
    setProblem(null);
    // What became of the quote before no longer matters: it came to nothing.
    sending.current = null;
    setUnsure(null);
    setDoubted(null);
    let lost = false;
    try {
      // Written already, and not read since: that comes first, and its answer is waited for.
      if (unread !== null) {
        const now = await read().catch(() => undefined);
        if (!now) return;
        setUnread(null);
        if (now.quote?.state === "draft") return foundWritten();
      }
      const now = await read();
      if (now.quote?.state === "draft" && writing.current) return foundWritten();
      if (!same(now.quote, quote)) {
        await links?.refresh?.();
        setProblem("This job has changed since you opened it. Check its quote first.");
        return;
      }
      await write((await compare()).create, () => {
        lost = true;
      });
      // The host answers a repeated call as it did the first time, even if its draft is gone since.
      const made = await read().catch(() => undefined);
      if (made && made.quote?.state !== "draft")
        setProblem("The new quote was not written. Press New quote to try again.");
      else {
        if (!made) setUnread(quote?.quoteId ?? null);
        setSaid("New quote written. Check it before you send it.");
      }
    } catch (error) {
      // A draft whose answer was lost is on the job all the same.
      const unanswered = lost || lostAnswer(error);
      const now = unanswered ? await read().catch(() => undefined) : null;
      if (now?.quote?.state === "draft") foundWritten();
      else if (now === undefined && writing.current)
        setProblem(
          "The connection dropped, so we don't know if the new quote was written. Press New quote again when you are back online. It won't be written twice.",
        );
      else setProblem(`The new quote was not written. ${whyNot(error)}`);
    } finally {
      await read().catch(() => null);
      setBusy(false);
    }
  }

  // A dropped connection takes no button away: only the host's own refusal does.
  const refused = Boolean(supplied.error) && !lostAnswer(supplied.error);
  // A draft made out to somebody else is put right on the quote itself, never sent from here.
  const maySend =
    (!quote || draft) &&
    Boolean(supplied.data) &&
    !refused &&
    supplied.data?.sameCustomer !== false;
  const mayStart = ended && Boolean(supplied.data) && !refused;
  // The page may learn by itself that it went, once the connection is back.
  const lost = unsure ?? doubted;
  const went = lost !== null && hasGone(held.data, lost);
  const notKnown = unsure !== null && !went && !busy;
  const notRead = unread !== null && quote?.quoteId === unread;
  const wrong = notKnown
    ? "The connection dropped, so we don't know if the quote was sent. Press Send quote again when you are back online. The customer won't get it twice."
    : notRead && !busy
      ? "The new quote is written, but we could not load it. Check your connection and press New quote to see it. It won't be written twice."
      : went && doubted !== null
        ? null
        : problem;
  const visits = (job.data?.visits ?? []).filter((v) => v.state !== "cancelled");
  const toBook = ready && job.data?.status === "open" && !visits.length;
  return (
    <div className="flex items-center gap-3 max-md:flex-wrap">
      <p role="status" className="text-sm text-muted-foreground empty:-mr-3 md:max-w-72">
        {ended ? null : went ? EMAIL_NOT_KNOWN : said}
      </p>
      {wrong && <FieldError className="md:max-w-72">{wrong}</FieldError>}
      {maySend ? (
        <Button disabled={busy} onClick={() => void press()}>
          Send quote
        </Button>
      ) : mayStart ? (
        <Button disabled={busy} onClick={() => void startNew()}>
          New quote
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
