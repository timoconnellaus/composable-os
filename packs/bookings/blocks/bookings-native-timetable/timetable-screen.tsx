// The timetable in the gym's app (stage 31a, decision 9; drawn by ClassesView and ClassView, both
// written by hand to match the mock-up the owner agreed, ADR 1770): book and cancel with the
// membership or pass a member already holds. Nothing is bought here: a member with nothing to
// spend is told so by the host, and buys on the website. Whether booking is open, the places left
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
// "Every Tuesday" on a class's page (stage 166; .kim/mockups/gym/classes/, "class-rep") books it each
// week from then on: pressed before booking, the foot books both at once; on a class of theirs it
// is set at the press, and turning it off asks what becomes of those already booked. "Book the next
// dates" books several in one go.
//
// Not designed yet, so the old screen's way stays: booking for a child, loading and a failed load.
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
  namesInWords,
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
  cancelByOf,
  classTime,
  everyDay,
  lengthAndCoach,
  nextOpening,
  opensLabel,
  placesLabel,
  placesOf,
  refusalMessage,
  startsLabel,
  timeAndTitle,
  useWeeklyBooking,
  waitingFor,
  waitlistCloses,
  waitlistOpen,
  waitlistPlace,
  weekdayName,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useEffect, useRef, useState } from "react";
import { AppState, View } from "react-native";
import { AgreementStep } from "../native-agree/agreement-step.tsx";
import type { AskHooks, AskWords } from "../native-agree/ask-guardian.tsx";
import { Button } from "../native-base/button.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { useWholeScreen } from "../native-base/whole-screen.ts";
import { BirthDateStep } from "../native-birth-date/birth-date-step.tsx";
import {
  ClassView,
  type ClassViewAction,
  type ClassViewFact,
  type ClassViewProps,
} from "./class-view.tsx";
import { ClassesView, type ClassesViewDay } from "./classes-view.tsx";
import { DatesPage, StopSheet } from "./repeat-parts.tsx";

type Hooks = Pick<
  BookingsHooks,
  | "useTimetable"
  | "useMyBookings"
  | "useBook"
  | "useCancel"
  | "useLeaveWaitlist"
  | "useFamily"
  | "useGiveBirthDate"
  | "useRepeatFor"
  | "useRepeatSet"
  | "useRepeatSkip"
  | "useRepeatStop"
  | "useRepeatFollow"
  | "useBookDates"
>;

/** The agreements hooks the inline step uses; with the ask ones, a child can ask a parent. */
export type TimetableAgreements = Pick<AgreementsHooks, "useDue" | "useAccept"> & Partial<AskHooks>;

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

/** How long the list says what just happened. */
const NOTICE_MS = 8000;

/** A class's status in the list: booked, the waitlist place, or its places. */
function statusOf(klass: TimetableClass, bookings: readonly MyBooking[] | undefined): string {
  if (bookingFor(klass.id, bookings)) return t("gym.bookings.booked");
  const waiting = waitingFor(klass.id, bookings);
  if (waiting) return waitlistPlace(waiting.position);
  return opensLabel(klass) || placesLabel(klass.places);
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
  add(t("gym.bookings.ages"), klass.ages);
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
  add(t("gym.bookings.cancelForFree"), cancelByOf(klass));
  return facts;
}

/**
 * What waits for the member's yes on a class's page: a cancel the host has answered for (in time
 * or late, and what it costs), or leaving its waitlist.
 */
type Asked = { classId: string; bookingId: string } & (
  | { kind: "cancel"; state: "cancelled" | "late_cancelled"; message: string }
  | { kind: "leave" }
);

/** What was pressed on a class: "Book class" or "Join the waitlist". */
type Press = "book" | "join";

/** The child a class is booked for; null for the member. */
type Who = { id: string; name: string } | null;

export function TimetableScreen({
  title = t("gym.app.titleClasses"),
  bookings,
  agreements,
}: {
  /** The screen's title, which an opened class's way back names. */
  title?: string;
  bookings: Hooks;
  /** For what must be agreed to first, shown inline. Without it, the refusal is only named. */
  agreements?: TimetableAgreements;
}) {
  const family = bookings.useFamily();
  const people = family.data?.people ?? [];
  const [personId, setPersonId] = useState<string | null>(null);
  const chosen = people.find((p) => p.personId === personId && !p.self);
  // Read for whoever is booked for: a child's plan opens a class at its own time.
  const timetable = bookings.useTimetable(chosen ? { forPersonId: chosen.personId } : {});
  // Drawn again as the next class opens: its Book button is there on the minute.
  const [, redraw] = useState(0);
  const opensIn = nextOpening(timetable.data?.classes);
  useEffect(() => {
    if (opensIn === null) return undefined;
    const timer = setTimeout(() => redraw((n) => n + 1), opensIn + 250);
    return () => clearTimeout(timer);
  }, [opensIn]);
  const mine = bookings.useMyBookings(chosen ? { personId: chosen.personId } : {});
  const book = bookings.useBook();
  const cancel = bookings.useCancel();
  const leave = bookings.useLeaveWaitlist();
  // What just happened (on the list, with its Undo for a booking), and what was refused, with
  // the class it was refused for (none: an Undo's, from the list).
  const [notice, setNotice] = useState<{
    message: string;
    undo?: () => void;
  } | null>(null);
  const [problem, setProblem] = useState<{
    classId: string | null;
    text: string;
    /** It was refused after they agreed to what was asked: that is kept, and said. */
    agreed?: boolean;
  } | null>(null);
  // The class opened (its own page), and what waits there for the member's yes.
  const [openId, setOpenId] = useState<string | null>(null);
  const [asked, setAsked] = useState<Asked | null>(null);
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
  // What is on the screen now, for an answer that comes in later.
  const now = useRef({ openId, personId });
  now.current = { openId, personId };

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
      timetable.refetch?.(),
      mine.refetch?.(),
      guardian.refetch?.(),
      ...(now.current.openId ? [offered.refetch?.()] : []),
    ]);
  const weekly = useWeeklyBooking({ useState }, bookings, {
    // On the class's page while it is open; on the list, with what takes it back, once it is not.
    said: (message, undo) => {
      if (now.current.openId) setToast(message);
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
    let outcome: AgreementsOutcome<BookResult>;
    try {
      outcome = await withAgreements(() =>
        book.mutateAsync({
          classId: klass.id,
          ...(who ? { forPersonId: who.id } : {}),
          ...(agreed && press === "book" ? { waitlist: false } : {}),
        }),
      );
    } catch (error) {
      setNeeds(null);
      await refused(
        purchaseErrorWords(error) ?? "We could not book that just now. Try again soon.",
        false,
      );
      return;
    }
    // Whatever the answer, a date of birth given a moment ago is behind them.
    setNeeds(null);
    if (outcome.kind === "due") {
      // Only while the class is still open, for the same person: a late answer never takes over
      // what the member has moved on to.
      const here = now.current.openId === klass.id && now.current.personId === (who?.id ?? null);
      if (agreements && here) setDue({ klass, documents: outcome.documents, press, who });
      else {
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
      const here = now.current.openId === klass.id && now.current.personId === (who?.id ?? null);
      if (asksBirthDate(age) && here) {
        setDue(null);
        setNeeds({ klass, asked: age, press, who });
        return;
      }
      await refused(
        agreed && result.reason === "full" ? t("gym.app.agree.nowFull") : refusalMessage(result),
      );
      return;
    }
    setDue(null);
    const repeating = everyWeek === klass.id;
    if (result.result === "booked") {
      // Back on the list, which says so and takes it back at one press.
      close(klass.id);
      setNotice({
        message: t("gym.bookings.bookedNamed", {
          className: who ? `${name} for ${who.name}` : name,
          when: startsLabel(klass),
        }),
        undo: () => void undoBooking({ bookingId: result.bookingId, classId: klass.id }),
      });
    }
    // Every week too: said in place of the booking, and taken back whole.
    if (repeating) {
      if (result.result === "booked") now.current = { ...now.current, openId: null };
      await weekly.set(klass.id, name, klass.timeZone, who?.id);
      return;
    }
    // Waiting: the page now says their place on the waitlist.
    void reload();
  }

  /** Asks the host what a cancel would do: in time or late, and what it costs. */
  async function askCancel(klass: TimetableClass, bookingId: string) {
    setProblem(null);
    try {
      const answer = await cancel.mutateAsync({ bookingId });
      if (answer.result === "refused") refuse(klass.id, refusalMessage(answer));
      else {
        setAsked({
          kind: "cancel",
          classId: klass.id,
          bookingId,
          state: answer.state,
          message: answer.message,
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
      } else if (now.current.openId === klass.id) {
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
    if (problem?.classId === klass.id && problem.agreed) {
      return { title: problem.text, line: t("gym.app.agree.saved") };
    }
    const theirs = bookingFor(klass.id, mine.data?.bookings);
    if (!mine.data || theirs || waitingFor(klass.id, mine.data.bookings)) return null;
    // Not open for them yet: when it opens, before anything they may be asked to agree to.
    const opens = opensLabel(klass);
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

  /** Takes back a booking just made. One that would now cost a late cancel is asked about. */
  async function undoBooking({ bookingId, classId }: { bookingId: string; classId: string }) {
    setNotice(null);
    setProblem(null);
    try {
      const answer = await cancel.mutateAsync({ bookingId });
      if (answer.result === "refused") {
        refuse(null, answer.message);
        return;
      }
      if (answer.state === "late_cancelled") {
        // On the class's own page, with what it costs and the way to keep the booking.
        setOpenId(classId);
        setAsked({
          kind: "cancel",
          classId,
          bookingId,
          state: answer.state,
          message: answer.message,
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

  const classes = timetable.data?.classes ?? [];
  const opened = classes.find((k) => k.id === openId);
  const answering = cancel.isPending || leave.isPending;
  useWholeScreen(Boolean(opened || due));

  /** "Every Tuesday" on a class's page; nothing where it cannot repeat, or while a cancel is asked. */
  function repeatOf(klass: TimetableClass): ClassViewProps["repeat"] {
    const offer = offered.data;
    if (!offer || !mine.data || asked || (!offer.may && !offer.repeatId)) return null;
    const { repeatId } = offer;
    const theirs =
      bookingFor(klass.id, mine.data.bookings) ?? waitingFor(klass.id, mine.data.bookings);
    return {
      label: everyDay(offer),
      detail: t("gym.repeat.booksItself"),
      on: Boolean(repeatId) || everyWeek === klass.id,
      disabled: weekly.busy || book.isPending,
      onChange: (on) => {
        setToast(null);
        if (repeatId) weekly.askStop({ repeatId, weekday: offer.weekday, held: offer.held });
        else if (theirs) {
          void weekly.set(klass.id, klass.title ?? "Class", klass.timeZone, forPerson?.id);
        } else setEveryWeek(on ? klass.id : null);
      },
    };
  }

  /** "Book the next dates", where more than one is open; a repeat books them already. */
  function datesOf(): NonNullable<ClassViewProps["rows"]> {
    const offer = offered.data;
    if (!offer || asked || offer.repeatId || offer.dates.length < 2) return [];
    return [
      {
        label: t("gym.repeat.datesRow"),
        line: t("gym.repeat.datesRowLine", {
          count: offer.dates.length,
          day: weekdayName(offer.weekday),
        }),
        onPress: () => {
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
    return {
      actions: [
        {
          label: t("gym.repeat.bookEvery", { day: weekdayName(offer.weekday) }),
          busy: weekly.busy,
          onPress: () =>
            void weekly.set(klass.id, klass.title ?? "Class", klass.timeZone, forPerson?.id),
        },
      ],
    };
  }

  function classFoot(klass: TimetableClass): { line?: string; actions: ClassViewAction[] } {
    const booking = bookingFor(klass.id, mine.data?.bookings);
    const waiting = waitingFor(klass.id, mine.data?.bookings);
    if (asked && asked.classId === klass.id) {
      const leaving = asked.kind === "leave";
      return {
        line: leaving
          ? t("gym.bookings.leaveWaitlist", { className: klass.title ?? "Class" })
          : asked.message,
        actions: [
          {
            label: leaving
              ? t("gym.app.class.leaveWaitlist")
              : asked.state === "late_cancelled"
                ? t("gym.app.booking.cancelLate")
                : t("gym.app.booking.cancel"),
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
    if (booking) {
      return {
        actions: [
          {
            label: t("gym.app.booking.cancel"),
            quiet: true,
            busy: cancel.isPending,
            onPress: () => void askCancel(klass, booking.id),
          },
        ],
      };
    }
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
    const full = klass.places.status === "sold_out";
    const bookClass: ClassViewAction = {
      label:
        everyWeek === klass.id && offered.data
          ? t("gym.repeat.bookEvery", { day: weekdayName(offered.data.weekday) })
          : t("gym.app.class.bookClass"),
      // Until the member's own bookings are read, a class of theirs would look unbooked.
      busy: book.isPending || mine.isPending,
      onPress: () => void bookIt(klass, "book", forPerson),
    };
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
      // Full, and its waitlist has closed: nothing to offer.
      if (!waitlistOpen(klass)) return { actions: [] };
      const time = waitlistCloses(klass);
      return {
        line: time ? t("gym.bookings.aPlaceThatComesFreeBefore", { time }) : undefined,
        actions: [
          {
            label: t("gym.app.class.joinWaitlist"),
            busy: book.isPending || mine.isPending,
            onPress: () => void bookIt(klass, "join", forPerson),
          },
        ],
      };
    }
    return {
      // What would pay for the class is not given by the host before booking: the words name
      // what a member holds.
      line: t("gym.bookings.bookedWith", { membershipName: "your membership or pass" }),
      actions: [bookClass],
    };
  }

  // Who is booked for: the member, or a child linked to them. Not designed yet (ADR 0540).
  const chooser =
    people.length > 1 ? (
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
    ) : null;

  if (!timetable.data)
    return (
      <Screen title={title}>
        {timetable.error ? (
          <Text tone="danger" accessibilityRole="alert">
            We could not load the timetable.
          </Text>
        ) : (
          <Loading />
        )}
      </Screen>
    );
  // The member's own classes are marked in the list, so it waits for them: a class they have
  // booked is never shown as one still to book.
  if (mine.isPending && !opened)
    return (
      <Screen title={title}>
        {chooser}
        <Loading />
      </Screen>
    );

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

  if (opened && datesOpen && offered.data)
    return (
      <DatesPage
        bookings={bookings}
        offer={offered.data}
        className={opened.title ?? "Class"}
        zone={opened.timeZone}
        forPersonId={forPerson?.id}
        onBack={() => setDatesOpen(false)}
        onBooked={(said) => {
          setDatesOpen(false);
          setOpenId(null);
          setNotice({ message: said });
          void reload();
        }}
      />
    );

  const undo = notice?.undo;
  const refusedHere = problem && problem.classId === opened?.id ? problem : null;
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
            waitingFor(opened.id, mine.data?.bookings),
          )}
          notice={noticeOf(opened)}
          toast={toast}
          problem={(refusedHere && !refusedHere.agreed ? refusedHere.text : null) ?? weekly.problem}
          repeat={repeatOf(opened)}
          rows={datesOf()}
          {...footOf(opened)}
        />
      ) : (
        <ClassesView
          title={title}
          above={chooser}
          days={classDays(classes, mine.data?.bookings, (klass) => {
            setOpenId(klass.id);
            clear();
            // Agreed to on another phone since, perhaps.
            if (waits) void reload().catch(() => undefined);
          })}
          problem={problem?.text ?? weekly.problem ?? (mine.data ? null : NOT_LOADED)}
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
      <StopSheet steps={weekly} />
    </View>
  );
}

function Loading() {
  return (
    <Text tone="muted" accessibilityRole="progressbar">
      Loading the timetable…
    </Text>
  );
}
