// The timetable in the gym's app (stage 31a, decision 9; stage 154: the days, the filter, cancelled
// classes, stand-ins and joining online; drawn by TimetableView, FilterSheet and ClassView, all
// written by hand to match the mock-ups the owner agreed, ADR 1770): book and cancel with the
// membership or pass a member already holds. A member with nothing to spend is told so by the
// host, and its page then offers that one class by card, at the host's price, where the business
// takes cards in the app (stage 171, the native-pay block). Whether booking is open, the places left
// and whether a cancel is in time are the host's answers, shown as they come. A parent the gym
// linked to a child picks who they are booking for (ADR 0540); the child's own membership or pass
// pays.
//
// A booking goes through at the press and the list says so with its Undo; a cancel asks first,
// with what the host says it costs, and so does leaving a waitlist. An answer that comes back
// after the member has moved on never lands on another class: what was asked and what was
// refused are kept with the class they are about. What must be agreed to first (stage 44) is the host's answer
// too: when "Book class" is refused with it, the documents take the screen one by one (the
// native-agree block's step), and the last one's button books. A class that filled meanwhile says
// so on its page and offers its waitlist: agreeing never joins it for them. A member under 18 asks
// a parent or guardian instead (ADR 1900): the class's page says who it waits for, and after a
// while offers to ask again; no place is held, and they book it themselves once it is agreed to.
//
// A class for some ages needs a date of birth (stage 144): with none held, it is asked for on its
// own screen, once, and the booking goes on.
//
// A child who needs an adult with them (stage 167) is asked which one is coming, and what the
// business asks to be ticked is ticked, each on a screen of its own.
//
// A child may need a parent's signature before their first booking (stage 163, ADR 2232): the parent
// signs on a screen of its own and the booking goes on; a child booking alone gives a parent's email.
//
// "Every Tuesday" on a class's page (stage 166; .kim/mockups/gym/classes/, "class-rep") books it each
// week from then on: pressed before booking, the foot books both at once; on a class of theirs it
// is set at the press, and turning it off asks what becomes of those already booked. "Book the next
// dates" books several in one go. Every week is in the room: joining online is one class at a time.
//
// What is filtered is the host's to answer, over every class in the days shown. The filter is kept
// on the phone. An online class's link is asked for only by whoever is booked, once it is open.
//
// A waiter's class says where they are in line, or asks about a place that came free (stage 165,
// .kim/mockups/gym/classes, "ref" to "ask"). A full class has a bell beside its waitlist: be told
// when a place opens, without joining. An alert about one opens the class (`openAt`).
//
// Not built: a class the membership does not cover (the host says so only when a booking is
// refused) and classes kept while there is no signal.
import {
  type AgeRefusal,
  type AgreementsHooks,
  type AgreementsOutcome,
  type AskedState,
  ageRefusal,
  askedTime,
  asksBirthDate,
  dateIn,
  formatClock,
  minutesHeld,
  namesInWords,
  type PayInApp,
  purchaseErrorWords,
  type RefusedDocument,
  type SigningHooks,
  type SigningRefusal,
  signingHooksOf,
  signingRefusal,
  withAgreements,
} from "@composable-os/client";
import type {
  AdultRefused,
  BookingsHooks,
  BookResult,
  CoachPageAt,
  DeviceStorage,
  MyBooking,
  TimetableClass,
} from "@composable-os/pack-bookings/client";
import {
  type AdultAnswer,
  adultAsk,
  askToCancel,
  type Bring,
  bellFor,
  bookingFor,
  byDay,
  cancelledLine,
  canJoinWaitlist,
  classFacts,
  classLength,
  classLine,
  classPaidWords,
  classTime,
  everyDay,
  inTheWay,
  linkOpen,
  type NeedsPlace,
  nextOne,
  opensLabel,
  refusalMessage,
  startsLabel,
  streamHex,
  useAdultAnswers,
  useBring,
  useClassFinder,
  useWeeklyBooking,
  waitingFor,
  waitingNotice,
  waitingStatus,
  waitlistDoes,
  waitlistFull,
  waitlistOpen,
  waitlistPlace,
  weekdayName,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { AppState, View } from "react-native";
import { AdultStep } from "../bookings-native-parts/adult-step.tsx";
import { WhatToBring } from "../bookings-native-parts/what-to-bring.tsx";
import { AgreementStep } from "../native-agree/agreement-step.tsx";
import type { AskHooks, AskWords } from "../native-agree/ask-guardian.tsx";
import { useWholeScreen } from "../native-base/whole-screen.ts";
import { BirthDateStep } from "../native-birth-date/birth-date-step.tsx";
import { SignStep } from "../native-family/sign-step.tsx";
import { WhoFor } from "../native-family/who-for.tsx";
import { type BringHooks, useBringSomeone } from "../native-guests/bring-someone.tsx";
import { PayStep, usePayOffer } from "../native-pay/pay-step.tsx";
import { useAnswerPlace } from "./answer-place.ts";
import { useClassLink, useClock, withLink } from "./class-link.tsx";
import { ClassView, type ClassViewAction, type ClassViewProps } from "./class-view.tsx";
import { FilterSheet } from "./filter-sheet.tsx";
import { type LateCancel, LateCancelSheet } from "./late-cancel-sheet.tsx";
import { usePayWithRow } from "./pay-with.tsx";
import { DatesPage, StopSheet } from "./repeat-parts.tsx";
import {
  TimetableView,
  type TimetableViewProps,
  type TimetableViewRow,
} from "./timetable-view.tsx";
import { type FaceHooks, WhosGoing } from "./whos-going.tsx";

type Hooks = Pick<
  BookingsHooks,
  | "useTimetable"
  | "useMyBookings"
  | "useBook"
  | "useCancel"
  | "useWithAdult"
  | "useLeaveWaitlist"
  | "useAskPlace"
  | "useTakeBackAsk"
  | "useAnswerFreePlace"
  | "useTellMe"
  | "useFamily"
  | "useJoinLink"
  | "useGoing"
  | "useGiveBirthDate"
  | "useRepeatFor"
  | "useRepeatSet"
  | "useRepeatSkip"
  | "useRepeatStop"
  | "useRepeatFollow"
  | "useBookDates"
  | "useWhatToBring"
  | "useChangeGear"
> &
  Partial<SigningHooks> &
  Partial<Pick<BookingsHooks, "usePayWith">>;

/** The agreements hooks the inline step uses; with the ask ones, a child can ask a parent. */
export type TimetableAgreements = Pick<AgreementsHooks, "useDue" | "useAccept"> & Partial<AskHooks>;

/** Which coaches have a page, and how one is drawn. */
export interface CoachPageOpener {
  has: (id: string) => boolean;
  render: (at: CoachPageAt) => ReactNode;
}

/** Without the ask hooks nobody is asked; which it is does not change while the screen is up. */
const NO_ASK: Pick<AskHooks, "useAsked" | "useAsk"> = {
  useAsked: () => ({ data: undefined, isPending: false, error: null }),
  useAsk: () => ({
    mutate: () => undefined,
    mutateAsync: () => Promise.reject(new Error("no ask")),
    data: undefined,
    isPending: false,
    error: null,
  }),
};

/** What a class is asked about as, for the host's email and its page here. */
const CLASS = "bookings.class";

/** Read as the page is drawn, once the app knows the product's words. */
const askWords = (): Partial<AskWords> => ({
  canDo: (names) => t("gym.app.agree.canDo", { names }),
  askedLine: t("gym.app.agree.askedLine"),
  waiting: (names) => t("gym.app.agree.waiting", { names }),
  waitingLine: (when) => t("gym.app.agree.asked", { when }),
  askAgain: t("gym.app.agree.askAgain"),
  notSent: (names) => t("gym.app.agree.notSent", { names }),
  nobody: t("gym.app.agree.nobodyLinked"),
  askBusiness: t("gym.app.agree.askBusiness"),
  businessAsked: t("gym.app.agree.businessAsked"),
  businessAskedLine: t("gym.app.agree.businessAskedLine"),
  goBack: t("gym.app.agree.backToClass"),
});

/** How long a class's page says "Asked Hannah Okafor again". */
const TOAST_MS = 3500;

/** The open ask about this class, and whom it went to; null when there is none. */
function waitingOn(
  klass: TimetableClass,
  state: AskedState | undefined,
): { ask: NonNullable<AskedState["ask"]>; names: string[] } | null {
  const ask = state?.ask;
  const names = state?.guardians.filter((g) => g.asked).map((g) => g.name) ?? [];
  return ask?.about?.object === CLASS && ask.about.id === klass.id && names.length
    ? { ask, names }
    : null;
}

/** When a cancel fails with no answer to show (offline, the host down): it can be tried again. */
const CANCEL_FAILED = "We could not cancel that just now. Check the connection and try again.";

/** When the member's own bookings could not be read. */
const NOT_LOADED = "We could not load your bookings.";

/** Cancelled, or begun: nothing to have every week from this one. */
const isPast = (klass: TimetableClass) => klass.state === "cancelled" || klass.running;

/** How long the list says what just happened. */
const NOTICE_MS = 8000;

/** What a row of the timetable does. */
interface RowPresses {
  open: (klass: TimetableClass) => void;
  /** Books, or joins the waitlist of, a class from its row. */
  book: (klass: TimetableClass, press: Press) => void;
}

/** The end of a row that cannot be booked with one press (stage 157): why, or "Ask". */
function wayRow(klass: TimetableClass, on: RowPresses): Partial<TimetableViewRow> {
  const way = inTheWay(klass);
  if (way?.kind === "needs") return { status: way.status };
  if (way?.kind === "asked") return { status: t("gym.needs.asked"), mine: true };
  // Told no: its own page says so.
  if (way?.kind !== "ask") return {};
  return {
    action: {
      label: t("gym.needs.askShort"),
      said: `${t("gym.needs.ask")}: ${klass.title ?? "Class"}, ${startsLabel(klass)}`,
      quiet: true,
      busy: false,
      onPress: () => on.open(klass),
    },
  };
}

/** One class's row: what it says, and the button or the word at its end. */
export function classRow(
  klass: TimetableClass,
  /** Undefined until they are read: nothing is offered to book before that. */
  bookings: readonly MyBooking[] | undefined,
  /** The class being booked now, from its row. */
  busyId: string | null,
  on: RowPresses,
): TimetableViewRow {
  const name = klass.title ?? "Class";
  const time = formatClock(klass.startsAt, klass.timeZone);
  const booking = bookingFor(klass.id, bookings);
  const waiting = waitingFor(klass.id, bookings);
  const row: TimetableViewRow = {
    id: klass.id,
    colour: klass.stream ? streamHex(klass.stream.colour) : null,
    time,
    length: classLength(klass),
    name,
    line: classLine(klass),
    said: "",
    cancelled: klass.state === "cancelled",
    onPress: () => on.open(klass),
  };
  if (klass.state === "cancelled") row.status = t("gym.classes.cancelled");
  else if (booking) Object.assign(row, { status: t("gym.bookings.booked"), mine: true });
  else if (waiting) Object.assign(row, { status: waitingStatus(waiting), mine: true });
  else if (bookings && !klass.running && !opensLabel(klass) && inTheWay(klass)) {
    Object.assign(row, wayRow(klass, on));
  } else if (bookings && !klass.running && !opensLabel(klass)) {
    const full = klass.places.status === "sold_out";
    // A full class can still be joined online where it is that too: its own page has both.
    const also = klass.online && !klass.online.only;
    if (!full || canJoinWaitlist(klass)) {
      const label = t(full ? "gym.classes.waitlist" : "gym.app.class.book");
      row.action = {
        label,
        said: `${label}: ${name}, ${startsLabel(klass)}`,
        quiet: full,
        busy: busyId === klass.id,
        // In the room or online is asked on its page.
        onPress: () => (also ? on.open(klass) : on.book(klass, full ? "join" : "book")),
      };
    }
  }
  row.said = [name, startsLabel(klass), row.length, row.line, row.status]
    .filter(Boolean)
    .join(", ");
  return row;
}

/**
 * What waits for the member's yes on a class's page: a cancel the host has answered for (in time
 * or late, and what it costs), or leaving its waitlist.
 */
type Asked = { classId: string; bookingId: string } & (
  | {
      kind: "cancel";
      state: "cancelled" | "late_cancelled";
      message: string;
      /** The children there with them are cancelled too (stage 167). */
      withChildren: boolean;
      fee: number | null;
      /** They were told they get a make-up class: said again if they no longer do. */
      makeUp: boolean;
    }
  | { kind: "leave" }
);

/** What was pressed on a class: "Book class", "Join the waitlist", "Join online" or "Pay $24". */
type Press = "book" | "join" | "online" | "pay";

/** The refusals that mean nothing they hold pays for it: paying for the one class is what is left. */
const NOTHING_PAYS: readonly string[] = ["no_use", "used_up"];

/** The child a class is booked for; null for the member. */
type Who = { id: string; name: string } | null;

export function TimetableScreen({
  title = t("gym.app.titleClasses"),
  location = null,
  bookings,
  agreements,
  storage,
  pay,
  coaches,
  onOneToOne,
  photos,
  guests,
  openAt,
}: {
  /** The screen's title, which an opened class's way back names. */
  title?: string;
  /** Only this location's classes (stage 168); null: every class. */
  location?: string | null;
  bookings: Hooks;
  /** For what must be agreed to first, shown inline. Without it, the refusal is only named. */
  agreements?: TimetableAgreements;
  /** Where the phone keeps what the classes are filtered by. Without it, until the app closes. */
  storage?: DeviceStorage | undefined;
  /** Paying by card in the app (stage 171). Without it a class is booked with what they hold. */
  pay?: PayInApp | undefined;
  /** The coaches' own pages (`useCoachPages`): a class's coach opens theirs. */
  coaches?: CoachPageOpener | null | undefined;
  /** Opens one to ones, where somebody gets a skill in one. Without it, its button is left out. */
  onOneToOne?: ((serviceId: string) => void) | undefined;
  /** Opens the pictures of who is going. Their initials without it. */
  photos?: FaceHooks | undefined;
  /** `createGuestsHooks`. With it, a member whose plan lets them can bring somebody (stage 181). */
  guests?: BringHooks | undefined;
  /** The class to open on, by the bell a member has on it: what an alert about a place names. */
  openAt?: string | undefined;
}) {
  const now = useClock();
  const family = bookings.useFamily();
  const people = family.data?.people ?? [];
  const [personId, setPersonId] = useState<string | null>(null);
  const chosen = people.find((p) => p.personId === personId && !p.self);
  // The location of a class opened from an alert, where that is not the one shown: until it closes.
  const [away, setAway] = useState<string | null>(null);
  const find = useClassFinder(
    { useState, useEffect, useRef },
    bookings,
    storage,
    chosen?.personId,
    away ?? location,
  );
  const { timetable } = find;
  const mine = bookings.useMyBookings(chosen ? { personId: chosen.personId } : {});
  const book = bookings.useBook();
  const cancel = bookings.useCancel();
  const leave = bookings.useLeaveWaitlist();
  const ask = bookings.useAskPlace();
  const takeBack = bookings.useTakeBackAsk();
  // What just happened (on the list, with its Undo for a booking), and what was refused, with
  // the class it was refused for (none: an Undo's, from the list).
  const [notice, setNotice] = useState<{
    message: string;
    undo?: () => void;
  } | null>(null);
  // The class being booked from its row.
  const [bookingId, setBookingId] = useState<string | null>(null);
  const [problem, setProblem] = useState<{
    classId: string | null;
    text: string;
    /** It was refused after they agreed to what was asked: that is kept, and said. */
    agreed?: boolean;
  } | null>(null);
  // The class opened (its own page), and what waits there for the member's yes.
  const [openId, setOpenId] = useState<string | null>(null);
  const [asked, setAsked] = useState<Asked | null>(null);
  // The coach whose page is open over the class.
  const [coachOf, setCoachOf] = useState<{ classId: string; id: string } | null>(null);
  // What the host said must be agreed to first, for which class and person, and what was pressed.
  const [due, setDue] = useState<{
    klass: TimetableClass;
    documents: RefusedDocument[];
    press: Press;
    who: Who;
  } | null>(null);
  // Whose date of birth the host needs first, for which class.
  const [needs, setNeeds] = useState<{
    klass: TimetableClass;
    asked: AgeRefusal & { personId: string };
    press: Press;
    who: Who;
  } | null>(null);
  // The class nothing they hold pays for, and the one held now while it is paid for.
  const [uncovered, setUncovered] = useState<{ classId: string; personId: string | null } | null>(
    null,
  );
  const [paying, setPaying] = useState<{
    klass: TimetableClass;
    who: Who;
    orderId: string;
    minutes: number | null;
    /** Every week from it too, once it is paid for, with what they picked; null: just the one. */
    weekly: { gear: Bring["gear"]; comes: AdultAnswer } | null;
  } | null>(null);
  const alone = uncovered?.classId === openId && uncovered.personId === personId ? openId : null;
  const payOffer = usePayOffer(
    pay,
    alone ? { object: "bookings.booking", values: { class: alone } } : null,
  );
  // Who a parent or guardian has to sign for first (ADR 2232), for which class.
  const [signs, setSigns] = useState<{
    klass: TimetableClass;
    asked: SigningRefusal;
    press: Press;
    who: Who;
  } | null>(null);
  // Which adult comes with a child, or a tick (stage 167): asked for, and what they answered.
  const [adult, setAdult] = useState<{
    klass: TimetableClass;
    asked: AdultRefused;
    /** What was pressed: a booking, or every week from a class not open to book yet. */
    press: Press | "weekly";
    who: Who;
  } | null>(null);
  const answers = useAdultAnswers({ useRef });
  const signing = signingHooksOf(bookings);
  const forPerson: Who = chosen ? { id: chosen.personId, name: chosen.name } : null;
  const [toast, setToast] = useState<string | null>(null);
  // The class whose "Every Tuesday" was switched on before it is booked: the foot books both.
  const [everyWeek, setEveryWeek] = useState<string | null>(null);
  const [datesOpen, setDatesOpen] = useState(false);
  const offered = bookings.useRepeatFor(
    openId ? { classId: openId, ...(chosen ? { forPersonId: chosen.personId } : {}) } : null,
  );
  const [asking, setAsking] = useState(false);
  // A member under 18: whom they can ask to agree for them, and what they asked already.
  const { useAsked, useAsk } =
    agreements?.useAsked && agreements.useAsk
      ? { useAsked: agreements.useAsked, useAsk: agreements.useAsk }
      : NO_ASK;
  const guardian = useAsked();
  const askAgain = useAsk();
  const tellMe = bookings.useTellMe();
  const answerTo = useAnswerPlace({
    bookings,
    onRefused: () => void reload(),
    onDone: (booking, { said }) => {
      if (booking.classId) close(booking.classId);
      setNotice({ message: said });
      void reload();
    },
  });
  // What is on the screen now, for an answer that comes in later.
  const shown = useRef({ openId, personId });
  shown.current = { openId, personId };

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  const reload = () =>
    Promise.all([
      find.refetch(),
      mine.refetch?.(),
      guardian.refetch?.(),
      ...(shown.current.openId ? [offered.refetch?.()] : []),
    ]);
  // What was said of a class just paid for, while its weeks after are set.
  const paidFirst = useRef<string | null>(null);
  const weekly = useWeeklyBooking({ useState }, bookings, {
    // On the class's page while it is open; on the list, with what takes it back, once it is not.
    said: (message, undo) => {
      // Paid for by card a moment ago: that is said first, and no press here takes it back.
      const paid = paidFirst.current;
      paidFirst.current = null;
      if (paid) return setNotice({ message: `${paid} ${message}.` });
      if (shown.current.openId) setToast(message);
      else setNotice({ message, ...(undo ? { undo } : {}) });
    },
    stale: () => {
      setEveryWeek(null);
      void reload();
    },
  });
  // A parent agrees on their own phone, and the member comes back to this one.
  const fresh = useRef(reload);
  fresh.current = reload;
  const waits = Boolean(guardian.data?.needsGuardian);
  useEffect(() => {
    if (!waits) return;
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void fresh.current().catch(() => undefined);
    });
    return () => sub.remove();
  }, [waits]);
  const refuse = (classId: string | null, text: string) => {
    setProblem({ classId, text });
    void reload();
  };
  const clear = () => {
    setNotice(null);
    setProblem(null);
    setAsked(null);
    setToast(null);
    answerTo.clear();
    setEveryWeek(null);
    setDatesOpen(false);
    weekly.clear();
  };
  /** Back to the list, unless the member has since opened another class. */
  const close = (classId: string) => setOpenId((id) => (id === classId ? null : id));

  /**
   * Books, or joins the waitlist of a full class. `agreed` once what was asked first is agreed to:
   * the step stays, its button busy, until the answer is in. `who` is who it was pressed for.
   */
  async function bookIt(klass: TimetableClass, press: Press, who: Who, agreed = false) {
    const name = klass.title ?? "Class";
    const from = shown.current.openId;
    const refused = async (text: string, answered = true) => {
      if (!agreed) {
        refuse(klass.id, text);
        return;
      }
      // The class's page comes back as it is now: full, when that is why. With no answer from the
      // host, that is not waited for.
      const reloaded = reload().catch(() => undefined);
      if (answered) await reloaded;
      setProblem({ classId: klass.id, text, agreed });
      setDue(null);
    };
    setProblem(null);
    const holderId = paysWith.holderFor(klass.id, who?.id);
    // Pressed on the class's own page: what they picked there.
    const gear = shown.current.openId === klass.id ? bring.gear : {};
    let outcome: AgreementsOutcome<BookResult>;
    try {
      outcome = await withAgreements(() =>
        book.mutateAsync({
          classId: klass.id,
          ...(who ? { forPersonId: who.id } : {}),
          ...(press === "online" ? { online: true } : {}),
          // The one they picked on its page to pay with, in place of the host's own.
          ...(holderId ? { holderId } : {}),
          ...(press === "pay" ? { payNow: true } : {}),
          ...(agreed && press === "book" ? { waitlist: false } : {}),
          ...answers.of(klass.id, who?.id),
          ...gear,
        }),
      );
    } catch (error) {
      setNeeds(null);
      setAdult(null);
      const sign = signingRefusal(error);
      if (
        sign &&
        signing &&
        shown.current.openId === from &&
        shown.current.personId === (who?.id ?? null)
      ) {
        // Asked from its row: the way back is the class.
        setOpenId(klass.id);
        setDue(null);
        setSigns({ klass, asked: sign, press, who });
        return;
      }
      setSigns(null);
      await refused(
        sign?.message ||
          purchaseErrorWords(error) ||
          "We could not book that just now. Try again soon.",
        false,
      );
      return;
    }
    // Whatever the answer, a date of birth given a moment ago is behind them.
    setNeeds(null);
    setSigns(null);
    if (outcome.kind !== "done" || outcome.value.result !== "refused") setAdult(null);
    if (outcome.kind === "due") {
      // Only while the class is still open, for the same person: a late answer never takes over
      // what the member has moved on to.
      const here = shown.current.openId === from && shown.current.personId === (who?.id ?? null);
      if (agreements && here) {
        // Asked from its row: the way back from the documents is the class.
        setOpenId(klass.id);
        setDue({ klass, documents: outcome.documents, press, who });
      } else {
        await refused(
          `Something must be agreed to first: ${outcome.documents.map((d) => d.title).join(", ")}.`,
        );
      }
      return;
    }
    if (outcome.kind === "minor_payer") {
      await refused(outcome.message);
      return;
    }
    const result = outcome.value;
    if (result.result === "refused") {
      const age = ageRefusal(result);
      const here = shown.current.openId === from && shown.current.personId === (who?.id ?? null);
      if (asksBirthDate(age) && here) {
        // Asked from its row: the way back is the class.
        setOpenId(klass.id);
        setDue(null);
        setNeeds({ klass, asked: age, press, who });
        return;
      }
      const needsAdult = adultAsk(result);
      if (needsAdult && here) {
        setOpenId(klass.id);
        setDue(null);
        setAdult({ klass, asked: needsAdult, press, who });
        return;
      }
      setAdult(null);
      // Pressed on its row: the class's page asks what it needs, so nothing is refused yet.
      if (result.reason === "gear" && from !== klass.id && here) {
        setOpenId(klass.id);
        return;
      }
      if (pay && press === "book" && here && NOTHING_PAYS.includes(result.reason)) {
        // Asked from its row: the way to pay for it is on its page.
        setOpenId(klass.id);
        setUncovered({ classId: klass.id, personId: who?.id ?? null });
      }
      await refused(
        agreed && result.reason === "full" ? t("gym.app.agree.nowFull") : refusalMessage(result),
      );
      return;
    }
    setDue(null);
    const repeating = everyWeek === klass.id;
    const comes = answers.of(klass.id, who?.id);
    answers.forget(klass.id, who?.id);
    if (result.result === "pending") {
      setPaying({
        klass,
        who,
        orderId: result.orderId,
        minutes: minutesHeld(result.expiresAt),
        weekly: repeating ? { gear, comes } : null,
      });
      return;
    }
    if (result.result === "booked") {
      // Back on the list, which says so and takes it back at one press. Joining online with the
      // link open already, the class's page stays: it has the link now.
      if (press !== "online" || !linkOpen(klass.online, Date.now())) close(klass.id);
      setNotice({
        message: t("gym.bookings.bookedNamed", {
          className: who ? `${name} for ${who.name}` : name,
          when: startsLabel(klass),
        }),
        undo: () => void undoBooking({ bookingId: result.bookingId, klass }),
      });
    }
    // Every week too: said in place of the booking, and taken back whole.
    if (repeating) {
      if (result.result === "booked") shown.current = { ...shown.current, openId: null };
      // The picks on its page are this press's: the page may be another's by now.
      await weekly.set(klass.id, name, klass.timeZone, who?.id, gear, comes);
      return;
    }
    // Waiting: the class's page now says where they are in line, and the list does in a line.
    if (result.result === "waiting" && !from) {
      setNotice({
        message: t("gym.waitlist.joined", { place: waitlistPlace(result.position) }),
        undo: () => void undoBooking({ bookingId: result.bookingId, klass, waiting: true }),
      });
    }
    void reload();
  }

  /** Asks the host what a cancel would do: in time or late, and what it costs. */
  async function askCancel(klass: TimetableClass, bookingId: string) {
    setProblem(null);
    try {
      const { answer, withChildren } = await askToCancel(cancel.mutateAsync, bookingId);
      if (answer.result === "refused") refuse(klass.id, refusalMessage(answer));
      else {
        setAsked({
          kind: "cancel",
          classId: klass.id,
          bookingId,
          state: answer.state,
          message: answer.message,
          withChildren,
          fee: answer.fee ?? null,
          makeUp: Boolean(answer.makeUp),
        });
      }
    } catch {
      refuse(klass.id, CANCEL_FAILED);
    }
  }

  /** The member's yes: the cancel as the host answered it, or off the waitlist. */
  async function confirm(klass: TimetableClass, sure: Asked) {
    const name = klass.title ?? "Class";
    setProblem(null);
    try {
      let said: string;
      if (sure.kind === "leave") {
        const result = await leave.mutateAsync({ bookingId: sure.bookingId });
        if (result.result === "refused") {
          setAsked(null);
          refuse(klass.id, result.message);
          return;
        }
        said = `${name}: you left the waitlist.`;
      } else {
        const result = await cancel.mutateAsync({
          bookingId: sure.bookingId,
          confirm: true,
          expect: sure.state,
          ...(sure.withChildren ? { withChildren: true } : {}),
          expectFee: sure.fee ?? 0,
          ...(sure.makeUp ? { expectMakeUp: true } : {}),
        });
        if (result.result === "refused") {
          setAsked(null);
          refuse(klass.id, refusalMessage(result));
          return;
        }
        said = `${name}: ${result.message}`;
      }
      setAsked(null);
      close(klass.id);
      setNotice({ message: said });
      reload();
    } catch {
      refuse(klass.id, CANCEL_FAILED);
    }
  }

  /** Asks for a place, or takes the ask back; the class's page then says where it stands. */
  async function askPlace(klass: TimetableClass, askId: string | null) {
    setProblem(null);
    try {
      const answer = askId
        ? await takeBack.mutateAsync({ askId })
        : await ask.mutateAsync({
            classId: klass.id,
            ...(forPerson ? { forPersonId: forPerson.id } : {}),
          });
      if (answer.result === "refused") refuse(klass.id, answer.message);
      else void reload().catch(() => undefined);
    } catch (error) {
      refuse(klass.id, purchaseErrorWords(error) ?? t("gym.needs.couldNot"));
    }
  }

  /** Where they get what they are missing: its own classes, or one to ones. */
  function goTo(place: NeedsPlace): ClassViewAction[] {
    if (place.kind === "oneToOne" && !onOneToOne) return [];
    return [
      {
        label: place.label,
        onPress: () => {
          setOpenId(null);
          clear();
          if (place.kind === "oneToOne") onOneToOne?.(place.id);
          else find.seeOnly(place.id);
        },
      },
    ];
  }

  /** The foot of a class that cannot be booked with one press (stage 157). */
  function wayFoot(
    klass: TimetableClass,
    way: NonNullable<ReturnType<typeof inTheWay>>,
  ): { line?: string; actions: ClassViewAction[] } {
    const busy = ask.isPending || takeBack.isPending;
    switch (way.kind) {
      case "needs":
        return { line: way.line, actions: way.places.flatMap(goTo) };
      case "turnUp":
        return { line: t("gym.classes.turnUpLine"), actions: [] };
      case "ask":
        return {
          line: t("gym.needs.askLine"),
          actions: [{ label: t("gym.needs.ask"), busy, onPress: () => void askPlace(klass, null) }],
        };
      case "asked":
        return {
          line: t("gym.needs.askedLine"),
          actions: [
            {
              label: t("gym.needs.takeBack"),
              quiet: true,
              busy,
              onPress: () => void askPlace(klass, way.askId),
            },
          ],
        };
      default:
        return { line: t("gym.needs.noPlace"), actions: [] };
    }
  }

  /** Emails the parent or guardian again: the host says from when. */
  async function askThemAgain(klass: TimetableClass, documentIds: string[]) {
    if (asking) return;
    setAsking(true);
    setProblem(null);
    try {
      const state = await askAgain.mutateAsync({
        documentIds,
        about: { object: CLASS, id: klass.id },
      });
      await guardian.refetch?.();
      const names = (asked: boolean) =>
        namesInWords(state.guardians.filter((g) => g.asked === asked).map((g) => g.name));
      if (!names(true)) {
        refuse(klass.id, t("gym.app.agree.notSent", { names: names(false) }));
      } else if (shown.current.openId === klass.id) {
        setToast(t("gym.app.agree.askedAgainNamed", { names: names(true) }));
      }
    } catch (error) {
      refuse(
        klass.id,
        purchaseErrorWords(error) ??
          "We could not ask just now. Check the connection and try again.",
      );
    } finally {
      setAsking(false);
    }
  }

  /** What a class's page says first: refused after agreeing, or who it waits for. */
  function noticeOf(klass: TimetableClass): { title: string; line?: string } | null {
    if (klass.state === "cancelled") return { title: cancelledLine(klass) };
    if (problem?.classId === klass.id && problem.agreed) {
      return { title: problem.text, line: t("gym.app.agree.saved") };
    }
    const theirs = bookingFor(klass.id, mine.data?.bookings);
    const inLine = waitingFor(klass.id, mine.data?.bookings);
    if (inLine) return waitingNotice(inLine);
    if (!mine.data || theirs) return null;
    // Not open for them yet: when it opens, before anything they may be asked to agree to.
    const opens = klass.running ? "" : opensLabel(klass);
    if (opens) return { title: `${opens}.` };
    if (forPerson) return null;
    const waiting = waitingOn(klass, guardian.data);
    if (waiting) {
      const { ask, names } = waiting;
      const late = ask.againAt !== null || Date.now() >= Date.parse(ask.askAgainFrom);
      return {
        title: t(
          !late
            ? "gym.app.agree.waiting"
            : names.length > 1
              ? "gym.app.agree.notYetSeveral"
              : "gym.app.agree.notYet",
          { names: namesInWords(names) },
        ),
        line: t(ask.againAt ? "gym.app.agree.askedAgain" : "gym.app.agree.asked", {
          when: askedTime(ask.againAt ?? ask.askedAt, klass.timeZone),
        }),
      };
    }
    // A parent agreed, and the class filled meanwhile.
    const agreed = guardian.data?.agreed?.about;
    return agreed?.object === CLASS && agreed.id === klass.id && klass.places.status === "sold_out"
      ? { title: t("gym.app.agree.nowFull"), line: t("gym.app.agree.saved") }
      : null;
  }

  /** Turns the bell on a full class on or off: told when a place opens, without joining. */
  async function ring(klass: TimetableClass, on: boolean) {
    setProblem(null);
    try {
      const answer = await tellMe.mutateAsync({
        classId: klass.id,
        on,
        ...(forPerson ? { forPersonId: forPerson.id } : {}),
      });
      if (answer.result === "refused") refuse(klass.id, answer.message);
      else await mine.refetch?.();
    } catch {
      refuse(klass.id, t("gym.waitlist.bellFailed"));
    }
  }

  /**
   * Takes back a booking just made, or a place on a waitlist. A booking that would now cost a late
   * cancel is asked about.
   */
  async function undoBooking({
    bookingId,
    klass,
    waiting,
  }: {
    bookingId: string;
    klass: TimetableClass;
    waiting?: true;
  }) {
    setNotice(null);
    setProblem(null);
    try {
      if (waiting) {
        const left = await leave.mutateAsync({ bookingId });
        if (left.result === "refused") refuse(null, left.message);
        else reload();
        return;
      }
      const answer = await cancel.mutateAsync({ bookingId });
      if (answer.result === "refused") {
        refuse(null, answer.message);
        return;
      }
      if (answer.state === "late_cancelled") {
        // On the class's own page, with what it costs and the way to keep the booking.
        find.pickDay(dateIn(klass.startsAt, klass.timeZone));
        setOpenId(klass.id);
        setAsked({
          kind: "cancel",
          classId: klass.id,
          bookingId,
          state: answer.state,
          message: answer.message,
          withChildren: false,
          fee: answer.fee ?? null,
          makeUp: Boolean(answer.makeUp),
        });
        return;
      }
      const result = await cancel.mutateAsync({ bookingId, confirm: true, expect: answer.state });
      if (result.result === "refused") refuse(null, result.message);
      else reload();
    } catch {
      refuse(null, CANCEL_FAILED);
    }
  }

  // Opened from an alert about a place in a full class: that class, on its own day.
  const rung = bellFor(openAt, mine.data?.placeAlerts);
  const rungClass = rung?.classId;
  const rungAt = location && rung?.location !== location ? (rung?.location ?? null) : null;
  const rungDay = rung && dateIn(rung.startsAt, rung.timeZone);
  const { pickDay } = find;
  useEffect(() => {
    if (!openId) setAway(null);
  }, [openId]);
  useEffect(() => {
    if (!rungClass || !rungDay) return;
    pickDay(rungDay);
    setAway(rungAt);
    setOpenId(rungClass);
  }, [rungClass, rungDay, rungAt, pickDay]);

  const classes = timetable.data?.classes ?? [];
  const opened = classes.find((k) => k.id === openId);
  const answering = cancel.isPending || leave.isPending;
  const openedBooking = opened && bookingFor(opened.id, mine.data?.bookings);
  const link = useClassLink(bookings, openedBooking ?? null, now);
  // What pays for the opened class, while it is still to book.
  const paysWith = usePayWithRow(
    bookings,
    opened && mine.data && !openedBooking && !isPast(opened) && !opensLabel(opened)
      ? { classId: opened.id, forPersonId: chosen?.personId, zone: opened.timeZone }
      : null,
  );
  const openedWaiting = opened && waitingFor(opened.id, mine.data?.bookings);
  const place = openedBooking ?? openedWaiting;
  // What it needs, for whoever it is booked for: before it is booked, and on the booking.
  // Somebody with them (stage 181), booked or not: the host books both. Not to a class joined online.
  const mayBring =
    opened &&
    !forPerson &&
    !isPast(opened) &&
    !opened.online?.only &&
    (openedBooking || !opensLabel(opened));
  const guest = useBringSomeone(
    guests,
    mayBring ? { object: CLASS, id: opened.id } : null,
    opened?.title ?? "Class",
    () => void reload().catch(() => undefined),
  );
  const bring = useBring(
    { useState },
    bookings,
    opened && opened.state !== "cancelled" && mine.data
      ? place
        ? { bookingId: place.id }
        : { classId: opened.id, ...(forPerson ? { forPersonId: forPerson.id } : {}) }
      : null,
    {
      locked: Boolean(opened?.running),
      who: forPerson?.name ?? null,
      later: Boolean(opened && !place && inTheWay(opened)),
    },
  );
  // A class that has started or ended since it was read: the host says what is on now.
  const passed = classes.some(
    (k) =>
      k.state === "scheduled" &&
      ((!k.running && k.startsAt && Date.parse(k.startsAt) <= now) ||
        (k.endsAt && Date.parse(k.endsAt) <= now)),
  );
  useEffect(() => {
    if (passed && now) void fresh.current().catch(() => undefined);
  }, [passed, now]);
  useWholeScreen(Boolean(opened || due || needs || signs || adult || paying));

  /** "Cancel booking", which asks the host what it costs first. */
  const cancelIt = (klass: TimetableClass, bookingId: string): ClassViewAction => ({
    label: t("gym.app.booking.cancel"),
    quiet: true,
    busy: cancel.isPending,
    onPress: () => void askCancel(klass, bookingId),
  });

  /** Every week from this class on, which may ask first which adult comes with a child. */
  async function setWeekly(klass: TimetableClass, who: Who) {
    let asks = false;
    await weekly.set(
      klass.id,
      klass.title ?? "Class",
      klass.timeZone,
      who?.id,
      bring.gear,
      answers.of(klass.id, who?.id),
      (asked) => {
        asks = true;
        setAdult({ klass, asked, press: "weekly", who });
      },
    );
    if (!asks) setAdult(null);
  }

  /** A late cancel waiting for the member's yes. */
  function lateOf(klass: TimetableClass): LateCancel | null {
    if (asked?.kind !== "cancel" || asked.state !== "late_cancelled") return null;
    if (asked.classId !== klass.id) return null;
    return {
      message: asked.message,
      busy: answering,
      onYes: () => void confirm(klass, asked),
      onKeep: () => setAsked(null),
    };
  }

  /** "Every Tuesday" on a class's page; nothing where it cannot repeat, or while a cancel is asked. */
  function repeatOf(klass: TimetableClass): ClassViewProps["repeat"] {
    const offer = offered.data;
    if (!offer || !mine.data || asked || isPast(klass)) return null;
    if (!offer.may && !offer.repeatId) return null;
    const { repeatId } = offer;
    const theirs =
      bookingFor(klass.id, mine.data.bookings) ?? waitingFor(klass.id, mine.data.bookings);
    if (!repeatId && theirs?.online?.joining) return null;
    return {
      label: everyDay(offer),
      detail: t("gym.repeat.booksItself"),
      on: Boolean(repeatId) || everyWeek === klass.id,
      disabled: weekly.busy || book.isPending,
      onChange: (on) => {
        setToast(null);
        if (repeatId) weekly.askStop({ repeatId, weekday: offer.weekday, held: offer.held });
        else if (theirs) {
          void setWeekly(klass, forPerson);
        } else setEveryWeek(on ? klass.id : null);
      },
    };
  }

  /** "Book the next dates", where more than one is open; a repeat books them already. */
  function datesOf(klass: TimetableClass): NonNullable<ClassViewProps["rows"]> {
    const offer = offered.data;
    if (!offer || asked || isPast(klass) || offer.repeatId || offer.dates.length < 2) return [];
    return [
      {
        label: t("gym.repeat.datesRow"),
        line: t("gym.repeat.datesRowLine", {
          count: offer.dates.length,
          day: weekdayName(offer.weekday),
        }),
        // How they have what it needs is said once, on this page, for every date.
        onPress: () => {
          if (!bring.ready()) return;
          clear();
          setDatesOpen(true);
        },
      },
    ];
  }

  /** The foot of an opened class: what a press would do, every week too once that is on. */
  function footOf(klass: TimetableClass): { line?: string; actions: ClassViewAction[] } {
    const foot = classFoot(klass);
    const offer = offered.data;
    if (everyWeek !== klass.id || !offer || foot.actions.length) return foot;
    // Not open yet, or full with its waitlist closed: the weeks after it are still theirs to set.
    const said = bring.missing ?? bring.eachTime;
    return {
      ...(said ? { line: said } : {}),
      actions: [
        {
          label: t("gym.repeat.bookEvery", { day: weekdayName(offer.weekday) }),
          busy: weekly.busy,
          onPress: () => {
            if (bring.ready()) void setWeekly(klass, forPerson);
          },
        },
      ],
    };
  }

  function classFoot(klass: TimetableClass): { line?: string; actions: ClassViewAction[] } {
    const booking = bookingFor(klass.id, mine.data?.bookings);
    const waiting = waitingFor(klass.id, mine.data?.bookings);
    // A late one is asked in its sheet, over the page.
    if (asked && asked.classId === klass.id && !lateOf(klass)) {
      const leaving = asked.kind === "leave";
      return {
        line: leaving
          ? t("gym.bookings.leaveWaitlist", { className: klass.title ?? "Class" })
          : asked.message,
        actions: [
          {
            label: leaving ? t("gym.app.class.leaveWaitlist") : t("gym.app.booking.cancel"),
            destructive: true,
            busy: answering,
            onPress: () => void confirm(klass, asked),
          },
          {
            label: leaving ? t("gym.bookings.stayOnWaitlist") : t("gym.bookings.keepBooking"),
            quiet: true,
            // Not while the yes is on its way: the answer would come back to a closed question.
            disabled: answering,
            onPress: () => setAsked(null),
          },
        ],
      };
    }
    if (klass.state === "cancelled") {
      const next = nextOne(klass);
      return {
        actions: next
          ? [
              {
                label: next.see,
                onPress: () => {
                  setOpenId(null);
                  clear();
                  find.pickDay(next.date);
                },
              },
            ]
          : [],
      };
    }
    if (booking) {
      if (booking.cannotCancel && !klass.running) {
        return withLink({ line: t("gym.app.booking.tooLate"), actions: [] }, link);
      }
      // Once it has begun there is nothing left to cancel.
      return withLink(
        {
          ...(bring.line ? { line: bring.line } : {}),
          actions: klass.running ? [] : [cancelIt(klass, booking.id)],
        },
        link,
      );
    }
    if (klass.running) return { line: t("gym.classes.started"), actions: [] };
    // Whether it is theirs already is not known: it is never offered as one to book.
    if (!mine.data && !mine.isPending) {
      return {
        line: NOT_LOADED,
        actions: [{ label: "Try again", quiet: true, onPress: reload }],
      };
    }
    const unanswered = !forPerson && !waiting ? waitingOn(klass, guardian.data) : null;
    if (unanswered) {
      const { ask } = unanswered;
      const again = Date.now() >= Date.parse(ask.askAgainFrom);
      if (!again && !ask.againAt) return { actions: [] };
      return {
        line: t("gym.app.agree.paperForm"),
        actions: again
          ? [
              {
                label: t("gym.app.agree.askAgain"),
                busy: asking,
                onPress: () => void askThemAgain(klass, ask.documentIds),
              },
            ]
          : [],
      };
    }
    // Nothing to press before it opens: the page says when that is.
    if (!waiting && opensLabel(klass)) return { actions: [] };
    const way = waiting ? null : inTheWay(klass);
    if (way) return wayFoot(klass, way);
    const full = klass.places.status === "sold_out";
    // Here or online: which one is theirs to say.
    const also = Boolean(klass.online && !klass.online.only);
    const repeating = everyWeek === klass.id;
    const joinOnline: ClassViewAction[] =
      also && !repeating
        ? [
            {
              label: t("gym.classes.joinOnline"),
              quiet: true,
              busy: book.isPending || mine.isPending,
              onPress: () => void bookIt(klass, "online", forPerson),
            },
          ]
        : [];
    const bookClass: ClassViewAction = {
      label: bring.withPrice(
        repeating && offered.data
          ? t("gym.repeat.bookEvery", { day: weekdayName(offered.data.weekday) })
          : t(also ? "gym.classes.bookHere" : "gym.app.class.bookClass"),
      ),
      // Until the member's own bookings are read, a class of theirs would look unbooked.
      busy: book.isPending || mine.isPending,
      onPress: () => {
        if (bring.ready()) void bookIt(klass, "book", forPerson);
      },
    };
    const answer = waiting && answerTo.footOf(waiting, bring.ready);
    if (answer) return answer;
    if (waiting) {
      return {
        actions: [
          // A place has come free and the waitlist no longer moves people in: theirs to take.
          ...(full ? [] : [bookClass]),
          {
            label: t("gym.app.class.leaveWaitlist"),
            destructive: true,
            onPress: () => {
              setProblem(null);
              setAsked({ kind: "leave", classId: klass.id, bookingId: waiting.id });
            },
          },
        ],
      };
    }
    if (full) {
      // The bell, whether or not the waitlist still takes people: a place may open to anyone.
      const rings = Boolean(bellFor(klass.id, mine.data?.placeAlerts));
      const bell: ClassViewAction = {
        label: t(rings ? "gym.waitlist.bellOff" : "gym.waitlist.bellOn"),
        quiet: true,
        busy: tellMe.isPending || mine.isPending,
        onPress: () => void ring(klass, !rings),
      };
      const says = rings ? t("gym.waitlist.bellIsOn") : null;
      if (!canJoinWaitlist(klass)) {
        const closed = waitlistFull(klass) && waitlistOpen(klass) ? waitlistDoes(klass) : null;
        return {
          line: [closed, says].filter(Boolean).join(" "),
          actions: [bell, ...joinOnline],
        };
      }
      return {
        line: says ?? waitlistDoes(klass),
        actions: [
          {
            label: t("gym.app.class.joinWaitlist"),
            busy: book.isPending || mine.isPending,
            onPress: () => void bookIt(klass, "join", forPerson),
          },
          bell,
          ...joinOnline,
        ],
      };
    }
    if (alone === klass.id && payOffer?.on && payOffer.price !== null && payOffer.currency) {
      // What they borrow or buy for it is on the same payment.
      const price = bring.byCard(payOffer.price, payOffer.currency);
      const said = bring.missing ?? bring.added;
      return {
        ...(said ? { line: said } : {}),
        actions: [
          {
            label: t("gym.app.class.pay", { price }),
            busy: book.isPending || mine.isPending,
            onPress: () => {
              if (bring.ready()) void bookIt(klass, "pay", forPerson);
            },
          },
          ...joinOnline,
        ],
      };
    }
    return {
      // What the host says would pay for it; until it has, the words name what a member holds.
      line:
        bring.missing ??
        [
          t("gym.bookings.bookedWith", {
            membershipName: paysWith.title ?? "your membership or pass",
          }),
          repeating ? (bring.eachTime ?? bring.line) : bring.line,
        ]
          .filter(Boolean)
          .join(" "),
      actions: [bookClass, ...joinOnline],
    };
  }

  // Who is booked for: the member, or a child linked to them (ADR 0540).
  const children = people.filter((p) => !p.self);
  const chooser = children.length ? (
    <WhoFor
      people={children}
      value={chosen?.personId ?? null}
      onChange={(id) => {
        setPersonId(id);
        clear();
      }}
    />
  ) : null;

  if (paying && pay) {
    const { klass, who } = paying;
    const over = (message: string) => {
      setPaying(null);
      setUncovered(null);
      close(klass.id);
      setNotice({ message });
      void reload();
    };
    return (
      <PayStep
        pay={pay}
        order={{ id: paying.orderId, minutes: paying.minutes }}
        what={[
          { title: klass.title ?? "Class", detail: who?.name ?? "" },
          { title: classTime(klass) },
        ]}
        back={klass.title ?? "Class"}
        onBack={() => setPaying(null)}
        onPaid={() => {
          const words = classPaidWords(klass, who?.name);
          over(words);
          if (!paying.weekly) return;
          // The weeks after are paid for by what they hold then, never by the card (ADR 2311).
          paidFirst.current = words;
          const { id, title: name, timeZone } = klass;
          const { gear, comes } = paying.weekly;
          void weekly.set(id, name ?? "Class", timeZone, who?.id, gear, comes);
        }}
        onGone={(words) => {
          setPaying(null);
          refuse(klass.id, words);
        }}
        onPaying={over}
      />
    );
  }

  if (needs)
    return (
      <BirthDateStep
        key={`${needs.klass.id}:${needs.asked.personId}`}
        asked={needs.asked}
        hooks={bookings}
        back={needs.klass.title ?? "Class"}
        onBack={() => setNeeds(null)}
        onGiven={() => bookIt(needs.klass, needs.press, needs.who)}
      />
    );

  if (adult)
    return (
      <AdultStep
        key={`${adult.klass.id}:${adult.asked.reason}`}
        asked={adult.asked}
        gear={{ bookings, classId: adult.klass.id }}
        back={adult.klass.title ?? "Class"}
        onBack={() => setAdult(null)}
        {...(adult.press === "join" ? { submitLabel: t("gym.app.class.joinWaitlist") } : {})}
        onAnswer={(answer) => {
          const { klass, press, who } = adult;
          answers.add(klass.id, who?.id, answer);
          return press === "weekly" ? setWeekly(klass, who) : bookIt(klass, press, who);
        }}
      />
    );

  if (signs && signing)
    return (
      <SignStep
        key={`${signs.klass.id}:${signs.asked.personId}`}
        asked={signs.asked}
        hooks={signing}
        back={signs.klass.title ?? "Class"}
        onBack={() => setSigns(null)}
        onSigned={() => bookIt(signs.klass, signs.press, signs.who)}
      />
    );

  if (due && agreements)
    return (
      <AgreementStep
        agreements={agreements}
        documents={due.documents}
        back={due.klass.title ?? "Class"}
        onBack={() => {
          setDue(null);
          void Promise.resolve(guardian.refetch?.()).catch(() => undefined);
        }}
        submitLabel={t(
          due.press === "join" ? "gym.app.agree.andJoinWaitlist" : "gym.app.agree.andBook",
        )}
        guardianLine={t("gym.app.agree.guardianLine")}
        ask={{
          about: { object: CLASS, id: due.klass.id },
          zone: due.klass.timeZone,
          words: askWords(),
        }}
        onAgreed={() => bookIt(due.klass, due.press, due.who, true)}
      />
    );

  if (guest.page) return guest.page;

  if (opened && datesOpen && offered.data)
    return (
      <DatesPage
        bookings={bookings}
        offer={offered.data}
        className={opened.title ?? "Class"}
        zone={opened.timeZone}
        forPersonId={forPerson?.id}
        forName={forPerson?.name}
        asksAdult={opened.adult.under !== null || opened.adult.tick !== null}
        bring={opened && !place ? bring : undefined}
        onBack={() => setDatesOpen(false)}
        onBooked={(said) => {
          setDatesOpen(false);
          setOpenId(null);
          setNotice({ message: said });
          void reload();
        }}
      />
    );

  const presses: RowPresses = {
    open: (klass) => {
      setOpenId(klass.id);
      clear();
      // Agreed to on another phone since, perhaps.
      // So may a coach have ticked off what it needs.
      if (waits || klass.needs?.met === false) void reload().catch(() => undefined);
    },
    book: (klass, press) => {
      if (book.isPending) return;
      clear();
      setBookingId(klass.id);
      void bookIt(klass, press, forPerson).finally(() => setBookingId(null));
    },
  };
  const groups: TimetableViewProps["groups"] = byDay(classes).map((one) => ({
    id: one.date,
    // The strip says which day it is; with a filter the list runs over several.
    label: find.filtered ? one.label : null,
    rows: one.items.map((klass) => classRow(klass, mine.data?.bookings, bookingId, presses)),
  }));
  const undo = notice?.undo;
  if (opened && coaches && coachOf?.classId === opened.id) {
    return coaches.render({
      id: coachOf.id,
      back: opened.title ?? "Class",
      onBack: () => setCoachOf(null),
      onClass: (klass) => {
        clear();
        setCoachOf(null);
        // What they filter by may leave the class out: it is asked for by its day alone.
        find.clear();
        find.pickDay(dateIn(klass.startsAt, klass.timeZone));
        setOpenId(klass.id);
      },
    });
  }
  const coach = opened?.staffMember?.id;
  const refusedHere = problem && problem.classId === opened?.id ? problem : null;
  const notAnswered = openedWaiting ? answerTo.problemOf(openedWaiting) : null;
  return (
    <View style={{ flex: 1 }}>
      {opened ? (
        <ClassView
          back={title}
          onBack={() => {
            setOpenId(null);
            clear();
          }}
          className={opened.title ?? "Class"}
          when={classTime(opened)}
          facts={classFacts(
            opened,
            bookingFor(opened.id, mine.data?.bookings),
            openedWaiting,
            now,
            people.find((p) => p.self)?.personId,
          ).map((fact) =>
            coach && coaches?.has(coach) && fact.label === t("gym.bookings.coach")
              ? { ...fact, onPress: () => setCoachOf({ classId: opened.id, id: coach }) }
              : fact,
          )}
          going={<WhosGoing bookings={bookings} photos={photos} klass={opened} now={now} />}
          notice={noticeOf(opened)}
          toast={toast}
          problem={
            notAnswered ??
            (refusedHere && !refusedHere.agreed ? refusedHere.text : null) ??
            weekly.problem
          }
          repeat={repeatOf(opened)}
          rows={[...paysWith.rows, ...datesOf(opened), ...guest.rows]}
          {...footOf(opened)}
        >
          <WhatToBring bring={bring} />
        </ClassView>
      ) : null}
      <LateCancelSheet late={opened ? lateOf(opened) : null} />
      {opened ? null : (
        <TimetableView
          title={title}
          above={chooser}
          days={find.days(mine.data?.bookings)}
          picked={find.day}
          onDay={(date) => {
            find.pickDay(date);
            clear();
          }}
          onFilter={find.openFilter}
          chosen={find.chosen}
          onClear={find.clear}
          groups={groups}
          // The member's own classes are marked, so the list waits for them: a class they have
          // booked is never shown as one still to book.
          loading={(!timetable.data && !timetable.error) || mine.isPending}
          problem={
            problem?.text ??
            (!timetable.data && timetable.error
              ? t("gym.classes.notLoaded")
              : (weekly.problem ?? (mine.data || mine.isPending ? null : NOT_LOADED)))
          }
          {...(!timetable.data && timetable.error
            ? { onAgain: () => void reload().catch(() => undefined) }
            : {})}
          empty={find.empty()}
          more={find.more}
          notice={
            notice
              ? {
                  message: notice.message,
                  ...(undo
                    ? {
                        action: t("gym.app.undo"),
                        onAction: () => {
                          setNotice(null);
                          undo();
                        },
                      }
                    : {}),
                }
              : null
          }
        />
      )}
      <FilterSheet
        {...find.sheet}
        onShow={() => {
          find.sheet.onShow();
          clear();
        }}
      />
      <StopSheet steps={weekly} />
      {paysWith.sheet}
    </View>
  );
}
