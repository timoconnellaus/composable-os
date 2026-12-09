// The timetable for a gym's site (stage 31a; drawn by TimetableView, stage 96 step 8): the week's classes, and for a signed-in member a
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
// What the designs do not draw yet keeps the old screen's way (stage 96 step 8, "not designed
// yet" in its Status): the Booking-for choice, the host's answer after a press, the agreements step,
// and the cancel's question are shown around the view until the design editor draws them.
import {
  type AgreementsHooks,
  type AgreementsOutcome,
  addDays,
  dateIn,
  forgetAfter,
  formatClock,
  formatDay,
  formatMinutes,
  purchaseErrorWords,
  type RefusedDocument,
  todayIn,
  withAgreements,
} from "@composable-os/client";
import type {
  BookingsHooks,
  BookResult,
  BuyResult,
  MyBooking,
  TimetableClass,
} from "@composable-os/pack-bookings/client";
import {
  bookingFor,
  classTime,
  placesLabel,
  refusalMessage,
} from "@composable-os/pack-bookings/client";
import { useId, useState } from "react";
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
import {
  TimetableView,
  type TimetableViewProps,
  type TimetableViewQueueGroup,
  type TimetableViewRowAction,
} from "./timetable-view.tsx";

/** The agreements hooks the inline step uses. */
export type TimetableAgreements = Pick<AgreementsHooks, "useDue" | "useAccept">;

type Hooks = Pick<
  BookingsHooks,
  "useTimetable" | "useMyBookings" | "useBook" | "useCancel" | "useFamily" | "useBuy"
>;

/** A cancel the host has answered "in time" or "late" for, waiting for the member to confirm. */
type Preview = { classId: string; state: "cancelled" | "late_cancelled"; message: string };

/** What pressing a row's action does, by class. */
export interface TimetableHandlers {
  book(klass: TimetableClass): void;
  pay(klass: TimetableClass): void;
  cancel(klass: TimetableClass, booking: MyBooking): void;
  confirmCancel(klass: TimetableClass, booking: MyBooking, preview: Preview): void;
  keep(): void;
}

/** A day's heading: "Today, Tue 8 Dec", "Tomorrow, Wed 9 Dec", "Thu 10 Dec". */
function dayHeading(date: string, zone: string | null): string {
  const today = todayIn(zone);
  const day = formatDay(date, { weekday: "short", year: false });
  if (date === today) return `Today, ${day}`;
  if (date === addDays(today, 1)) return `Tomorrow, ${day}`;
  return day;
}

/** An ordinal for a waitlist place: 1st, 2nd, 3rd, 4th. */
function ordinal(n: number): string {
  const rest = n % 100;
  if (rest >= 11 && rest <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}

/** The view's props from the timetable, the person's bookings and what is being asked. */
export function timetableProps(
  data: {
    classes: readonly TimetableClass[];
    bookings: readonly MyBooking[] | undefined;
    who: string;
    payable: ReadonlySet<string>;
    canPay: boolean;
    preview: Preview | null;
    busy: boolean;
  },
  on: TimetableHandlers,
): TimetableViewProps {
  const groups: TimetableViewQueueGroup[] = [];
  for (const klass of data.classes) {
    const date = dateIn(klass.startsAt, klass.timeZone);
    let group = groups.find((g) => g.id === date);
    if (!group) {
      group = { id: date, count: 0, label: dayHeading(date, klass.timeZone), workRows: [] };
      groups.push(group);
    }
    const name = klass.title ?? "Class";
    const booked = bookingFor(klass.id, data.bookings);
    const waiting = data.bookings?.find((b) => b.classId === klass.id && b.state === "waiting");
    const minutes =
      klass.startsAt && klass.endsAt
        ? (Date.parse(klass.endsAt) - Date.parse(klass.startsAt)) / 60_000
        : null;
    const action = (
      id: string,
      label: string,
      named: string,
      onClick: () => void,
    ): TimetableViewRowAction => ({
      id,
      label,
      rowActionPress: { buttonPress: { onClick, disabled: data.busy, "aria-label": named } },
    });
    let rowActions: TimetableViewRowAction[];
    if (booked && data.preview?.classId === klass.id) {
      const preview = data.preview;
      rowActions = [
        action("confirm", "Confirm cancel", "Confirm cancel", () =>
          on.confirmCancel(klass, booked, preview),
        ),
        action("keep", "Keep it", "Keep it", on.keep),
      ];
    } else if (booked)
      rowActions = [action("cancel", "Cancel", `Cancel ${name}`, () => on.cancel(klass, booked))];
    else if (waiting) rowActions = [];
    else if (data.canPay && data.payable.has(klass.id))
      rowActions = [action("pay", "Pay", `Pay for ${name}`, () => on.pay(klass))];
    else rowActions = [action("book", "Book", `Book ${name}`, () => on.book(klass))];
    group.workRows.push({
      id: klass.id,
      divider: group.workRows.length > 0,
      title: [formatClock(klass.startsAt, klass.timeZone), name].filter(Boolean).join(" · "),
      fact1: [formatMinutes(minutes), klass.staffMember?.name].filter(Boolean).join(" · "),
      fact2: booked
        ? "Booked"
        : waiting
          ? `Full · you are ${ordinal(waiting.position ?? 1)} on the waitlist`
          : placesLabel(klass.places),
      hasFact2: true,
      strongFact2: Boolean(booked || waiting),
      hasAction: rowActions.length > 0,
      rowActions,
    });
    group.count = group.workRows.length;
  }
  return { summary: data.who, queueGroups: groups, summary2: "", className: "" };
}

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
  const self = people.find((p) => p.self);
  const mine = bookings.useMyBookings(chosen ? { personId: chosen.personId } : {});
  const book = bookings.useBook();
  const cancel = bookings.useCancel();
  const buy = bookings.useBuy();
  const [message, setMessage] = useState<string | null>(null);
  // The classes the host said nothing they hold can pay for: they may pay for that one class.
  const [payable, setPayable] = useState<ReadonlySet<string>>(new Set());
  const [preview, setPreview] = useState<Preview | null>(null);
  // What the host said must be agreed to first, for which class, and whether booking or paying.
  const [due, setDue] = useState<{
    klass: TimetableClass;
    documents: RefusedDocument[];
    then: "book" | "pay";
  } | null>(null);
  if (timetable.isPending) return <p aria-busy="true">Loading the timetable…</p>;
  if (timetable.error || !timetable.data) {
    return <FieldError>We could not load the timetable. Try again soon.</FieldError>;
  }
  const forPerson = chosen ? { id: chosen.personId, name: chosen.name } : null;
  const forWhom = forPerson ? { forPersonId: forPerson.id } : {};
  const done = (text: string) => {
    setMessage(text);
    timetable.refetch?.();
    mine.refetch?.();
  };

  /** What a refusal for agreements becomes: the inline step, or the host's words. */
  function agreementsRefused(
    klass: TimetableClass,
    outcome: AgreementsOutcome<unknown>,
    then: "book" | "pay",
  ): boolean {
    if (outcome.kind === "due") {
      if (agreements) setDue({ klass, documents: outcome.documents, then });
      else {
        done(
          `Something must be agreed to first: ${outcome.documents.map((d) => d.title).join(", ")}.`,
        );
      }
      return true;
    }
    if (outcome.kind === "minor_payer") {
      done(outcome.message);
      return true;
    }
    return false;
  }

  /** Books; `said` is what agreeing just now told them (where the copy went), said first. */
  async function bookIt(klass: TimetableClass, said: string | null = null) {
    const name = klass.title ?? "Class";
    const first = said ? `${said} ` : "";
    let outcome: AgreementsOutcome<BookResult>;
    try {
      outcome = await withAgreements(() => book.mutateAsync({ classId: klass.id, ...forWhom }));
    } catch (error) {
      done(
        `${first}${purchaseErrorWords(error) ?? "We could not book that just now. Try again soon."}`,
      );
      return;
    }
    if (agreementsRefused(klass, outcome, "book") || outcome.kind !== "done") return;
    const result = outcome.value;
    const noUse = result.result === "refused" && result.reason === "no_use";
    setPayable((was) => {
      const next = new Set(was);
      if (noUse) next.add(klass.id);
      else next.delete(klass.id);
      return next;
    });
    done(
      first +
        (result.result === "booked"
          ? `Booked${forPerson ? ` for ${forPerson.name}` : ""}: ${name}, ${classTime(klass)}.`
          : result.result === "waiting"
            ? `${name}: ${result.message}`
            : refusalMessage(result, klass.timeZone)),
    );
  }

  async function pay(klass: TimetableClass, said: string | null = null) {
    if (!payReturnUrl) return;
    const first = said ? `${said} ` : "";
    let outcome: AgreementsOutcome<BuyResult>;
    try {
      outcome = await withAgreements(() =>
        forgetAfter(buy.start, { classId: klass.id, ...forWhom }),
      );
    } catch (error) {
      done(
        `${first}${purchaseErrorWords(error) ?? "We could not start the payment. Try again soon."}`,
      );
      return;
    }
    if (agreementsRefused(klass, outcome, "pay") || outcome.kind !== "done") return;
    const held = outcome.value;
    if (held.result === "refused") {
      done(refusalMessage(held, klass.timeZone));
      return;
    }
    const page = await buy.checkout.mutateAsync({ id: held.orderId, returnUrl: payReturnUrl });
    window.location.assign(page.url);
  }

  const props = timetableProps(
    {
      classes: timetable.data.classes,
      bookings: mine.data?.bookings,
      who: (chosen ?? self)?.name ?? "",
      payable,
      canPay: Boolean(payReturnUrl),
      preview,
      busy: book.isPending || cancel.isPending || buy.start.isPending || buy.checkout.isPending,
    },
    {
      book: (klass) => void bookIt(klass),
      pay: (klass) => void pay(klass),
      async cancel(klass, booking) {
        const asked = await cancel.mutateAsync({ bookingId: booking.id });
        if (asked.result === "refused") done(refusalMessage(asked, klass.timeZone));
        else {
          setPreview({ classId: klass.id, state: asked.state, message: asked.message });
          setMessage(asked.message);
        }
      },
      async confirmCancel(klass, booking, asked) {
        const result = await cancel.mutateAsync({
          bookingId: booking.id,
          confirm: true,
          expect: asked.state,
        });
        setPreview(null);
        done(
          result.result === "refused"
            ? refusalMessage(result, klass.timeZone)
            : `${klass.title ?? "Class"}: ${result.message}`,
        );
      },
      keep() {
        setPreview(null);
        setMessage(null);
      },
    },
  );

  return (
    <section className="grid gap-4" aria-label="Timetable">
      {/* Not designed yet: booking for a child (ADR 0540). */}
      {people.length > 1 ? (
        <Field className="gap-1 text-sm">
          <FieldLabel htmlFor={forId}>Booking for</FieldLabel>
          <Select
            value={chosen?.personId ?? ""}
            onValueChange={(value) => {
              setPersonId(value || null);
              setMessage(null);
              // A cancel asked for one person is never confirmed for another.
              setPreview(null);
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
      {/* Not designed yet: the host's answer after a press (and the cancel's question). */}
      {message ? <p role="status">{message}</p> : null}
      {/* Not designed yet: what must be agreed to before booking or paying. */}
      {due && agreements ? (
        <MemberAgreementStep
          agreements={agreements}
          documents={due.documents}
          continueLabel={due.then === "pay" ? "Agree and pay" : "Agree and book"}
          onCancel={() => setDue(null)}
          onAgreed={(said) => {
            const { klass, then } = due;
            setDue(null);
            void (then === "pay" ? pay(klass, said) : bookIt(klass, said));
          }}
        />
      ) : null}
      {timetable.data.classes.length === 0 ? (
        <EmptyState title="No classes in these days." />
      ) : null}
      <TimetableView {...props} />
    </section>
  );
}
