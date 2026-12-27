// The page handed to a customer on the business's phone (stage 39 step 4, ADR 0753), on the desk
// origin only (the Worker answers /accept as not found anywhere else). A person on the staff
// started it for one record (a change to approve, finished work to sign off); the phone opens its
// URL in a browser view holding no staff sign-in, or shows it as a QR code for the customer's own
// phone. The URL's fragment holds a one-time token: sent once to `handover.open`, which sets the
// page's own cookie, and then removed from the address bar.
//
// It decides nothing: what is shown, whether it changed, who may agree, how long the page lasts
// and every refusal are the host's. It shows the business, what is asked, exactly what the
// customer is asked to agree to (its fingerprint goes back with the answer), the business's
// wording and its capture (the Agree block), and where the copy goes, masked. Approving a change
// first asks whether this is the customer: only they approve extra cost. Nothing typed or drawn is
// kept beyond the form's own memory.
//
// Screen kind: a day's-work screen (docs/screen-standards.md), one task at a time, at phone width
// first (D4); D1, D3, D5 and D6 do not apply to one record's page. UI rules: U10 (phone first,
// 44px targets), U12 and U14 (the customer's work in their words, never keys or ids), U18 (says
// what happened: "Approved: please hand the phone back"), U19 (a refusal says what to do). Money
// and dates come from the display helpers.

import type { AgreeInput, AgreementVersion } from "@composable-os/client";
import { formatDayTime, formatMajor, formatMinor, NetworkError } from "@composable-os/client";
import { Button } from "@composable-os/ui/components/button";
import { Field, FieldError, FieldLabel, Form } from "@composable-os/ui/components/field";
import { pageWidthClass } from "@composable-os/ui/components/page-layout";
import { PageSkeleton } from "@composable-os/ui/components/page-skeleton";
import { Textarea } from "@composable-os/ui/components/textarea";
import { cn } from "@composable-os/ui/lib/utils";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { deskCall, deskRule } from "#/lib/desk-api";
import { Agree } from "../../../../blocks/web-agree/agree.tsx";

export const Route = createFileRoute("/accept")({
  ssr: false,
  head: () => ({ meta: [{ title: "Approve or sign" }, { name: "robots", content: "noindex" }] }),
  component: AcceptPage,
});

interface ShownValue {
  name: string;
  label: string;
  type: string;
  value: string | number | boolean | null;
  text?: string;
}

interface Snapshot {
  label: string;
  title: string | null;
  currency: string;
  fields: ShownValue[];
  from: { relation: string; label: string; fields: ShownValue[] }[];
  lists: {
    name: string;
    label: string;
    items: { id: string; fields: ShownValue[] }[];
    total?: { currency: string; minor: number | null };
  }[];
}

interface Shown {
  business: string;
  act: "approve" | "signOff";
  label: string;
  title: string | null;
  snapshot: Snapshot;
  fingerprint: string;
  wording: AgreementVersion;
  customerName: string | null;
  startedBy: string;
  copyTo: string | null;
  endsAt: string;
}

type Screen =
  | { kind: "loading" }
  | { kind: "gone" }
  | { kind: "ended" }
  | { kind: "offline" }
  | { kind: "notThem"; shown: Shown }
  // `confirmed` is false while an approval still asks "Are you [the customer]?": the record is
  // shown with the question, and the capture (the Agree block, Decline) only after "Yes".
  | { kind: "review"; shown: Shown; changed: boolean; confirmed: boolean }
  | { kind: "decline"; shown: Shown }
  | { kind: "done"; business: string; words: string };

/** The token in the URL's fragment, if any. */
function tokenInUrl(): string | null {
  const token = window.location.hash.replace(/^#/, "").trim();
  return token || null;
}

function AcceptPage() {
  const [screen, setScreen] = useState<Screen>({ kind: "loading" });
  const navigate = useNavigate();
  // The token is sent once, even when the effect runs twice (React's development check).
  const started = useRef(false);

  const failed = useCallback((error: unknown) => {
    if (error instanceof NetworkError) return setScreen({ kind: "offline" });
    const rule = deskRule(error);
    if (rule === "handover_ended") return setScreen({ kind: "ended" });
    setScreen({ kind: "gone" });
  }, []);

  const show = useCallback(
    async (changed = false) => {
      try {
        const shown = await deskCall<Shown>("handover.show");
        // A changed record is shown again only to someone who already said they are the customer.
        setScreen({ kind: "review", shown, changed, confirmed: !shown.customerName || changed });
      } catch (error) {
        failed(error);
      }
    },
    [failed],
  );

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const token = tokenInUrl();
    // Removed from the address bar at once, without a page transition.
    if (token) void navigate({ to: "/accept", replace: true, viewTransition: false });
    (token ? deskCall("handover.open", { token }) : Promise.resolve())
      .then(() => show())
      .catch(failed);
  }, [show, failed, navigate]);

  const finished = (shown: Shown, decision: "accepted" | "declined") =>
    setScreen({
      kind: "done",
      business: shown.business,
      words:
        decision === "declined"
          ? "Declined: please hand the phone back"
          : shown.act === "approve"
            ? "Approved: please hand the phone back"
            : "Signed off: please hand the phone back",
    });

  /** A refusal of the answer: the page shows what is there now when it changed. */
  const refused = (error: unknown) => {
    const rule = deskRule(error);
    if (rule === "changed") {
      void show(true);
      return true;
    }
    if (rule === "handover_ended" || rule === null) {
      failed(error);
      return true;
    }
    return false;
  };

  return (
    <main className={cn(pageWidthClass("narrow"), "flex min-h-svh flex-col gap-6 p-4 sm:p-8")}>
      {screen.kind === "loading" && <PageSkeleton shape="form" />}
      {screen.kind === "gone" && (
        <Notice
          heading="This page cannot be opened"
          text="It was opened already, or it has run out. Ask for it to be started again."
        />
      )}
      {screen.kind === "ended" && (
        <Notice
          heading="This page has ended"
          text="It was started again, answered, or it ran out. Please hand the phone back."
        />
      )}
      {screen.kind === "offline" && (
        <Notice
          heading="We could not reach the business"
          text="Check the connection and open the page again."
        />
      )}
      {screen.kind === "notThem" && (
        <Notice
          heading={`Only ${screen.shown.customerName} can approve this`}
          text={`${screen.shown.customerName} can approve it by the link the business emails them, or tell the business. Please hand the phone back.`}
        />
      )}
      {screen.kind === "review" && (
        <Review
          shown={screen.shown}
          changed={screen.changed}
          confirmed={screen.confirmed}
          onConfirm={() => setScreen({ ...screen, confirmed: true })}
          onNotThem={() => setScreen({ kind: "notThem", shown: screen.shown })}
          onAgree={async (input) => {
            try {
              await deskCall("handover.accept", {
                fingerprint: screen.shown.fingerprint,
                typedName: input.typedName,
                ...(input.signature ? { signature: input.signature } : {}),
                ...(screen.shown.customerName ? { confirmed: true } : {}),
              });
            } catch (error) {
              if (refused(error)) return;
              throw error;
            }
            finished(screen.shown, "accepted");
          }}
          onDecline={
            screen.shown.act === "approve"
              ? () => setScreen({ kind: "decline", shown: screen.shown })
              : null
          }
        />
      )}
      {screen.kind === "decline" && (
        <Decline
          shown={screen.shown}
          onBack={() =>
            setScreen({ kind: "review", shown: screen.shown, changed: false, confirmed: true })
          }
          onDecline={async (reason) => {
            try {
              await deskCall("handover.decline", {
                fingerprint: screen.shown.fingerprint,
                ...(reason ? { reason } : {}),
                ...(screen.shown.customerName ? { confirmed: true } : {}),
              });
            } catch (error) {
              if (refused(error)) return;
              throw error;
            }
            finished(screen.shown, "declined");
          }}
        />
      )}
      {screen.kind === "done" && (
        <section className="grid gap-3" aria-live="polite">
          <p className="text-sm text-muted-foreground">{screen.business}</p>
          <h1 className="text-2xl font-semibold">{screen.words}</h1>
          <p>A copy is emailed to the customer.</p>
        </section>
      )}
    </main>
  );
}

function Notice({ heading, text }: { heading: string; text: string }) {
  return (
    <section className="grid gap-3">
      <h1 className="text-2xl font-semibold">{heading}</h1>
      <p className="text-muted-foreground">{text}</p>
    </section>
  );
}

/** One value in people's words: a choice's label, money in the currency, a moment in full. */
function valueText(value: ShownValue, currency: string): string {
  if (value.value === null || value.value === "") return "—";
  if (value.text) return value.text;
  if (value.type === "currency" && typeof value.value === "number") {
    return formatMajor(value.value, currency);
  }
  if (value.type === "datetime" && typeof value.value === "string") {
    return formatDayTime(value.value);
  }
  if (typeof value.value === "boolean") return value.value ? "Yes" : "No";
  return String(value.value);
}

function Shown({ snapshot }: { snapshot: Snapshot }) {
  const currency = snapshot.currency;
  return (
    <div className="grid gap-4" data-testid="handover-shown">
      <dl className="grid gap-3">
        {snapshot.from.map((from) => (
          <div key={from.relation} className="grid gap-0.5">
            <dt className="text-sm text-muted-foreground">{from.label}</dt>
            <dd>
              {from.fields
                .map((f) => valueText(f, currency))
                .filter((t) => t !== "—")
                .join(", ") || "—"}
            </dd>
          </div>
        ))}
        {snapshot.fields.map((field) => (
          <div key={field.name} className="grid gap-0.5">
            <dt className="text-sm text-muted-foreground">{field.label}</dt>
            <dd className="whitespace-pre-wrap">{valueText(field, currency)}</dd>
          </div>
        ))}
      </dl>
      {snapshot.lists.map((list) => (
        <section key={list.name} className="grid gap-2" aria-label={list.label}>
          <h2 className="text-lg font-semibold">{list.label}</h2>
          {list.items.length ? (
            <ul className="grid gap-2">
              {list.items.map((item) => (
                <li key={item.id} className="rounded-md border p-3">
                  <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                    {item.fields.map((f) => (
                      <div key={f.name} className="contents">
                        <dt className="text-muted-foreground">{f.label}</dt>
                        <dd>{valueText(f, currency)}</dd>
                      </div>
                    ))}
                  </dl>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">None.</p>
          )}
          {list.total ? (
            <p className="text-lg font-semibold">
              {list.total.minor === null
                ? "Charged at the job's rates"
                : `Total: ${formatMinor(list.total.minor, list.total.currency)}`}
            </p>
          ) : null}
        </section>
      ))}
    </div>
  );
}

function Review({
  shown,
  changed,
  confirmed,
  onConfirm,
  onNotThem,
  onAgree,
  onDecline,
}: {
  shown: Shown;
  changed: boolean;
  confirmed: boolean;
  onConfirm: () => void;
  onNotThem: () => void;
  onAgree: (input: AgreeInput) => Promise<void>;
  onDecline: (() => void) | null;
}) {
  return (
    <section className="grid gap-6" aria-labelledby="review-heading">
      <header className="grid gap-1">
        <p className="text-sm text-muted-foreground">{shown.business}</p>
        <h1 id="review-heading" className="text-2xl font-semibold">
          {shown.title ?? shown.label}
        </h1>
        <p className="text-sm text-muted-foreground">
          {shown.label} · started by {shown.startedBy}
          {shown.copyTo ? ` · a copy goes to ${shown.copyTo}` : ""}
        </p>
      </header>
      {changed ? (
        <p role="status" className="rounded-md border p-3">
          This changed since it was shown. Look again.
        </p>
      ) : null}
      <Shown snapshot={shown.snapshot} />
      {confirmed ? (
        <Agree
          key={`${shown.wording.id}:${shown.fingerprint}`}
          version={shown.wording}
          submitLabel={shown.act === "approve" ? "Approve" : "Sign off"}
          onAgree={onAgree}
          {...(onDecline ? { secondary: { label: "Decline", onClick: onDecline } } : {})}
        />
      ) : (
        <section className="grid gap-3 rounded-md border p-4" aria-labelledby="confirm-heading">
          <h2 id="confirm-heading" className="text-xl font-semibold">
            Are you {shown.customerName}?
          </h2>
          <p>
            Only {shown.customerName} can approve this change, because it adds to what the work
            costs.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="lg" onClick={onConfirm}>
              Yes, I am {shown.customerName}
            </Button>
            <Button size="lg" variant="outline" onClick={onNotThem}>
              No
            </Button>
          </div>
        </section>
      )}
    </section>
  );
}

function Decline({
  shown,
  onBack,
  onDecline,
}: {
  shown: Shown;
  onBack: () => void;
  onDecline: (reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onDecline(reason.trim());
    } catch {
      setError("That did not go through. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Form onSubmit={submit} className="grid gap-4" aria-labelledby="decline-heading">
      <p className="text-sm text-muted-foreground">{shown.business}</p>
      <h1 id="decline-heading" className="text-2xl font-semibold">
        Decline {shown.title ?? "this change"}?
      </h1>
      <p>The work is not done. The business is told, and a copy is emailed to the customer.</p>
      <Field need="optional" className="grid gap-2">
        <FieldLabel htmlFor="decline-reason">Why</FieldLabel>
        <Textarea
          id="decline-reason"
          value={reason}
          maxLength={1000}
          onChange={(e) => setReason(e.target.value)}
        />
        {error ? <FieldError>{error}</FieldError> : null}
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="destructive" disabled={busy}>
          {busy ? "Saving…" : "Decline the change"}
        </Button>
        <Button type="button" variant="outline" onClick={onBack} disabled={busy}>
          Back
        </Button>
      </div>
    </Form>
  );
}
