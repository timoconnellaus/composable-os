// The timetable in the gym's app (stage 31a, decision 9; stage 154: the days, the filter, cancelled
// classes, stand-ins and joining online; drawn by TimetableView, FilterSheet and ClassView, all
// written by hand to match the mock-ups the owner agreed, ADR 1770): book and cancel with the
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
// What is filtered is the host's to answer, over every class in the days shown. The filter is kept
// on the phone. An online class's link is asked for only by whoever is booked, once it is open.
//
// Not designed yet, so the old screen's way stays: booking for a child.
// Not built: a class the membership does not cover (the host says so only when a booking is
// refused) and classes kept while there is no signal.
import {
  type AgreementsHooks,
  type AgreementsOutcome,
  type AskedState,
  askedTime,
  dateIn,
  formatClock,
  namesInWords,
  purchaseErrorWords,
  type RefusedDocument,
  todayIn,
  withAgreements,
} from "@composable-os/client";
import type {
  BookingsHooks,
  BookResult,
  MyBooking,
  TimetableClass,
} from "@composable-os/pack-bookings/client";
import {
  ANY_CLASS,
  bookingFor,
  byDay,
  type ClassFilter,
  cancelByLabel,
  cancelByOf,
  cancelledLine,
  chosenChips,
  classLength,
  classLine,
  classTime,
  coachOf,
  dayName,
  filterGroups,
  isFiltered,
  linkLine,
  linkOpen,
  nextOne,
  noneOn,
  placesOf,
  placesOfLabel,
  readFilter,
  refusalMessage,
  showLabel,
  startsLabel,
  stillThere,
  streamHex,
  timetableDays,
  timetableInputs,
  viewerTimeZone,
  waitingFor,
  waitlistCloses,
  waitlistOpen,
  waitlistPlace,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, View } from "react-native";
import { AgreementStep } from "../native-agree/agreement-step.tsx";
import type { AskHooks, AskWords } from "../native-agree/ask-guardian.tsx";
import { Button } from "../native-base/button.tsx";
import { Text } from "../native-base/text.tsx";
import { useWholeScreen } from "../native-base/whole-screen.ts";
import { useClassLink, useClock, withLink } from "./class-link.tsx";
import { ClassView, type ClassViewAction, type ClassViewFact } from "./class-view.tsx";
import { FilterSheet } from "./filter-sheet.tsx";
import {
  TimetableView,
  type TimetableViewProps,
  type TimetableViewRow,
} from "./timetable-view.tsx";

type Hooks = Pick<
  BookingsHooks,
  | "useTimetable"
  | "useMyBookings"
  | "useBook"
  | "useCancel"
  | "useLeaveWaitlist"
  | "useFamily"
  | "useJoinLink"
>;

/** Somewhere on the phone to keep a few words (AsyncStorage, or anything shaped like it). */
export interface PhoneStorage {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
}

/** Where the filter is kept on the phone. */
const FILTER_KEY = "bookings.classFilter";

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

/** What a row of the timetable does. */
interface RowPresses {
  open: (klass: TimetableClass) => void;
  /** Books, or joins the waitlist of, a class from its row. */
  book: (klass: TimetableClass, press: Press) => void;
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
  else if (waiting) Object.assign(row, { status: waitlistPlace(waiting.position), mine: true });
  else if (bookings && !klass.running) {
    const full = klass.places.status === "sold_out";
    // A full class can still be joined online where it is that too: its own page has both.
    const also = klass.online && !klass.online.only;
    if (!full || waitlistOpen(klass)) {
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
 * A class's facts on its own page: who and where, then the member's place (booked, on the
 * waitlist) or the places left, and until when a cancel is free.
 */
export function classFacts(
  klass: TimetableClass,
  booking: MyBooking | undefined,
  waiting: MyBooking | undefined,
  now = Date.now(),
): ClassViewFact[] {
  const facts: ClassViewFact[] = [];
  const add = (label: string, value: string | null | undefined) => {
    if (value) facts.push({ label, value });
  };
  add(t("gym.bookings.coach"), coachOf(klass, true));
  if (klass.state === "cancelled") {
    const next = nextOne(klass);
    add(next?.label ?? "", next?.when);
    return facts;
  }
  if (!klass.online?.only) add(t("gym.bookings.where"), klass.room?.name);
  const about = () => {
    add(t("gym.classes.labels"), klass.labels.map((label) => label.name).join(", "));
    add(t("gym.classes.goodToKnow"), klass.notes);
    add(t("gym.classes.ifWet"), klass.wetPlace);
  };
  const link = () => {
    if (klass.online) add(t("gym.classes.online"), linkLine(klass.online, klass.timeZone, now));
  };
  if (booking) {
    add(
      t("gym.bookings.yourPlace"),
      t(booking.online?.joining ? "gym.classes.joiningOnline" : "gym.bookings.booked"),
    );
    link();
    about();
    add(t("gym.bookings.cancelForFree"), cancelByLabel(booking));
    return facts;
  }
  // How many are left is the business's to say, or not.
  if (klass.places.available != null || klass.places.status === "sold_out") {
    add(
      t(klass.online && !klass.online.only ? "gym.classes.atTheGym" : "gym.bookings.placesLeft"),
      klass.online && !klass.online.only ? placesOfLabel(klass.places) : placesOf(klass.places),
    );
  }
  link();
  about();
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

/** What was pressed on a class: "Book class", "Join the waitlist" or "Join online". */
type Press = "book" | "join" | "online";

/** The child a class is booked for; null for the member. */
type Who = { id: string; name: string } | null;

export function TimetableScreen({
  bookings,
  agreements,
  storage,
}: {
  bookings: Hooks;
  /** For what must be agreed to first, shown inline. Without it, the refusal is only named. */
  agreements?: TimetableAgreements;
  /** Where the phone keeps what the classes are filtered by. Without it, until the app closes. */
  storage?: PhoneStorage | undefined;
}) {
  const now = useClock();
  // The business's own zone, learned from its classes; the phone's until then.
  const [zone, setZone] = useState<string | null>(null);
  const today = todayIn(zone ?? viewerTimeZone());
  const [pickedDay, setPickedDay] = useState<string | null>(null);
  const day = pickedDay && pickedDay > today ? pickedDay : today;
  const [filter, setFilter] = useFilter(storage);
  // What is chosen in the filter's sheet, before "Show 2 classes": null while it is closed.
  const [draft, setDraft] = useState<ClassFilter | null>(null);
  const inputs = timetableInputs(today, day, filter);
  const about = bookings.useTimetable(inputs.about);
  const counted = bookings.useTimetable(timetableInputs(today, today, draft ?? filter).about);
  const timetable = bookings.useTimetable(inputs.list);
  // What there is to filter by does not change with the filter: the last answer stands meanwhile.
  const [choices, setChoices] = useState(about.data?.choices);
  const learned = about.data ?? timetable.data;
  const learnedZone = learned?.classes[0]?.timeZone;
  useEffect(() => {
    if (learned) setChoices(learned.choices);
    if (learnedZone) setZone(learnedZone);
  }, [learned, learnedZone]);
  // A choice no longer on the timetable (a coach who left) is dropped, never left to hide it all.
  const there = about.data?.choices;
  useEffect(() => {
    const kept = stillThere(filter, there);
    if (kept !== filter) setFilter(kept);
  }, [filter, there, setFilter]);
  const family = bookings.useFamily();
  const people = family.data?.people ?? [];
  const [personId, setPersonId] = useState<string | null>(null);
  const chosen = people.find((p) => p.personId === personId && !p.self);
  const mine = bookings.useMyBookings(chosen ? { personId: chosen.personId } : {});
  const book = bookings.useBook();
  const cancel = bookings.useCancel();
  const leave = bookings.useLeaveWaitlist();
  // What just happened (on the list, with its Undo for a booking), and what was refused, with
  // the class it was refused for (none: an Undo's, from the list).
  const [notice, setNotice] = useState<{
    message: string;
    undo?: { bookingId: string; klass: TimetableClass };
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
  // What the host said must be agreed to first, for which class and person, and what was pressed.
  const [due, setDue] = useState<{
    klass: TimetableClass;
    documents: RefusedDocument[];
    press: Press;
    who: Who;
  } | null>(null);
  const forPerson: Who = chosen ? { id: chosen.personId, name: chosen.name } : null;
  const [toast, setToast] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  // A member under 18: whom they can ask to agree for them, and what they asked already.
  const { useAsked, useAsk } =
    agreements?.useAsked && agreements.useAsk
      ? { useAsked: agreements.useAsked, useAsk: agreements.useAsk }
      : NO_ASK;
  const guardian = useAsked();
  const askAgain = useAsk();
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
    Promise.all([timetable.refetch?.(), about.refetch?.(), mine.refetch?.(), guardian.refetch?.()]);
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
    let outcome: AgreementsOutcome<BookResult>;
    try {
      outcome = await withAgreements(() =>
        book.mutateAsync({
          classId: klass.id,
          ...(who ? { forPersonId: who.id } : {}),
          ...(press === "online" ? { online: true } : {}),
          ...(agreed && press === "book" ? { waitlist: false } : {}),
        }),
      );
    } catch (error) {
      await refused(
        purchaseErrorWords(error) ?? "We could not book that just now. Try again soon.",
        false,
      );
      return;
    }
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
      await refused(
        agreed && result.reason === "full"
          ? t("gym.app.agree.nowFull")
          : refusalMessage(result, klass.timeZone),
      );
      return;
    }
    setDue(null);
    if (result.result === "booked") {
      // Back on the list, which says so and takes it back at one press. Joining online with the
      // link open already, the class's page stays: it has the link now.
      if (press !== "online" || !linkOpen(klass.online, Date.now())) close(klass.id);
      setNotice({
        message: t("gym.bookings.bookedNamed", {
          className: who ? `${name} for ${who.name}` : name,
          when: startsLabel(klass),
        }),
        undo: { bookingId: result.bookingId, klass },
      });
    }
    // Waiting: the page now says their place on the waitlist.
    void reload();
  }

  /** Asks the host what a cancel would do: in time or late, and what it costs. */
  async function askCancel(klass: TimetableClass, bookingId: string) {
    setProblem(null);
    try {
      const answer = await cancel.mutateAsync({ bookingId });
      if (answer.result === "refused") refuse(klass.id, refusalMessage(answer, klass.timeZone));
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
          refuse(klass.id, refusalMessage(result, klass.timeZone));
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
    if (forPerson || !mine.data || theirs || waitingFor(klass.id, mine.data.bookings)) return null;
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
  async function undoBooking({ bookingId, klass }: { bookingId: string; klass: TimetableClass }) {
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
        setPickedDay(dateIn(klass.startsAt, klass.timeZone));
        setOpenId(klass.id);
        setAsked({
          kind: "cancel",
          classId: klass.id,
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
  const openedBooking = opened && bookingFor(opened.id, mine.data?.bookings);
  const link = useClassLink(bookings, openedBooking ?? null, now);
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
  useWholeScreen(Boolean(opened || due));

  /** "Cancel booking", which asks the host what it costs first. */
  const cancelIt = (klass: TimetableClass, bookingId: string): ClassViewAction => ({
    label: t("gym.app.booking.cancel"),
    quiet: true,
    busy: cancel.isPending,
    onPress: () => void askCancel(klass, bookingId),
  });

  /** What the foot of an opened class offers, and the line that goes with it. */
  function footOf(klass: TimetableClass): { line?: string; actions: ClassViewAction[] } {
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
                  setPickedDay(next.date);
                },
              },
            ]
          : [],
      };
    }
    if (booking) {
      // Once it has begun there is nothing left to cancel.
      return withLink({ actions: klass.running ? [] : [cancelIt(klass, booking.id)] }, link);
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
    const full = klass.places.status === "sold_out";
    // Here or online: which one is theirs to say.
    const also = Boolean(klass.online && !klass.online.only);
    const joinOnline: ClassViewAction[] = also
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
      label: t(also ? "gym.classes.bookHere" : "gym.app.class.bookClass"),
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
      if (!waitlistOpen(klass)) return { actions: joinOnline };
      const time = waitlistCloses(klass);
      return {
        line: time ? t("gym.bookings.aPlaceThatComesFreeBefore", { time }) : undefined,
        actions: [
          {
            label: t("gym.app.class.joinWaitlist"),
            busy: book.isPending || mine.isPending,
            onPress: () => void bookIt(klass, "join", forPerson),
          },
          ...joinOnline,
        ],
      };
    }
    return {
      // What would pay for the class is not given by the host before booking: the words name
      // what a member holds.
      line: t("gym.bookings.bookedWith", { membershipName: "your membership or pass" }),
      actions: [bookClass, ...joinOnline],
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

  const presses: RowPresses = {
    open: (klass) => {
      setOpenId(klass.id);
      clear();
      // Agreed to on another phone since, perhaps.
      if (waits) void reload().catch(() => undefined);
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
    label: isFiltered(filter) ? one.label : null,
    rows: one.items.map((klass) => classRow(klass, mine.data?.bookings, bookingId, presses)),
  }));
  const lastDay = groups.at(-1)?.id;
  /** Nothing to show: the next day there is something, else every class again. */
  function nothing(): TimetableViewProps["empty"] {
    const dates = about.data?.dates.filter((one) => one.date !== day);
    const later = dates?.find((one) => one.date > day) ?? dates?.[0];
    const see = later && {
      label: t("gym.classes.seeDay", { day: dayName(later.date, zone) }),
      onPress: () => setPickedDay(later.date),
    };
    if (isFiltered(filter)) {
      return {
        title: t("gym.classes.noneMatch"),
        action: see ?? { label: t("gym.classes.seeNone"), onPress: () => setFilter(ANY_CLASS) },
      };
    }
    return {
      title: noneOn(day, zone),
      action: see ?? null,
    };
  }
  const undo = notice?.undo;
  const refusedHere = problem && problem.classId === opened?.id ? problem : null;
  return (
    <View style={{ flex: 1 }}>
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
            now,
          )}
          notice={noticeOf(opened)}
          toast={toast}
          problem={refusedHere && !refusedHere.agreed ? refusedHere.text : null}
          {...footOf(opened)}
        />
      ) : (
        <TimetableView
          title={t("gym.app.titleClasses")}
          above={chooser}
          days={timetableDays(today, zone, mine.data?.bookings, about.data?.dates)}
          picked={day}
          onDay={(date) => {
            setPickedDay(date);
            clear();
          }}
          onFilter={() => setDraft(filter)}
          chosen={chosenChips(filter, choices).map(({ key, label, next }) => ({
            key,
            label,
            onPress: () => setFilter(next),
          }))}
          onClear={() => setFilter(ANY_CLASS)}
          groups={groups}
          // The member's own classes are marked, so the list waits for them: a class they have
          // booked is never shown as one still to book.
          loading={(!timetable.data && !timetable.error) || mine.isPending}
          problem={
            problem?.text ??
            (!timetable.data && timetable.error
              ? t("gym.classes.notLoaded")
              : mine.data || mine.isPending
                ? null
                : NOT_LOADED)
          }
          {...(!timetable.data && timetable.error
            ? { onAgain: () => void reload().catch(() => undefined) }
            : {})}
          empty={nothing()}
          more={
            lastDay && timetable.data?.next
              ? {
                  label: t("gym.classes.seeMore", { day: dayName(lastDay, zone) }),
                  onPress: () => setPickedDay(lastDay),
                }
              : null
          }
          notice={
            notice
              ? {
                  message: notice.message,
                  ...(undo
                    ? { action: t("gym.app.undo"), onAction: () => void undoBooking(undo) }
                    : {}),
                }
              : null
          }
        />
      )}
      <FilterSheet
        open={draft !== null}
        groups={filterGroups(draft ?? filter, choices)}
        onChange={setDraft}
        show={showLabel(counted.data?.total)}
        busy={!counted.data && !counted.error}
        onShow={() => {
          if (draft) setFilter(draft);
          setDraft(null);
          // From today, so the list holds as many as the button said.
          setPickedDay(null);
          clear();
        }}
        onClose={() => setDraft(null)}
      />
    </View>
  );
}

/** What the classes are filtered by, kept on the phone from one visit to the next. */
function useFilter(storage: PhoneStorage | undefined): [ClassFilter, (next: ClassFilter) => void] {
  const [filter, setFilter] = useState<ClassFilter>(ANY_CLASS);
  // One chosen before the phone's answer is in is never undone by it.
  const chose = useRef(false);
  useEffect(() => {
    if (!storage) return;
    void Promise.resolve()
      .then(() => storage.getItem(FILTER_KEY))
      .then((kept) => {
        if (!chose.current) setFilter(readFilter(kept));
      })
      .catch(() => undefined);
  }, [storage]);
  const choose = useCallback(
    (next: ClassFilter) => {
      chose.current = true;
      setFilter(next);
      void Promise.resolve()
        .then(() => storage?.setItem(FILTER_KEY, JSON.stringify(next)))
        .catch(() => undefined);
    },
    [storage],
  );
  return useMemo(() => [filter, choose], [filter, choose]);
}
