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
// A class for some ages says so (stage 144), and needs a date of birth: with none held, it is asked
// for here, once, and the booking goes on.
// A class's row opens its dialog (26969: Book), or for a full class the waitlist's (26648: Join
// the waitlist, the host's book with its waitlist).
// What the designs do not draw yet keeps the old screen's way (stage 96 step 8, "not designed
// yet" in its Status): the Booking-for choice, the host's answer after a press, the agreements step,
// and the cancel's question are shown around the view until the design editor draws them.
import {
  type AgeRefusal,
  type AgreementsHooks,
  type AgreementsOutcome,
  ageRefusal,
  asksBirthDate,
  forgetAfter,
  locationOn,
  locationsToPick,
  type PayingOrder,
  purchaseErrorWords,
  type RefusedDocument,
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
  byDay,
  cancelFreeLabel,
  classTime,
  lengthAndCoach,
  nextOpening,
  opensLabel,
  placesAndWaiting,
  placesOfLabel,
  refusalMessage,
  timeAndTitle,
  waitingFor,
  waitlistCloses,
  waitlistPlace,
  whereLabel,
} from "@composable-os/pack-bookings/client";
import { useEffect, useId, useState } from "react";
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
import { BirthDateStep } from "../web-birth-date/birth-date-step.tsx";
import { type PayHooks, PayOrder } from "../web-pay/pay.tsx";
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
  | "useTimetable"
  | "useMyBookings"
  | "useBook"
  | "useCancel"
  | "useFamily"
  | "useBuy"
  | "useGiveBirthDate"
  | "useLocations"
>;

/** A cancel the host has answered "in time" or "late" for, waiting for the member to confirm. */
type Preview = { classId: string; state: "cancelled" | "late_cancelled"; message: string };

/** What pressing a row's action does, by class. */
export interface TimetableHandlers {
  /** A class's row pressed: its dialog (26969), or the waitlist's when it is full (26648). */
  open(klass: TimetableClass): void;
  close(): void;
  book(klass: TimetableClass): void;
  pay(klass: TimetableClass): void;
  cancel(klass: TimetableClass, booking: MyBooking): void;
  confirmCancel(klass: TimetableClass, booking: MyBooking, preview: Preview): void;
  keep(): void;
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
    /** The class whose dialog is open. */
    opened?: TimetableClass | null;
  },
  on: TimetableHandlers,
): TimetableViewProps {
  const opened = data.opened ?? null;
  // Full is the host's answer (its places); joining its waitlist is the host's too (x.bookings.book).
  const full = opened?.places.status === "sold_out";
  const coach = opened?.staffMember?.name;
  const room = opened && whereLabel(opened);
  const where = [coach ? `with ${coach}` : "", room ? `in ${room}` : ""].filter(Boolean).join(", ");
  const said = opened ? [classTime(opened), where].filter(Boolean).join(" ") : "";
  // Not open for them yet: the class says when, and offers nothing to press.
  const opens = opened ? opensLabel(opened) : "";
  // How many wait and the waitlist's cut-off are the host's (capacity.get), never who waits.
  const waitingNow = opened?.waitlist?.waiting ?? 0;
  const closes = opened ? waitlistCloses(opened) : "";
  return {
    summary: data.who,
    queueGroups: byDay(data.classes).map((day) => timetableGroup(day, data, on)),
    open: Boolean(opened) && (!full || Boolean(opens)),
    join: Boolean(opened) && full && !opens,
    canBook: !opens,
    className: opened?.title ?? "",
    summary2: opened
      ? full && !opens
        ? `${said}. ${waitingNow ? `${waitingNow} waiting. ` : ""}A place that comes free ${closes ? `before ${closes}` : "in time"} is booked for you, and you get an email.`
        : [said, opens, opened.ages, placesOfLabel(opened.places), cancelFreeLabel(opened)]
            .filter(Boolean)
            .map((s) => `${s}.`)
            .join(" ")
      : "",
    closePress: { onClick: on.close },
    bookPress: { disabled: data.busy, onClick: () => opened && on.book(opened) },
    joinWaitlistPress: { disabled: data.busy, onClick: () => opened && on.book(opened) },
    dialogOnOpenChange: (open: boolean) => {
      if (!open) on.close();
    },
  };
}

/** A row pressed (or Enter on it) opens its class. */
function rowPress(klass: TimetableClass, on: TimetableHandlers) {
  return {
    role: "button",
    tabIndex: 0,
    "aria-label": `Open ${klass.title ?? "Class"}`,
    className: "self-stretch cursor-pointer",
    onClick: (event: { target: EventTarget | null; currentTarget: EventTarget }) => {
      // The row's own Book button books; the rest of the row opens.
      if (event.target instanceof Element && event.target.closest("button")) return;
      on.open(klass);
    },
    onKeyDown: (event: {
      key: string;
      target: EventTarget;
      currentTarget: EventTarget;
      preventDefault: () => void;
    }) => {
      if (event.target !== event.currentTarget) return;
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      on.open(klass);
    },
  };
}

/** One day's classes, as the view's group takes them. */
function timetableGroup(
  day: { date: string; label: string; items: TimetableClass[] },
  data: Parameters<typeof timetableProps>[0],
  on: TimetableHandlers,
): TimetableViewQueueGroup {
  const workRows = day.items.map((klass, i) => {
    const name = klass.title ?? "Class";
    const booked = bookingFor(klass.id, data.bookings);
    const waiting = waitingFor(klass.id, data.bookings);
    const opens = opensLabel(klass);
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
    else if (waiting || opens) rowActions = [];
    // A full class has no Book: its row opens the waitlist's question (26648).
    else if (klass.places.status === "sold_out") rowActions = [];
    else if (data.canPay && data.payable.has(klass.id))
      rowActions = [action("pay", "Pay", `Pay for ${name}`, () => on.pay(klass))];
    else rowActions = [action("book", "Book", `Book ${name}`, () => on.book(klass))];
    return {
      id: klass.id,
      divider: i > 0,
      title: timeAndTitle(klass),
      lengthAndCoach: [
        lengthAndCoach(klass, klass.staffMember?.name, klass.stream?.name),
        klass.ages,
      ]
        .filter(Boolean)
        .join(" · "),
      status: booked
        ? "Booked"
        : waiting
          ? `Full · you are ${waitlistPlace(waiting.position)}`
          : opens || placesAndWaiting(klass),
      // A status draws quiet or strong, never both.
      hasFact2: !(booked || waiting),
      strongFact2: Boolean(booked || waiting),
      hasAction: rowActions.length > 0,
      rowActions,
      // A class not booked or waited for opens its dialog when its row is pressed.
      ...(booked || waiting ? {} : { workRowPress: rowPress(klass, on) }),
    };
  });
  return { id: day.date, day: day.label, count: workRows.length, workRows };
}

export function Timetable({
  bookings,
  agreements,
  credit,
  from,
  to,
  payReturnUrl,
}: {
  bookings: Hooks;
  /** For what must be agreed to first, shown inline. Without it, the refusal is only named. */
  agreements?: TimetableAgreements;
  /**
   * For credit and gift cards, used before the card (`createCreditHooks`). Left out, the payment
   * page opens straight away.
   */
  credit?: PayHooks;
  /** The first moment shown (ISO 8601); the host's default is now. */
  from?: string;
  to?: string;
  /** Where the payment provider sends a member back after paying for a class (a drop-in). */
  payReturnUrl?: string;
}) {
  // Which location's classes: the one picked, else the member's home. Nothing with one location.
  const places = bookings.useLocations();
  const [picked, setPicked] = useState<string | null>(null);
  const locations = locationsToPick(places.data?.items);
  const location = locationOn(places.data?.items, picked, places.data?.home);
  const placeId = useId();
  const family = bookings.useFamily();
  const people = family.data?.people ?? [];
  // Whose bookings are shown and made: the member's own unless they pick a child.
  const [personId, setPersonId] = useState<string | null>(null);
  const forId = useId();
  const chosen = people.find((p) => p.personId === personId && !p.self);
  const self = people.find((p) => p.self);
  // Read for whoever is booked for: a child's plan opens a class at its own time.
  const timetable = bookings.useTimetable({
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    ...(location ? { location } : {}),
    ...(chosen ? { forPersonId: chosen.personId } : {}),
  });
  const mine = bookings.useMyBookings(chosen ? { personId: chosen.personId } : {});
  const book = bookings.useBook();
  const cancel = bookings.useCancel();
  const buy = bookings.useBuy();
  const [message, setMessage] = useState<string | null>(null);
  // The classes the host said nothing they hold can pay for: they may pay for that one class.
  const [payable, setPayable] = useState<ReadonlySet<string>>(new Set());
  const [preview, setPreview] = useState<Preview | null>(null);
  const [opened, setOpened] = useState<TimetableClass | null>(null);
  // What the host said must be agreed to first, for which class, and whether booking or paying.
  const [due, setDue] = useState<{
    klass: TimetableClass;
    documents: RefusedDocument[];
    then: "book" | "pay";
  } | null>(null);
  // Drawn again as the next class opens: its Book button is there on the minute.
  const [, redraw] = useState(0);
  const opensIn = nextOpening(timetable.data?.classes);
  useEffect(() => {
    if (opensIn === null) return undefined;
    const timer = setTimeout(() => redraw((n) => n + 1), opensIn + 250);
    return () => clearTimeout(timer);
  }, [opensIn]);
  // The order started, when credit or a gift card may pay some of it first.
  const [paying, setPaying] = useState<PayingOrder | null>(null);
  // Whose date of birth the host needs first, for which class, and whether booking or paying.
  const [needs, setNeeds] = useState<{
    klass: TimetableClass;
    asked: AgeRefusal & { personId: string };
    then: "book" | "pay";
  } | null>(null);
  if (paying && credit && payReturnUrl) {
    return (
      <PayOrder
        credit={credit}
        order={paying}
        returnUrl={payReturnUrl}
        onBack={() => setPaying(null)}
      />
    );
  }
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

  /** A refusal for want of a date of birth: asked for here. */
  function birthDateAsked(klass: TimetableClass, result: unknown, then: "book" | "pay"): boolean {
    const asked = ageRefusal(result);
    if (!asksBirthDate(asked)) return false;
    setMessage(null);
    setNeeds({ klass, asked, then });
    return true;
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
    if (birthDateAsked(klass, result, "book")) return;
    const noUse =
      result.result === "refused" && (result.reason === "no_use" || result.reason === "used_up");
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
            : refusalMessage(result)),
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
    if (birthDateAsked(klass, held, "pay")) return;
    if (held.result === "refused") {
      done(refusalMessage(held));
      return;
    }
    if (credit) {
      setPaying({ id: held.orderId });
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
      opened,
    },
    {
      open: (klass) => {
        setMessage(null);
        setOpened(klass);
      },
      close: () => setOpened(null),
      book: (klass) => {
        setOpened(null);
        void bookIt(klass);
      },
      pay: (klass) => void pay(klass),
      async cancel(klass, booking) {
        const asked = await cancel.mutateAsync({ bookingId: booking.id });
        if (asked.result === "refused") done(refusalMessage(asked));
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
            ? refusalMessage(result)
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
      {location ? (
        <Field className="gap-1 text-sm">
          <FieldLabel htmlFor={placeId}>Location</FieldLabel>
          <Select
            value={location}
            onValueChange={(value) => {
              setPicked(value);
              setMessage(null);
              setPreview(null);
              setOpened(null);
            }}
          >
            <SelectTrigger id={placeId}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {locations.map((l) => (
                <SelectItem key={l.id} value={l.id}>
                  {l.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      ) : null}
      {/* Not designed yet: booking for a child (ADR 0540). */}
      {people.length > 1 ? (
        <Field className="gap-1 text-sm">
          <FieldLabel htmlFor={forId}>Booking for</FieldLabel>
          <Select
            value={chosen?.personId ?? ""}
            onValueChange={(value) => {
              setPersonId(value || null);
              setMessage(null);
              setNeeds(null);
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
      {needs ? (
        <BirthDateStep
          key={`${needs.klass.id}:${needs.asked.personId}`}
          asked={needs.asked}
          hooks={bookings}
          onCancel={() => setNeeds(null)}
          onGiven={() => {
            const { klass, then } = needs;
            setNeeds(null);
            void (then === "pay" ? pay(klass) : bookIt(klass));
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
