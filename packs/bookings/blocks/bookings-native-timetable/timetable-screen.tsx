// The timetable in the gym's app (stage 31a, decision 9; drawn by ClassesView and ClassView, both
// written by hand to match the mock-up the owner agreed, ADR 1770): book and cancel with the
// membership or pass a member already holds. Nothing is bought here: a member with nothing to
// spend is told so by the host, and buys on the website. Whether booking is open, the places left
// and whether a cancel is in time are the host's answers, shown as they come. A parent the gym
// linked to a child picks who they are booking for (ADR 0540); the child's own membership or pass
// pays.
//
// A booking goes through at the press and the list says so with its Undo; a cancel asks first,
// with what the host says it costs. What must be agreed to first (stage 44) is the host's answer
// too: when "Book class" is refused with it, the documents are shown over the screen (the
// native-agree block's step), agreed to one by one, and the booking is tried again.
//
// Not designed yet, so the old screen's way stays around the views: booking for a child, the
// agreements step, loading and a failed load. Not built: a class the membership does not cover
// (the host says so only when a booking is refused) and classes kept while there is no signal.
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
  bookingFor,
  byDay,
  cancelByLabel,
  classTime,
  lengthAndCoach,
  placesLabel,
  placesOf,
  refusalMessage,
  startsLabel,
  timeAndTitle,
  waitingFor,
  waitlistCloses,
  waitlistPlace,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { AgreementStepModal } from "../native-agree/agreement-step.tsx";
import { Button } from "../native-base/button.tsx";
import { Text } from "../native-base/text.tsx";
import { ClassView, type ClassViewAction, type ClassViewFact } from "./class-view.tsx";
import { ClassesView, type ClassesViewDay } from "./classes-view.tsx";

type Hooks = Pick<
  BookingsHooks,
  "useTimetable" | "useMyBookings" | "useBook" | "useCancel" | "useFamily"
>;

/** The agreements hooks the inline step uses. */
export type TimetableAgreements = Pick<AgreementsHooks, "useDue" | "useAccept">;

/** When a cancel fails with no answer to show (offline, the host down): it can be tried again. */
const CANCEL_FAILED = "We could not cancel that just now. Check the connection and try again.";

/** How long the list says what just happened. */
const NOTICE_MS = 8000;

/** A class's status in the list: booked, the waitlist place, or its places. */
function statusOf(klass: TimetableClass, bookings: readonly MyBooking[] | undefined): string {
  if (bookingFor(klass.id, bookings)) return t("gym.bookings.booked");
  const waiting = waitingFor(klass.id, bookings);
  if (waiting) return waitlistPlace(waiting.position);
  return placesLabel(klass.places);
}

/** The timetable's days and their rows, the member's own classes marked. */
export function classDays(
  classes: readonly TimetableClass[],
  bookings: readonly MyBooking[] | undefined,
  open: (klass: TimetableClass) => void,
): ClassesViewDay[] {
  return byDay(classes).map((day) => ({
    id: day.date,
    label: day.label,
    rows: day.items.map((klass) => ({
      id: klass.id,
      title: timeAndTitle(klass),
      detail: lengthAndCoach(klass, klass.staffMember?.name, klass.stream?.name),
      status: statusOf(klass, bookings),
      mine: Boolean(bookingFor(klass.id, bookings) || waitingFor(klass.id, bookings)),
      onPress: () => open(klass),
    })),
  }));
}

/**
 * A class's facts on its own page: who and where, then the member's place (booked, on the
 * waitlist) or the places left, and until when a cancel is free.
 */
export function classFacts(
  klass: TimetableClass,
  booking: MyBooking | undefined,
  waiting: MyBooking | undefined,
): ClassViewFact[] {
  const facts: ClassViewFact[] = [];
  const add = (label: string, value: string | null | undefined) => {
    if (value) facts.push({ label, value });
  };
  add(t("gym.bookings.coach"), klass.staffMember?.name);
  add(t("gym.bookings.where"), klass.room?.name);
  if (booking) {
    add(t("gym.bookings.yourPlace"), t("gym.bookings.booked"));
    add(t("gym.bookings.cancelForFree"), cancelByLabel(booking));
    return facts;
  }
  add(t("gym.bookings.placesLeft"), placesOf(klass.places));
  if (waiting) {
    add(t("gym.bookings.yourPlace"), waitlistPlace(waiting.position));
    return facts;
  }
  if (klass.places.status === "sold_out") {
    const count = klass.waitlist?.waiting ?? 0;
    if (count > 0) add(t("gym.bookings.waitlist"), t("gym.bookings.waitlistWaiting", { count }));
    return facts;
  }
  if (klass.cancelBy) {
    add(t("gym.bookings.cancelForFree"), cancelByLabel({ ...klass, state: "booked" }));
  }
  return facts;
}

/** A cancel the host has answered for, waiting for the member's yes. */
interface Asked {
  booking: MyBooking;
  state: "cancelled" | "late_cancelled";
  message: string;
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
  // What just happened (on the list, with its Undo for a booking) and what was refused.
  const [notice, setNotice] = useState<{ message: string; undo?: string } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // The class opened (its own page), and a cancel the host has answered for, to confirm.
  const [openId, setOpenId] = useState<string | null>(null);
  const [asked, setAsked] = useState<Asked | null>(null);
  // What the host said must be agreed to first, for which class.
  const [due, setDue] = useState<{ klass: TimetableClass; documents: RefusedDocument[] } | null>(
    null,
  );
  const forPerson = chosen ? { id: chosen.personId, name: chosen.name } : null;

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  const reload = () => {
    timetable.refetch?.();
    mine.refetch?.();
  };
  const refuse = (text: string) => {
    setProblem(text);
    reload();
  };
  const clear = () => {
    setNotice(null);
    setProblem(null);
    setAsked(null);
  };

  /** Books; `said` is what agreeing just now told them (where the copy went), said first. */
  async function bookIt(klass: TimetableClass, said: string | null = null) {
    const name = klass.title ?? "Class";
    const first = said ? `${said} ` : "";
    setProblem(null);
    let outcome: AgreementsOutcome<BookResult>;
    try {
      outcome = await withAgreements(() =>
        book.mutateAsync({
          classId: klass.id,
          ...(forPerson ? { forPersonId: forPerson.id } : {}),
        }),
      );
    } catch (error) {
      refuse(
        `${first}${purchaseErrorWords(error) ?? "We could not book that just now. Try again soon."}`,
      );
      return;
    }
    if (outcome.kind === "due") {
      if (agreements) setDue({ klass, documents: outcome.documents });
      else {
        refuse(
          `Something must be agreed to first: ${outcome.documents.map((d) => d.title).join(", ")}.`,
        );
      }
      return;
    }
    if (outcome.kind === "minor_payer") {
      refuse(outcome.message);
      return;
    }
    const result = outcome.value;
    if (result.result === "booked") {
      // Back on the list, which says so and takes it back at one press.
      setOpenId(null);
      setNotice({
        message:
          first +
          t("gym.bookings.bookedNamed", {
            className: forPerson ? `${name} for ${forPerson.name}` : name,
            when: startsLabel(klass),
          }),
        undo: result.bookingId,
      });
      reload();
    } else if (result.result === "waiting") {
      // The page now says their place on the waitlist.
      if (said) setProblem(said);
      reload();
    } else refuse(first + refusalMessage(result, klass.timeZone));
  }

  /** Asks the host what a cancel would do: in time or late, and what it costs. */
  async function askCancel(klass: TimetableClass, booking: MyBooking) {
    setProblem(null);
    try {
      const answer = await cancel.mutateAsync({ bookingId: booking.id });
      if (answer.result === "refused") refuse(refusalMessage(answer, klass.timeZone));
      else setAsked({ booking, state: answer.state, message: answer.message });
    } catch {
      refuse(CANCEL_FAILED);
    }
  }

  async function confirmCancel(klass: TimetableClass, sure: Asked) {
    try {
      const result = await cancel.mutateAsync({
        bookingId: sure.booking.id,
        confirm: true,
        expect: sure.state,
      });
      setAsked(null);
      if (result.result === "refused") {
        refuse(refusalMessage(result, klass.timeZone));
        return;
      }
      setOpenId(null);
      setNotice({ message: `${klass.title ?? "Class"}: ${result.message}` });
      reload();
    } catch {
      refuse(CANCEL_FAILED);
    }
  }

  /** Takes back a booking just made. One that would now cost a late cancel is asked about. */
  async function undoBooking(bookingId: string) {
    setNotice(null);
    try {
      const answer = await cancel.mutateAsync({ bookingId });
      if (answer.result === "refused") {
        refuse(answer.message);
        return;
      }
      if (answer.state === "late_cancelled") {
        const booking = mine.data?.bookings.find((b) => b.id === bookingId);
        if (booking) {
          setOpenId(booking.classId);
          setAsked({ booking, state: answer.state, message: answer.message });
        } else refuse(answer.message);
        return;
      }
      const result = await cancel.mutateAsync({ bookingId, confirm: true, expect: answer.state });
      if (result.result === "refused") refuse(result.message);
      else reload();
    } catch {
      refuse(CANCEL_FAILED);
    }
  }

  const classes = timetable.data?.classes ?? [];
  const opened = classes.find((k) => k.id === openId);

  /** What the foot of an opened class offers, and the line that goes with it. */
  function footOf(klass: TimetableClass): { line?: string; actions: ClassViewAction[] } {
    const booking = bookingFor(klass.id, mine.data?.bookings);
    const waiting = waitingFor(klass.id, mine.data?.bookings);
    if (asked && asked.booking.classId === klass.id) {
      const leaving = asked.booking.state === "waiting";
      return {
        line: asked.message,
        actions: [
          {
            label: leaving
              ? t("gym.app.class.leaveWaitlist")
              : asked.state === "late_cancelled"
                ? t("gym.app.booking.cancelLate")
                : t("gym.app.booking.cancel"),
            destructive: true,
            busy: cancel.isPending,
            onPress: () => void confirmCancel(klass, asked),
          },
          {
            label: leaving ? t("gym.bookings.stayOnWaitlist") : t("gym.bookings.keepBooking"),
            quiet: true,
            onPress: () => setAsked(null),
          },
        ],
      };
    }
    if (booking) {
      return {
        actions: [
          {
            label: t("gym.app.booking.cancel"),
            quiet: true,
            busy: cancel.isPending,
            onPress: () => void askCancel(klass, booking),
          },
        ],
      };
    }
    if (waiting) {
      return {
        actions: [
          {
            label: t("gym.app.class.leaveWaitlist"),
            destructive: true,
            busy: cancel.isPending,
            onPress: () => void askCancel(klass, waiting),
          },
        ],
      };
    }
    if (klass.places.status === "sold_out") {
      const time = waitlistCloses(klass);
      return {
        line: time ? t("gym.bookings.aPlaceThatComesFreeBefore", { time }) : undefined,
        actions: [
          {
            label: t("gym.app.class.joinWaitlist"),
            busy: book.isPending,
            onPress: () => void bookIt(klass),
          },
        ],
      };
    }
    return {
      // What would pay for the class is not given by the host before booking: the words name
      // what a member holds.
      line: t("gym.bookings.bookedWith", { membershipName: "your membership or pass" }),
      actions: [
        {
          label: t("gym.app.class.bookClass"),
          busy: book.isPending,
          onPress: () => void bookIt(klass),
        },
      ],
    };
  }

  const undoId = notice?.undo;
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
                clear();
              }}
            />
          ))}
        </View>
      ) : null}
      {timetable.isPending ? (
        <Text tone="muted" accessibilityRole="progressbar">
          Loading the timetable…
        </Text>
      ) : null}
      {timetable.error ? (
        <Text accessibilityRole="alert">We could not load the timetable.</Text>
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
      {opened ? (
        <ClassView
          back={t("gym.bookings.classes")}
          onBack={() => {
            setOpenId(null);
            clear();
          }}
          className={opened.title ?? "Class"}
          when={classTime(opened)}
          facts={classFacts(
            opened,
            bookingFor(opened.id, mine.data?.bookings),
            waitingFor(opened.id, mine.data?.bookings),
          )}
          problem={problem}
          {...footOf(opened)}
        />
      ) : timetable.data ? (
        <ClassesView
          title={t("gym.app.titleClasses")}
          days={classDays(classes, mine.data?.bookings, (klass) => {
            setOpenId(klass.id);
            clear();
          })}
          problem={problem}
          notice={
            notice
              ? {
                  message: notice.message,
                  ...(undoId
                    ? { action: t("gym.app.undo"), onAction: () => void undoBooking(undoId) }
                    : {}),
                }
              : null
          }
        />
      ) : null}
    </View>
  );
}
