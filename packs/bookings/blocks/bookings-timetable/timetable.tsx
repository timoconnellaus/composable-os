// The timetable for a gym's site (stage 31a): the week's classes, and for a signed-in member a
// Book or Cancel button on each. A parent the gym linked to a child picks who they are booking
// for (ADR 0540); the child's own membership or pass pays. A member with nothing to spend on a
// class may pay for it instead (a drop-in, when the app passes `payReturnUrl`; web only). Whether
// booking is open, whether the gym books a class, the places left, whether a cancel is in time
// and what it spends are the host's: this shows its answers.
//
// What must be agreed to first (stage 44: a waiver, a health form, a new version to agree to
// again) is the host's answer too: when "Book" or "Pay" is refused with it, the documents are shown
// inline in the class's row (the web-agree block's step), then it is tried again. A child's are
// agreed to by the parent booking for them; a member a parent agrees for is told so.
import {
  type AgreementsHooks,
  type AgreementsOutcome,
  forgetAfter,
  purchaseErrorWords,
  type RefusedDocument,
  withAgreements,
} from "@composable-os/client";
import type {
  BookingsHooks,
  BookResult,
  BuyResult,
  TimetableClass,
} from "@composable-os/pack-bookings/client";
import {
  bookingFor,
  classTime,
  placesLabel,
  refusalMessage,
} from "@composable-os/pack-bookings/client";
import { useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { MemberAgreementStep } from "../web-agree/agreement-step.tsx";

/** The agreements hooks the inline step uses. */
export type TimetableAgreements = Pick<AgreementsHooks, "useDue" | "useAccept">;

type Hooks = Pick<
  BookingsHooks,
  "useTimetable" | "useMyBookings" | "useBook" | "useCancel" | "useFamily" | "useBuy"
>;

export function Timetable({
  bookings,
  agreements,
  from,
  to,
  payReturnUrl,
}: {
  bookings: Hooks;
  /** For what must be agreed to first, shown inline. Without it, the refusal is only named. */
  agreements?: TimetableAgreements;
  /** The first moment shown (ISO 8601); the host's default is now. */
  from?: string;
  to?: string;
  /** Where the payment provider sends a member back after paying for a class (a drop-in). */
  payReturnUrl?: string;
}) {
  const timetable = bookings.useTimetable({ ...(from ? { from } : {}), ...(to ? { to } : {}) });
  const family = bookings.useFamily();
  const people = family.data?.people ?? [];
  // Whose bookings are shown and made: the member's own unless they pick a child.
  const [personId, setPersonId] = useState<string | null>(null);
  const forId = useId();
  const chosen = people.find((p) => p.personId === personId && !p.self);
  const mine = bookings.useMyBookings(chosen ? { personId: chosen.personId } : {});
  const [message, setMessage] = useState<string | null>(null);
  if (timetable.isPending) return <p aria-busy="true">Loading the timetable…</p>;
  if (timetable.error || !timetable.data) {
    return <FieldError>We could not load the timetable. Try again soon.</FieldError>;
  }
  const refresh = () => {
    timetable.refetch?.();
    mine.refetch?.();
  };
  return (
    <section className="grid gap-4" aria-label="Timetable">
      {people.length > 1 ? (
        <Field className="gap-1 text-sm">
          <FieldLabel htmlFor={forId}>Booking for</FieldLabel>
          <Select
            value={chosen?.personId ?? ""}
            onValueChange={(value) => {
              setPersonId(value || null);
              setMessage(null);
            }}
            none="Me"
          >
            <SelectTrigger id={forId}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {people
                .filter((person) => !person.self)
                .map((person) => (
                  <SelectItem key={person.personId} value={person.personId}>
                    {person.name}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </Field>
      ) : null}
      {message ? <p role="status">{message}</p> : null}
      {timetable.data.classes.length === 0 ? (
        <EmptyState
          title="No classes in these days"
          noFirstStep="someone-else-adds"
          description="Classes show here once the gym puts them on its timetable."
        />
      ) : null}
      <ul className="grid gap-2">
        {timetable.data.classes.map((klass) => (
          <ClassRow
            // One row per person and class: a cancel previewed for one person is never confirmed
            // for another after "Booking for" changes.
            key={`${chosen?.personId ?? "self"}:${klass.id}`}
            klass={klass}
            booking={bookingFor(klass.id, mine.data?.bookings)}
            forPerson={chosen ? { id: chosen.personId, name: chosen.name } : null}
            bookings={bookings}
            agreements={agreements}
            payReturnUrl={payReturnUrl}
            onDone={(text) => {
              setMessage(text);
              refresh();
            }}
          />
        ))}
      </ul>
    </section>
  );
}

function ClassRow({
  klass,
  booking,
  forPerson,
  bookings,
  agreements,
  onDone,
  payReturnUrl,
}: {
  klass: TimetableClass;
  booking: { id: string } | undefined;
  /** A child the member is booking for, or null for themselves. */
  forPerson: { id: string; name: string } | null;
  bookings: Pick<BookingsHooks, "useBook" | "useCancel" | "useBuy">;
  agreements: TimetableAgreements | undefined;
  onDone: (message: string) => void;
  payReturnUrl: string | undefined;
}) {
  const book = bookings.useBook();
  const cancel = bookings.useCancel();
  const buy = bookings.useBuy();
  // The host said nothing they hold can pay for it: they may pay for this one class.
  const [canPay, setCanPay] = useState(false);
  const [preview, setPreview] = useState<{
    state: "cancelled" | "late_cancelled";
    message: string;
  } | null>(null);
  // What the host said must be agreed to first, and whether booking or paying was refused.
  const [due, setDue] = useState<{ documents: RefusedDocument[]; then: "book" | "pay" } | null>(
    null,
  );
  const name = klass.title ?? "Class";
  const forWhom = forPerson ? { forPersonId: forPerson.id } : {};

  /** What a refusal for agreements becomes: the inline step, or the host's words. */
  function agreementsRefused(outcome: AgreementsOutcome<unknown>, then: "book" | "pay"): boolean {
    if (outcome.kind === "due") {
      if (agreements) setDue({ documents: outcome.documents, then });
      else {
        onDone(
          `Something must be agreed to first: ${outcome.documents.map((d) => d.title).join(", ")}.`,
        );
      }
      return true;
    }
    if (outcome.kind === "minor_payer") {
      onDone(outcome.message);
      return true;
    }
    return false;
  }

  /** Books; `said` is what agreeing just now told them (where the copy went), said first. */
  async function bookIt(said: string | null = null) {
    const first = said ? `${said} ` : "";
    let outcome: AgreementsOutcome<BookResult>;
    try {
      outcome = await withAgreements(() => book.mutateAsync({ classId: klass.id, ...forWhom }));
    } catch (error) {
      onDone(
        `${first}${purchaseErrorWords(error) ?? "We could not book that just now. Try again soon."}`,
      );
      return;
    }
    if (agreementsRefused(outcome, "book") || outcome.kind !== "done") return;
    const done = outcome.value;
    setCanPay(done.result === "refused" && done.reason === "no_use");
    onDone(
      first +
        (done.result === "booked"
          ? `Booked${forPerson ? ` for ${forPerson.name}` : ""}: ${name}, ${classTime(klass)}.`
          : done.result === "waiting"
            ? `${name}: ${done.message}`
            : refusalMessage(done, klass.timeZone)),
    );
  }

  async function pay(said: string | null = null) {
    if (!payReturnUrl) return;
    const first = said ? `${said} ` : "";
    let outcome: AgreementsOutcome<BuyResult>;
    try {
      outcome = await withAgreements(() =>
        forgetAfter(buy.start, { classId: klass.id, ...forWhom }),
      );
    } catch (error) {
      onDone(
        `${first}${purchaseErrorWords(error) ?? "We could not start the payment. Try again soon."}`,
      );
      return;
    }
    if (agreementsRefused(outcome, "pay") || outcome.kind !== "done") return;
    const held = outcome.value;
    if (held.result === "refused") {
      onDone(refusalMessage(held, klass.timeZone));
      return;
    }
    const page = await buy.checkout.mutateAsync({ id: held.orderId, returnUrl: payReturnUrl });
    window.location.assign(page.url);
  }

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3">
      <div className="grid gap-1">
        <strong>{name}</strong>
        <span>{classTime(klass)}</span>
        <span className="text-muted-foreground text-sm">
          {[klass.coach?.name, klass.room?.name, placesLabel(klass.places)]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </div>
      {booking ? (
        preview ? (
          <div className="flex flex-wrap items-center gap-2">
            <span>{preview.message}</span>
            <Button
              variant="destructive"
              disabled={cancel.isPending}
              onClick={async () => {
                const done = await cancel.mutateAsync({
                  bookingId: booking.id,
                  confirm: true,
                  expect: preview.state,
                });
                setPreview(null);
                onDone(
                  done.result === "refused"
                    ? refusalMessage(done, klass.timeZone)
                    : `${name}: ${done.message}`,
                );
              }}
            >
              Confirm cancel
            </Button>
            <Button variant="outline" onClick={() => setPreview(null)}>
              Keep it
            </Button>
          </div>
        ) : (
          <Button
            variant="outline"
            disabled={cancel.isPending}
            onClick={async () => {
              const asked = await cancel.mutateAsync({ bookingId: booking.id });
              if (asked.result === "refused") onDone(refusalMessage(asked, klass.timeZone));
              else setPreview({ state: asked.state, message: asked.message });
            }}
          >
            Cancel {name}
          </Button>
        )
      ) : canPay && payReturnUrl ? (
        <Button disabled={buy.start.isPending || buy.checkout.isPending} onClick={() => void pay()}>
          Pay for {name}
        </Button>
      ) : (
        <Button disabled={book.isPending} onClick={() => void bookIt()}>
          Book {name}
        </Button>
      )}
      {due && agreements ? (
        <div className="basis-full">
          <MemberAgreementStep
            agreements={agreements}
            documents={due.documents}
            continueLabel={due.then === "pay" ? "Agree and pay" : "Agree and book"}
            onCancel={() => setDue(null)}
            onAgreed={(said) => {
              const then = due.then;
              setDue(null);
              void (then === "pay" ? pay(said) : bookIt(said));
            }}
          />
        </div>
      ) : null}
    </li>
  );
}
