// The timetable in the gym's app (stage 31a, decision 9; drawn by ClassesView, ClassView and
// BookingView, stage 96 step 8): book and cancel with the membership or pass a member already
// holds. Nothing is bought here: a member with nothing to spend is told so by the host, and buys on
// the website. Whether booking is open, the places left and whether a cancel is in time are the
// host's answers, shown as they come. A parent the gym linked to a child picks who they are booking
// for (ADR 0540); the child's own membership or pass pays.
//
// What must be agreed to first (stage 44) is the host's answer too: when "Book" is refused with
// it, the documents are shown over the screen (the native-agree block's step), agreed to one by
// one, and "Book" is tried again.
//
// Not designed yet (stage 96 step 8's Status), so the old screen's way stays around the views:
// booking for a child, the host's answer after a press, the cancel's question (Confirm cancel or
// Keep it), the agreements step, loading and a failed load.
import {
  type AgreementsHooks,
  type AgreementsOutcome,
  purchaseErrorWords,
  type RefusedDocument,
  withAgreements,
} from "@composable-os/client";
import type {
  BookingsHooks,
  BookResult,
  MyBooking,
  TimetableClass,
} from "@composable-os/pack-bookings/client";
import {
  bookedAtLabel,
  bookingFor,
  byDay,
  cancelByLabel,
  classTime,
  lengthAndCoach,
  nearDay,
  placesLabel,
  refusalMessage,
  timeAndTitle,
  waitingFor,
  waitlistPlace,
} from "@composable-os/pack-bookings/client";
import { type ReactNode, useState } from "react";
import { View } from "react-native";
import { AgreementStepModal } from "../native-agree/agreement-step.tsx";
import { Button } from "../native-base/button.tsx";
import { Text } from "../native-base/text.tsx";
import { BookingView } from "./booking-view.tsx";
import { ClassView } from "./class-view.tsx";
import { ClassesView, type ClassesViewProps } from "./classes-view.tsx";

type Hooks = Pick<
  BookingsHooks,
  "useTimetable" | "useMyBookings" | "useBook" | "useCancel" | "useFamily"
>;

/** The agreements hooks the inline step uses. */
export type TimetableAgreements = Pick<AgreementsHooks, "useDue" | "useAccept">;

/** When a cancel fails with no answer to show (offline, the host down): it can be tried again. */
const CANCEL_FAILED = "We could not cancel that just now. Check the connection and try again.";

/** A class's status in the list: booked, the waitlist place, or its places. */
function statusOf(klass: TimetableClass, bookings: readonly MyBooking[] | undefined): string {
  if (bookingFor(klass.id, bookings)) return "Booked";
  const waiting = waitingFor(klass.id, bookings);
  if (waiting) return waitlistPlace(waiting.position);
  return placesLabel(klass.places);
}

/** The classes view's props: the next class booked (else the next class), then the days. */
export function classesProps(
  classes: readonly TimetableClass[],
  bookings: readonly MyBooking[] | undefined,
  open: (klass: TimetableClass) => void,
): ClassesViewProps {
  const next = classes.find((k) => bookingFor(k.id, bookings)) ?? classes[0];
  return {
    className: next?.title ?? "",
    line: next
      ? [classTime(next), next.staffMember?.name, statusOf(next, bookings)]
          .filter(Boolean)
          .join(" · ")
      : "",
    // The hero's kicker: the day of the next one ("Today", "Tomorrow", "Thu 10 Dec").
    when: next?.startsAt ? nearDay(next.startsAt, next.timeZone) : "",
    nativeHeroPress: next ? () => open(next) : undefined,
    // The same hero in the no-signal and undo states (the view names each state's press).
    nativeHeroPress2: next ? () => open(next) : undefined,
    // Not built yet: the booked message with its undo (the undo state; stage 96 step 8's Status).
    message: "",
    action: "",
    nativeNoticeBarNoticeOnAction: undefined,
    // Not built yet: classes kept from the last read while there is no signal (its time).
    time: "",
    timeZone: next?.timeZone ?? null,
    groupHeadings: byDay(classes).map((day) => ({
      id: day.date,
      day: day.label,
      count: String(day.items.length),
      itemRows: day.items.map((klass, i) => {
        const mine = Boolean(bookingFor(klass.id, bookings) || waitingFor(klass.id, bookings));
        return {
          id: klass.id,
          title: timeAndTitle(klass),
          lengthAndCoach: lengthAndCoach(klass, klass.staffMember?.name, klass.stream?.name),
          status: statusOf(klass, bookings),
          // A status draws quiet or strong, never both.
          hasStatus: !mine,
          strongStatus: mine,
          divider: i > 0,
          onPress: () => open(klass),
        };
      }),
    })),
  };
}

export function TimetableScreen({
  bookings,
  agreements,
}: {
  bookings: Hooks;
  /** For what must be agreed to first, shown inline. Without it, the refusal is only named. */
  agreements?: TimetableAgreements;
}) {
  const timetable = bookings.useTimetable({});
  const family = bookings.useFamily();
  const people = family.data?.people ?? [];
  const [personId, setPersonId] = useState<string | null>(null);
  const chosen = people.find((p) => p.personId === personId && !p.self);
  const mine = bookings.useMyBookings(chosen ? { personId: chosen.personId } : {});
  const book = bookings.useBook();
  const cancel = bookings.useCancel();
  const [message, setMessage] = useState<string | null>(null);
  // The class opened (its own page), and a cancel the host has answered for, to confirm.
  const [openId, setOpenId] = useState<string | null>(null);
  const [preview, setPreview] = useState<{
    bookingId: string;
    state: "cancelled" | "late_cancelled";
    message: string;
  } | null>(null);
  // What the host said must be agreed to first, for which class.
  const [due, setDue] = useState<{ klass: TimetableClass; documents: RefusedDocument[] } | null>(
    null,
  );
  const forPerson = chosen ? { id: chosen.personId, name: chosen.name } : null;
  const done = (text: string) => {
    setMessage(text);
    timetable.refetch?.();
    mine.refetch?.();
  };

  /** Books; `said` is what agreeing just now told them (where the copy went), said first. */
  async function bookIt(klass: TimetableClass, said: string | null = null) {
    const name = klass.title ?? "Class";
    const first = said ? `${said} ` : "";
    let outcome: AgreementsOutcome<BookResult>;
    try {
      outcome = await withAgreements(() =>
        book.mutateAsync({
          classId: klass.id,
          ...(forPerson ? { forPersonId: forPerson.id } : {}),
        }),
      );
    } catch (error) {
      done(
        `${first}${purchaseErrorWords(error) ?? "We could not book that just now. Try again soon."}`,
      );
      return;
    }
    if (outcome.kind === "due") {
      if (agreements) setDue({ klass, documents: outcome.documents });
      else {
        done(
          `Something must be agreed to first: ${outcome.documents.map((d) => d.title).join(", ")}.`,
        );
      }
      return;
    }
    if (outcome.kind === "minor_payer") {
      done(outcome.message);
      return;
    }
    const result = outcome.value;
    done(
      first +
        (result.result === "booked"
          ? `Booked${forPerson ? ` for ${forPerson.name}` : ""}: ${name}, ${classTime(klass)}.`
          : result.result === "waiting"
            ? `${name}: ${result.message}`
            : refusalMessage(result, klass.timeZone)),
    );
  }

  async function askCancel(klass: TimetableClass, booking: MyBooking) {
    let asked: Awaited<ReturnType<typeof cancel.mutateAsync>>;
    try {
      asked = await cancel.mutateAsync({ bookingId: booking.id });
    } catch {
      done(CANCEL_FAILED);
      return;
    }
    if (asked.result === "refused") done(refusalMessage(asked, klass.timeZone));
    else setPreview({ bookingId: booking.id, state: asked.state, message: asked.message });
  }

  async function confirmCancel(klass: TimetableClass) {
    if (!preview) return;
    let result: Awaited<ReturnType<typeof cancel.mutateAsync>>;
    try {
      result = await cancel.mutateAsync({
        bookingId: preview.bookingId,
        confirm: true,
        expect: preview.state,
      });
    } catch {
      done(CANCEL_FAILED);
      return;
    }
    setPreview(null);
    done(
      result.result === "refused"
        ? refusalMessage(result, klass.timeZone)
        : `${klass.title ?? "Class"}: ${result.message}`,
    );
  }

  const classes = timetable.data?.classes ?? [];
  const opened = classes.find((k) => k.id === openId);
  const booking = opened ? bookingFor(opened.id, mine.data?.bookings) : undefined;
  const back = () => {
    setOpenId(null);
    setPreview(null);
  };
  let view: ReactNode;
  if (opened && booking) {
    view = (
      <BookingView
        className={opened.title ?? "Class"}
        when={classTime(opened)}
        bookingsBack={back}
        value={opened.staffMember?.name ?? ""}
        value2={opened.room?.name ?? ""}
        value3={bookedAtLabel(booking)}
        value4={cancelByLabel(booking)}
        cancelPress={() => void askCancel(opened, booking)}
        // Not built yet: the late cancel drawn as its own state (when it was booked, since when a
        // cancel is late, and what it costs; stage 96 step 8's Status). The host's answer says it.
        value5=""
        timeZone={opened.timeZone ?? null}
        summary=""
        cancelLatePress={() => void askCancel(opened, booking)}
      />
    );
  } else if (opened) {
    view = (
      <ClassView
        className={opened.title ?? "Class"}
        when={classTime(opened)}
        classesBack={back}
        value={opened.staffMember?.name ?? ""}
        value2={opened.room?.name ?? ""}
        value3={
          opened.places.status === "sold_out" ? "Full" : String(opened.places.available ?? "")
        }
        // Until when a cancel would be free: the host answers it for a booking only, not for a
        // class not yet booked (stage 96 step 8's Status, waiting data).
        value4=""
        // What would pay for the class is not given by the host before booking (stage 96 step 8's
        // Status, waiting data): the words name what a member holds.
        membershipName="your membership or pass"
        bookPress={() => void bookIt(opened)}
        // Not built yet: a class the membership does not cover, the waitlist's join and leave as
        // states of their own (stage 96 step 8's Status); "Book" answers for each today.
        time=""
        // Memberships are bought on the website (decision 9): the app has no page to open yet.
        seeMembershipsPress={() => undefined}
        leaveWaitlistPress={() => {
          const waiting = waitingFor(opened.id, mine.data?.bookings);
          if (waiting) void askCancel(opened, waiting);
        }}
        joinWaitlistPress={() => void bookIt(opened)}
      />
    );
  } else if (timetable.data) {
    view = (
      <ClassesView
        {...classesProps(classes, mine.data?.bookings, (klass) => {
          setOpenId(klass.id);
          setMessage(null);
        })}
      />
    );
  } else view = null;

  return (
    <View style={{ flex: 1 }}>
      {/* Not designed yet: booking for a child (ADR 0540). */}
      {people.length > 1 && !opened ? (
        <View>
          <Text>Booking for</Text>
          {people.map((person) => (
            <Button
              key={person.personId}
              label={person.self ? "Me" : person.name}
              quiet={(chosen?.personId ?? null) !== (person.self ? null : person.personId)}
              onPress={() => {
                setPersonId(person.self ? null : person.personId);
                setMessage(null);
                setPreview(null);
              }}
            />
          ))}
        </View>
      ) : null}
      {/* Not designed yet: the host's answer after a press. */}
      {message ? <Text accessibilityRole="alert">{message}</Text> : null}
      {timetable.isPending ? (
        <Text tone="muted" accessibilityRole="progressbar">
          Loading the timetable…
        </Text>
      ) : null}
      {timetable.error ? (
        <Text accessibilityRole="alert">We could not load the timetable.</Text>
      ) : null}
      {/* Not designed yet: the cancel's question, in time or late, as the host says it. */}
      {opened && preview ? (
        <View>
          <Text>{preview.message}</Text>
          <Button
            label="Confirm cancel"
            busy={cancel.isPending}
            onPress={() => void confirmCancel(opened)}
          />
          <Button label="Keep it" quiet onPress={() => setPreview(null)} />
        </View>
      ) : null}
      {due && agreements ? (
        // On a screen of its own, over the list: a signature is never drawn inside a scroll.
        <AgreementStepModal
          agreements={agreements}
          documents={due.documents}
          continueLabel="Agree and book"
          onCancel={() => setDue(null)}
          onAgreed={(said) => {
            const { klass } = due;
            setDue(null);
            void bookIt(klass, said);
          }}
        />
      ) : null}
      {view}
    </View>
  );
}
