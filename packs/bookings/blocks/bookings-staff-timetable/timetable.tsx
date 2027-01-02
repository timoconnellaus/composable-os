// The staff timetable (stage 96 step 7): the week's classes, a band each for the morning and the
// afternoon and evening, drawn by the generated StaffTimetableView (frame 10150; on a phone, one
// day of it, 16465). Read from the host's day view, a day at a time. On the desk a class's chip
// opens a small card beside it (class-card.tsx: who coaches it), and its Open class the class's
// sheet (10589) in a panel beside the week, which narrows (the owner, 2026-12-17): who is booked and who waits, from the host's class list; a booked name
// pressed offers to move them (15580) or cancel their place (12948, the host decides whether it is
// late); the sheet books someone onto a full class's waitlist (14695) and cancels the class
// (13816). On a phone a chip opens the class list. How full a class is, whether a cancel is late
// and what a move or a booking may do are the host's; this shows its answers.
// Whoever sets classes up (staff, never a coach) switches the page between the week (Calendar) and
// the classes in their streams (Classes, classes.tsx; stage 102, ADR 1350), and a class in a stream
// has its stream's colour on its chip. They have the week on an hour scale (week-calendar.tsx): one
// location's classes alone, the gym closed for a day or more (close-gym.tsx), and on a phone a
// strip of the week's days over one day's hours.
// Not designed yet (stage 96 step 7's Status): booking someone into a class with places (the desk
// does it, as before), who came to a done class ("13 of 14 came"), the gym's closed weeks.
import type { ScreenLinks } from "@composable-os/client";
import {
  addDays,
  ageRefusal,
  asksBirthDate,
  birthDateErrorWords,
  clockIn,
  formatDay,
  plural,
  say,
  todayIn,
  weekOf,
} from "@composable-os/client";
import type { BookingsHooks, RulePassed } from "@composable-os/pack-bookings/client";
import {
  type AdultAnswer,
  type AdultRefused,
  adultAsk,
  adultRule,
  agreeFirstWords,
  classTime,
  missingLabel,
  ordinal,
  streamHex,
  takenLabel,
  viewerTimeZone,
  waiterLine,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { type ReactNode, useEffect, useState } from "react";
import { useClassCare } from "../bookings-one-to-one-parts/class-care.tsx";
import { DeskGear } from "../bookings-one-to-one-parts/class-gear.tsx";
import { AdultStep } from "../bookings-parts/adult-step.tsx";
import { Button } from "../ui-button/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui-dialog/dialog.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../ui-dropdown-menu/dropdown-menu.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { useIsMobile } from "../ui-hooks/use-mobile.ts";
import {
  type AnywayCall,
  type AnywayRule,
  anywayNeedsReason,
  LetPast,
  passAlso,
} from "../ui-let-past/let-past.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { SideDock } from "../ui-side-dock/side-dock.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";
import { type CardHooks, ClassCard } from "./class-card.tsx";
import { OneClassPanel } from "./class-details.tsx";
import { AddAtSlot, ClassesSetup, type SetupHooks, type Slot, setupAt } from "./classes.tsx";
import { type Closed, CloseGym, type CloseHooks, partlyLine, stillOnLine } from "./close-gym.tsx";
import { StaffTimetableView, type StaffTimetableViewProps } from "./timetable-view.tsx";
import { type MoveHooks, WeekCalendar, WeekStrip, weekDays } from "./week-calendar.tsx";

type Day = NonNullable<ReturnType<BookingsHooks["useDay"]>["data"]>;
type Klass = Day["classes"][number];
type Chip = StaffTimetableViewProps["crewWeeks2"][number]["visitChips"][number];

/** The choice of every location, or every room. */
const EVERYWHERE = "all";

/** The bands of a day, by when a class starts in its own zone: before noon, then the rest. */
const BANDS = [
  { id: "morning", name: "Morning", from: 0, to: 12 },
  { id: "later", name: "Afternoon and evening", from: 12, to: 24 },
] as const;

function hourIn(klass: Klass): number {
  return clockIn(klass.startsAt, klass.timeZone)?.hour ?? 0;
}

/**
 * A chip is as narrow as its day, narrower still beside a class's panel: how full the class is goes
 * under its time where the two do not fit on a line, and is never cut off.
 */
const CHIP =
  "self-stretch cursor-pointer break-words [&>div]:flex-wrap [&>div]:gap-y-0 [&>div>span:last-child]:h-auto [&>div>span:last-child]:flex-auto [&>div>span:last-child]:whitespace-normal";

/** A class's chip: its time, its name and how full it is; done once it has ended. */
function chipOf(
  klass: Klass,
  open: ((classId: string, chip: HTMLElement) => void) | undefined,
  now: number,
): Chip {
  const ended = klass.endsAt ? Date.parse(klass.endsAt) < now : false;
  const name = klass.title ?? klass.classType?.name ?? "Class";
  return {
    id: klass.id,
    time: klass.startsAt ?? "",
    what: name,
    where: klass.state === "cancelled" ? "Cancelled" : takenLabel(klass),
    state: klass.state === "cancelled" ? "away" : ended ? "done" : "default",
    ...(open
      ? {
          visitChipPress: {
            role: "button",
            tabIndex: 0,
            "aria-label": `Open ${name}`,
            className: CHIP,
            // Its stream's colour down its left edge; a class in no stream is plain.
            ...(klass.stream
              ? {
                  style: {
                    borderLeftWidth: 3,
                    borderLeftColor: streamHex(klass.stream.colour),
                  },
                }
              : {}),
            onClick: (event) => open(klass.id, event.currentTarget),
            onKeyDown: (event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                open(klass.id, event.currentTarget);
              }
            },
          },
        }
      : {}),
  };
}

/** The view's props from the week's days, as the host gave them. */
export function timetableProps(
  week: { date: string; day: Day | undefined }[],
  chosen: string,
  today: string,
  on: {
    open?: (classId: string, chip: HTMLElement) => void;
    choose?: (date: string) => void;
    previous?: () => void;
    next?: () => void;
    bookSomeoneIn?: () => void;
    classSettings?: () => void;
  } = {},
  now: number = Date.now(),
): WeekProps {
  const monday = week[0]?.date ?? chosen;
  // Sunday only when it has classes: the gym's week is Monday to Saturday.
  const shown = week.filter((d, i) => i < 6 || (d.day?.classes.length ?? 0) > 0);
  const classes = shown.flatMap((d) => d.day?.classes ?? []);
  const inBand = (band: (typeof BANDS)[number], list: Klass[]) =>
    list.filter((k) => hourIn(k) >= band.from && hourIn(k) < band.to);
  const chosenDay = week.find((d) => d.date === chosen)?.day?.classes ?? [];
  return {
    empty: classes.length === 0,
    weekStart: monday,
    // The chosen day (day2: the desk's day heads each take a day of their own).
    day2: chosen,
    timeZone: classes.find((k) => k.timeZone)?.timeZone ?? null,
    dayHeads: shown.map((d) => ({
      id: d.date,
      day: d.date,
      count: d.day?.classes.length ?? 0,
      today: d.date === today,
    })),
    crewWeeks: BANDS.map((band) => ({
      id: band.id,
      name: band.name,
      line: plural(inBand(band, classes).length, "class", "classes"),
      weekDays: shown.map((d) => {
        const chips = inBand(band, d.day?.classes ?? []).map((k) => chipOf(k, on.open, now));
        return {
          id: d.date,
          // A day with no class in the band says so, as the design draws it.
          visitChips: chips.length ? chips : [{ id: `${d.date}-none`, state: "empty" as const }],
        };
      }),
    })),
    toggleGroupItems: shown.map((d) => ({
      id: d.date,
      day: formatDay(d.date, { weekday: "short", month: false, year: false }),
      pressed: d.date === chosen,
      toggleGroupItemPress: { onClick: () => on.choose?.(d.date) },
    })),
    crewWeeks2: BANDS.map((band) => {
      const list = inBand(band, chosenDay);
      return {
        id: band.id,
        name: band.name,
        line: plural(list.length, "class", "classes"),
        visitChips: list.map((k) => chipOf(k, on.open, now)),
      };
    }).filter((band) => band.visitChips.length > 0),
    previousWeekPress: { onClick: on.previous },
    nextWeekPress: { onClick: on.next },
    ...(on.bookSomeoneIn
      ? {
          bookSomeoneInPress: { onClick: on.bookSomeoneIn },
          buttonPress: { onClick: on.bookSomeoneIn, "aria-label": "Book someone in" },
        }
      : {}),
    ...(on.classSettings ? { actionPress: { onClick: on.classSettings } } : {}),
  };
}

/** The props a class's sheet gives the view; the week gives the rest. */
type SheetKey =
  | "title"
  | "description"
  | "when"
  | "title11"
  | "title18"
  | "when2"
  | "className"
  | "workRows"
  | "workRows3"
  | "queueGroups"
  | "reason"
  | "count7"
  | "count8"
  | "count9"
  | "name3"
  | "name4"
  | "summary"
  | "memberSearchSelect"
  | "moveToSearchSelect";
/** The week's props, without a class's sheet. */
export type WeekProps = Omit<StaffTimetableViewProps, SheetKey>;

type List = NonNullable<ReturnType<BookingsHooks["useClassList"]>["data"]>;
type Booking = List["bookings"][number];
type Person = { id: string; name: string | null; email: string | null };

/** What the sheet over the week shows: a class, and the question open over it, if any. */
export type Sheet =
  | { dialog: null }
  | { dialog: "cancelPlace"; booking: Booking }
  | { dialog: "move"; booking: Booking }
  | { dialog: "book" }
  | { dialog: "cancelClass" };

const BOOKED = new Set(["booked", "attended", "no_show", "no_show_excused"]);
const nameOf = (b: Booking) => b.person?.name ?? "No name";
const firstName = (name: string) => name.split(" ")[0] ?? name;

/** The sheet's props from the host's class list, and the question open over it. */
export function sheetProps(
  list: List,
  sheet: Sheet,
  on: {
    close?: () => void;
    ask?: (next: Sheet) => void;
    cancelPlace?: (booking: Booking) => void;
    move?: (booking: Booking) => void;
    book?: () => void;
    cancelClass?: () => void;
    bookSomeoneIn?: () => void;
    rowMenu?: (booking: Booking, at: { x: number; y: number }) => void;
    reason?: { value: string; change: (value: string) => void };
    membersReason?: { value: string; change: (value: string) => void };
    member?: {
      options: Person[];
      value: string | null;
      change: (id: string | null) => void;
      search: (q: string) => void;
    };
    moveTo?: {
      options: { value: string; label: string }[];
      value: string | null;
      change: (id: string | null) => void;
    };
    busy?: boolean;
  } = {},
  now: number = Date.now(),
): Partial<StaffTimetableViewProps> {
  const klass = list.class;
  const name = klass.title ?? klass.classType?.name ?? "Class";
  const booked = list.bookings.filter((b) => BOOKED.has(b.state ?? ""));
  const waiting = list.bookings.filter((b) => b.state === "waiting");
  // Someone waits only on a class the host has said is full.
  const full = waiting.length > 0;
  const press = (b: Booking) =>
    on.rowMenu
      ? {
          role: "button",
          tabIndex: 0,
          "aria-label":
            b.state === "waiting"
              ? t("gym.waitlist.rowMenu", { name: nameOf(b) })
              : `${nameOf(b)}: move or cancel`,
          className: "self-stretch cursor-pointer",
          onClick: (event: { clientX: number; clientY: number }) =>
            on.rowMenu?.(b, { x: event.clientX, y: event.clientY }),
          onKeyDown: (event: {
            key: string;
            preventDefault: () => void;
            currentTarget: Element;
          }) => {
            if (event.key !== "Enter" && event.key !== " ") return;
            event.preventDefault();
            const box = event.currentTarget.getBoundingClientRect();
            on.rowMenu?.(b, { x: box.left + 16, y: box.bottom });
          },
        }
      : undefined;
  const row = (b: Booking, i: number, fact1: string, fact2 = "") => ({
    id: b.id,
    title: nameOf(b),
    fact1,
    // When they booked is not on the host's list yet (stage 96 step 7's Status). For a waiter,
    // whether they were asked about a place, and what they said (stage 165).
    fact2,
    onHold: b.onHold === true,
    missing: missingLabel(list.needs, b),
    care: b.care,
    divider: i > 0,
    ...((BOOKED.has(b.state ?? "") || b.state === "waiting") && press(b)
      ? { workRowPress: press(b) }
      : {}),
  });
  const bookedRows = booked.map((b, i) =>
    row(
      b,
      i,
      b.state === "attended" ? "Came" : b.state?.startsWith("no_show") ? "Did not come" : "",
    ),
  );
  const waitingRows = waiting.map((b, i) =>
    row(b, i, ordinal(i + 1), waiterLine(b, klass.timeZone)),
  );
  const when = klass.startsAt ? classTime({ ...klass, endsAt: null }) : "";
  const next = waiting[0] ? nameOf(waiting[0]) : null;
  const dialog = sheet.dialog;
  const who = dialog === "cancelPlace" || dialog === "move" ? nameOf(sheet.booking) : "";
  const chosen = on.member?.options.find((p) => p.id === on.member?.value);
  const cancelBy = dialog === "cancelPlace" ? sheet.booking.cancelBy : null;
  const late = dialog === "cancelPlace" && (!cancelBy || Date.parse(cancelBy) <= now);
  const gives = (whose: string) => (next ? ` ${next} is next in line for ${whose}'s place.` : "");
  return {
    open: dialog === null,
    // Late once the host's in-time point (cancelBy) has passed; the host still decides on the cancel.
    cancelLate: dialog === "cancelPlace" && late,
    cancelInTime: dialog === "cancelPlace" && !late,
    move: dialog === "move",
    bookFull: dialog === "book",
    cancelClass: dialog === "cancelClass",
    title: name,
    className: name,
    description: [classTime(klass), klass.staffMember, klass.room, klass.ages]
      .filter(Boolean)
      .join(" · "),
    // When check-in opens is the host's to say; it does not yet (stage 96 step 7's Status).
    when: "",
    when2: klass.startsAt ?? "",
    // Who is booked and who waits: the open sheet as groups (the waitlist only when someone
    // waits), the sheet under a late cancel as its booked rows (workRows) and waitlist (workRows3).
    queueGroups: [
      { id: "booked", label: t("gym.bookings.booked"), count: booked.length, workRows: bookedRows },
      ...(waiting.length
        ? [
            {
              id: "waiting",
              label: t("gym.bookings.waitlist"),
              count: waiting.length,
              workRows: waitingRows,
            },
          ]
        : []),
    ],
    workRows: bookedRows,
    count7: booked.length,
    workRows3: waitingRows,
    count8: waiting.length,
    count9: booked.length + waiting.length,
    title11: `Cancel ${who}'s place?`,
    title18: `Cancel ${who}'s place?`,
    name3: dialog === "book" ? firstName(chosen?.name ?? "them") : firstName(who),
    name4: who,
    summary:
      dialog === "cancelPlace"
        ? late
          ? `${name} starts ${when}, so this is a late cancel. ${sheet.booking.lateSays ?? `It still counts against ${firstName(who)}'s week.`}${gives(firstName(who))}`
          : `${firstName(who)} gets ${sheet.booking.makeUpIfCancelled ? "a make-up class" : "the class back"}.${gives(firstName(who))}`
        : dialog === "move"
          ? `From ${name}, ${when}.${next ? ` ${next} is next in line for the place.` : ""}`
          : dialog === "book"
            ? `${when}. The class is full, so ${chosen?.name ?? "they"} join${chosen ? "s" : ""} the waitlist, ${ordinal(waiting.length + 1)}.`
            : `The ${booked.length} people booked and the ${waiting.length} waiting are cancelled with the class and told. Their places count against no one's week.`,
    itemSheetOnOpenChange: (open: boolean) => {
      if (!open) on.close?.();
    },
    alertDialogOnOpenChange: (open: boolean) => {
      if (!open) on.ask?.({ dialog: null });
    },
    dialogOnOpenChange: (open: boolean) => {
      if (!open) on.ask?.({ dialog: null });
    },
    // The sheet's own (the week's toolbar has bookSomeoneInPress).
    bookSomeoneInPress2: {
      // A class with places is booked at the desk, as before; a full one onto its waitlist here.
      onClick: () => (full ? on.ask?.({ dialog: "book" }) : on.bookSomeoneIn?.()),
    },
    cancelClassPress: {
      onClick: () => on.ask?.({ dialog: "cancelClass" }),
      disabled: klass.state === "cancelled",
    },
    keepPlacePress: { onClick: () => on.ask?.({ dialog: null }) },
    cancelPlacePress: {
      disabled: on.busy,
      onClick: () => dialog === "cancelPlace" && on.cancelPlace?.(sheet.booking),
    },
    cancelPlaceLatePress: {
      disabled: on.busy,
      onClick: () => dialog === "cancelPlace" && on.cancelPlace?.(sheet.booking),
    },
    keepClassPress: { onClick: () => on.ask?.({ dialog: null }) },
    closePress: { onClick: () => on.ask?.({ dialog: null }) },
    cancelAndTellPress: {
      // What members read does for staff too, when nothing more is written for them.
      disabled:
        on.busy ||
        Math.max(on.reason?.value.trim().length ?? 0, on.membersReason?.value.trim().length ?? 0) <
          3,
      onClick: () => on.cancelClass?.(),
    },
    reason: on.reason?.value ?? "",
    reasonInput: {
      // The typed reason is the field's value, so the design's sample is not its default.
      defaultValue: undefined,
      value: on.reason?.value ?? "",
      onChange: (event) => on.reason?.change(event.target.value),
      "aria-label": t("gym.class.reason"),
    },
    membersReasonInput: {
      value: on.membersReason?.value ?? "",
      onChange: (event) => on.membersReason?.change(event.target.value),
      "aria-label": t("gym.class.membersReason"),
    },
    addToWaitlistPress: { disabled: on.busy || !on.member?.value, onClick: () => on.book?.() },
    movePress: {
      disabled: on.busy || !on.moveTo?.value,
      onClick: () => dialog === "move" && on.move?.(sheet.booking),
    },
    moveToSearchSelect: {
      label: "Move to",
      options: on.moveTo?.options ?? [],
      value: on.moveTo?.value ?? null,
      onValueChange: (id) => on.moveTo?.change(id),
    },
    memberSearchSelect: {
      label: t("gym.timetable.member"),
      options: (on.member?.options ?? []).map((p) => ({
        value: p.id,
        label: p.name ?? "No name",
        ...(p.email ? { detail: p.email } : {}),
      })),
      value: on.member?.value ?? null,
      onValueChange: (id) => on.member?.change(id),
      onQueryChange: (q) => on.member?.search(q),
    },
  };
}

/** What the sheet needs when none is open: the view draws no sheet, but takes every prop. */
const NO_SHEET: Pick<StaffTimetableViewProps, SheetKey> = {
  title: "",
  title11: "",
  title18: "",
  description: "",
  when: "",
  when2: "",
  className: "",
  workRows: [],
  workRows3: [],
  queueGroups: [],
  reason: "",
  count7: 0,
  count8: 0,
  count9: 0,
  name3: "",
  name4: "",
  summary: "",
  memberSearchSelect: { label: "", options: [], value: null, onValueChange: () => {} },
  moveToSearchSelect: { label: "", options: [], value: null, onValueChange: () => {} },
};

type SheetHooks = Pick<
  BookingsHooks,
  | "useClassList"
  | "useCancelFor"
  | "useMove"
  | "useBookFor"
  | "useFindPeople"
  | "useCancelClass"
  | "useAddBirthDate"
  | "useOfferPlace"
  | "useMoveUp"
  | "useGearPaid"
  | "useCurrency"
> &
  Partial<Pick<BookingsHooks, "useCareOf">>;

/**
 * A move or a place on the waitlist the host refused someone for their age (stage 144), or because
 * they are on hold or limited in what they can book (stage 146).
 */
interface Aged {
  title: string;
  message: string;
  /** Whose date of birth is missing; null when it is held. */
  personId: string | null;
  name: string | null;
  /** The rules in the way now, and the call they stopped: with the rules staff already passed. */
  rules: AnywayRule[];
  tried: AnywayCall | undefined;
  action: string;
  again: (anyway?: AnywayCall, comes?: AdultAnswer) => void;
  /** They can say here which adult comes with a child, or tick what is asked (stage 167). */
  asksAdult?: boolean;
  adult?: AdultRefused | null;
}

/** The week with a class's sheet open over it (the desk): the class's list, read from the host. */
function WeekWithSheet({
  bookings,
  links,
  week,
  classId,
  onClose,
  onDesk,
  onRefused,
  classesThisWeek,
  changes,
  below,
  basicsOnly,
}: {
  bookings: SheetHooks;
  week: StaffTimetableViewProps;
  classId: string;
  onClose: () => void;
  onDesk?: () => void;
  /** Where a class goes when its sheet is not this person's to read (a coach: its class list). */
  onRefused?: () => void;
  classesThisWeek: Klass[];
  /** Goes up when a class was changed outside the panel: its list is read again. */
  changes: number;
  /** What the page draws under the view: the week on an hour scale. */
  below?: ReactNode;
  links?: ScreenLinks;
  /** Reads a person's basics only: a missing date of birth is not theirs to add. */
  basicsOnly?: boolean;
}) {
  const list = bookings.useClassList({ classId });
  const { refetch } = list;
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a change reads it again
  useEffect(() => {
    if (changes) void refetch?.();
  }, [changes]);
  const cancelFor = bookings.useCancelFor();
  const move = bookings.useMove();
  const bookFor = bookings.useBookFor();
  const cancelClass = bookings.useCancelClass();
  const offerPlace = bookings.useOfferPlace();
  const moveUp = bookings.useMoveUp();
  const [sheet, setSheet] = useState<Sheet>({ dialog: null });
  const [menu, setMenu] = useState<{ booking: Booking; x: number; y: number } | null>(null);
  const [reason, setReason] = useState("");
  const [membersReason, setMembersReason] = useState("");
  const [query, setQuery] = useState("");
  const [member, setMember] = useState<string | null>(null);
  const [moveTo, setMoveTo] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  // Refused for their age, or for want of a date of birth: staff add it, or let them past.
  const [aged, setAged] = useState<Aged | null>(null);
  const [ageProblem, setAgeProblem] = useState<string | null>(null);
  // An adult children are there with: cancelling theirs asks about the children's too.
  const [leaving, setLeaving] = useState<{ booking: Booking; message: string } | null>(null);
  const addBirthDate = bookings.useAddBirthDate();
  const found = bookings.useFindPeople({ query });
  const care = useClassCare(bookings, classId, links);
  const refused = Boolean(list.error) && Boolean(onRefused);
  useEffect(() => {
    if (refused) onRefused?.();
  }, [refused, onRefused]);
  if (list.isPending || refused) return <StaffTimetableView {...week} />;
  if (list.error || !list.data) {
    return (
      <>
        <StaffTimetableView {...week} />
        <FieldError>We could not load the class.</FieldError>
      </>
    );
  }
  const firstWaiting = list.data.bookings.find((b) => b.state === "waiting");
  const ask = (next: Sheet) => {
    setMessage(null);
    setSheet(next);
  };
  // What the host said, then the list as it is now.
  const done = async (
    answer: Promise<{
      result: string;
      message?: string;
      anyway?: AnywayRule | null;
      rules?: RulePassed[];
      reason?: string;
      adult?: Parameters<typeof adultAsk>[0]["adult"];
    }>,
    said: string,
    /** For what staff may do anyway: the dialog's title and button, and the call again. */
    past?: Pick<Aged, "title" | "action" | "again" | "tried" | "asksAdult">,
  ) => {
    setAgeProblem(null);
    try {
      const out = await answer;
      const refusal = ageRefusal(out);
      const one = refusal?.rule ?? out.anyway ?? adultRule(out);
      // One rule that refused, or the gym's own rules the host says this passes (stage 153).
      const shown = out.result === "confirm" ? (out.rules ?? []) : [];
      const rules = one ? [one] : shown.map((rule) => rule.code);
      if (rules.length && past) {
        setSheet({ dialog: null });
        setAged({
          ...past,
          message: shown.length
            ? shown.map((rule) => rule.message).join(" ")
            : (refusal?.message ?? out.message ?? ""),
          personId: refusal && asksBirthDate(refusal) ? refusal.personId : null,
          name: refusal?.name ?? null,
          rules,
          adult: past.asksAdult ? adultAsk(out) : null,
        });
        return;
      }
      setAged(null);
      setMessage("message" in out && out.message ? out.message : said);
      setSheet({ dialog: null });
    } catch (error) {
      setMessage(agreeFirstWords(error) ?? "That did not work. Try again.");
    }
    await list.refetch?.();
  };
  const moveIt = (b: Booking, toClassId: string, anyway?: AnywayCall): void =>
    void done(
      move.mutateAsync({ bookingId: b.id, toClassId, ...(anyway ? { anyway } : {}) }),
      `${nameOf(b)} is moved.`,
      {
        title: `Move ${nameOf(b)}`,
        action: "Move anyway",
        tried: anyway,
        again: (past) => moveIt(b, toClassId, past),
      },
    );
  const offerTo = (b: Booking) =>
    void done(
      offerPlace.mutateAsync({ bookingId: b.id }),
      t("gym.waitlist.offered", { name: nameOf(b) }),
    );
  const putFirst = (b: Booking) =>
    void done(
      moveUp.mutateAsync({ bookingId: b.id }),
      t("gym.waitlist.isFirst", { name: nameOf(b) }),
    );
  const addToWaitlist = (personId: string, anyway?: AnywayCall, comes: AdultAnswer = {}): void =>
    void done(
      bookFor.mutateAsync({
        classId,
        personId,
        waitlist: true,
        ...comes,
        ...(anyway ? { anyway } : {}),
      }),
      "On the waitlist.",
      {
        title: "Add to the waitlist",
        action: "Add anyway",
        tried: anyway,
        asksAdult: true,
        again: (past, more) => addToWaitlist(personId, past, { ...comes, ...more }),
      },
    );
  // An adult's place children can't stay without (stage 167): both, or neither.
  const cancelPlace = async (b: Booking, withChildren = false) => {
    setLeaving(null);
    const cancelling = cancelFor.mutateAsync({
      bookingId: b.id,
      ...(withChildren ? { withChildren } : {}),
    });
    const answer = await cancelling.catch(() => null);
    if (answer?.result === "refused" && answer.reason === "adult_has_children") {
      setSheet({ dialog: null });
      // What each child's late cancel costs is said before the yes, as the adult's own is.
      const costs = (list.data?.bookings ?? []).flatMap((child) =>
        child.lateSays && child.person && child.adult?.personId === b.person?.id
          ? [`${firstName(nameOf(child))}: ${child.lateSays}`]
          : [],
      );
      setLeaving({ booking: b, message: [answer.message, ...costs].join(" ") });
      return;
    }
    await done(cancelling, `${nameOf(b)}'s place is cancelled.`);
  };
  const addDate = async (who: Aged, date: string) => {
    if (!who.personId) return;
    setAgeProblem(null);
    try {
      await addBirthDate.mutateAsync({ personId: who.personId, birthDate: date });
    } catch (error) {
      setAgeProblem(birthDateErrorWords(error));
      return;
    }
    who.again(who.tried);
  };
  const busy = cancelFor.isPending || move.isPending || bookFor.isPending || cancelClass.isPending;
  const others = classesThisWeek.filter(
    // Whether it has a place is the host's: a move to a full class is refused, and said so.
    (k) => k.id !== classId && k.state === "scheduled",
  );
  const props = {
    ...week,
    ...sheetProps(list.data, sheet, {
      close: onClose,
      ask,
      busy,
      rowMenu: (booking, at) => setMenu({ booking, ...at }),
      ...(onDesk ? { bookSomeoneIn: onDesk } : {}),
      cancelPlace: (b) => void cancelPlace(b),
      move: (b) => moveTo && moveIt(b, moveTo),
      book: () => member && addToWaitlist(member),
      cancelClass: () =>
        void done(
          cancelClass.mutateAsync({
            classId,
            reason: reason.trim() || membersReason.trim(),
            ...(membersReason.trim() ? { membersReason: membersReason.trim() } : {}),
          }),
          "The class is cancelled.",
        ),
      reason: { value: reason, change: setReason },
      membersReason: { value: membersReason, change: setMembersReason },
      member: {
        options: found.data?.people ?? [],
        value: member,
        change: setMember,
        search: setQuery,
      },
      moveTo: {
        options: others.map((k) => ({
          value: k.id,
          label: `${k.title ?? k.classType?.name ?? "Class"}, ${classTime({ ...k, endsAt: null })}`,
          detail: takenLabel(k),
        })),
        value: moveTo,
        change: setMoveTo,
      },
    }),
    sheetMore: (
      <DeskGear bookings={bookings} list={list.data} onChanged={() => void list.refetch?.()} />
    ),
  } as StaffTimetableViewProps;
  return (
    <>
      <StaffTimetableView {...props} />
      {below}
      {care.dialog}
      {menu ? (
        <DropdownMenu open onOpenChange={(open) => (open ? null : setMenu(null))}>
          <DropdownMenuTrigger asChild>
            <span aria-hidden="true" style={{ position: "fixed", left: menu.x, top: menu.y }} />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {menu.booking.state === "waiting" ? (
              <>
                <DropdownMenuItem onSelect={() => offerTo(menu.booking)}>
                  {t("gym.waitlist.offer")}
                </DropdownMenuItem>
                {menu.booking.id === firstWaiting?.id ? null : (
                  <DropdownMenuItem onSelect={() => putFirst(menu.booking)}>
                    {t("gym.waitlist.putFirst")}
                  </DropdownMenuItem>
                )}
              </>
            ) : (
              <>
                <DropdownMenuItem onSelect={() => ask({ dialog: "move", booking: menu.booking })}>
                  Move to another class
                </DropdownMenuItem>
                {care.open && menu.booking.person && menu.booking.care ? (
                  <DropdownMenuItem
                    onSelect={() =>
                      care.open?.({
                        personId: menu.booking.person?.id ?? "",
                        name: nameOf(menu.booking),
                        care: menu.booking.care?.care === true,
                        where: [
                          list.data?.class.title ?? "Class",
                          list.data ? classTime(list.data.class) : null,
                          list.data?.class.room,
                        ]
                          .filter(Boolean)
                          .join(", "),
                      })
                    }
                  >
                    {t("gym.care.emergency")}
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuItem
                  variant="destructive"
                  onSelect={() => ask({ dialog: "cancelPlace", booking: menu.booking })}
                >
                  Cancel place
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
      {aged ? (
        <Dialog open onOpenChange={(open) => (open ? null : setAged(null))}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{aged.title}</DialogTitle>
            </DialogHeader>
            <LetPast
              message={aged.message}
              action={aged.action}
              birthDate={
                aged.personId && !basicsOnly
                  ? {
                      name: aged.name,
                      action: "Add and try again",
                      onAdd: (date) => void addDate(aged, date),
                    }
                  : null
              }
              reasonNeeded={anywayNeedsReason(aged.tried, aged.rules)}
              problem={ageProblem}
              busy={busy || addBirthDate.isPending}
              onLetPast={(reason) => aged.again(passAlso(aged.tried, aged.rules, reason))}
            >
              {aged.adult ? (
                <AdultStep
                  key={aged.adult.reason}
                  inside
                  asked={aged.adult}
                  busy={busy}
                  continueLabel={t("gym.adult.andAdd")}
                  onAnswer={(answer) => aged.again(aged.tried, answer)}
                />
              ) : null}
            </LetPast>
          </DialogContent>
        </Dialog>
      ) : null}
      {leaving ? (
        <Dialog open onOpenChange={(open) => (open ? null : setLeaving(null))}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {t("gym.adult.cancelTitle", { name: nameOf(leaving.booking) })}
              </DialogTitle>
              <DialogDescription>{leaving.message}</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                variant="outline"
                className="max-md:h-11"
                disabled={busy}
                onClick={() => setLeaving(null)}
              >
                {t("gym.adult.keepBoth")}
              </Button>
              <Button
                variant="destructive"
                className="max-md:h-11"
                disabled={busy}
                onClick={() => void cancelPlace(leaving.booking, true)}
              >
                {t("gym.adult.cancelBoth")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
      {/* Not designed yet: the host's answer (the design's undo toast waits for an undo). */}
      {message ? (
        <p role="status" className="sr-only">
          {message}
        </p>
      ) : null}
    </>
  );
}

/** The staff timetable as the admin shows it: this week, from today in this browser's zone. */
export function StaffTimetable({
  bookings,
  links,
  viewer,
  basicsOnly,
}: {
  bookings: Pick<BookingsHooks, "useDay" | "useDayLocations"> &
    Partial<SheetHooks & CardHooks & SetupHooks & MoveHooks & CloseHooks>;
  links?: ScreenLinks;
  /** Who reads it: a coach's chip opens its class list, the check-in, as on a phone. */
  viewer?: "owner" | "coach" | "staff";
  /** The reader sees a person's basics only (a fixed-role account). */
  basicsOnly?: boolean;
}) {
  // One location's timetable, or every one's; with one location there is nothing to pick.
  const places = bookings.useDayLocations().data?.items ?? [];
  const [place, setPlace] = useState<string | null>(null);
  const at = places.find((l) => l.id === place) ?? null;
  // A location's days are its own; every one's together are this browser's.
  const timeZone = at?.timezone ?? viewerTimeZone();
  const today = todayIn(timeZone);
  const phone = useIsMobile();
  const [monday, setMonday] = useState(() => weekOf(today));
  const [chosen, setChosen] = useState(today);
  const [opened, setOpened] = useState<string | null>(null);
  const [pressed, setPressed] = useState<{ classId: string; chip: HTMLElement } | null>(null);
  // The panel reads its class again when the card has changed it.
  const [changes, setChanges] = useState(0);
  const [view, setView] = useState<"calendar" | "classes">("calendar");
  // One room's classes alone; none chosen is every room.
  const [room, setRoom] = useState(EVERYWHERE);
  // The day the gym is being closed from, or a closed day that was pressed.
  const [closing, setClosing] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  // The class whose own note, labels and link are open beside the week.
  const [editing, setEditing] = useState<string | null>(null);
  // An empty time pressed on the week, and where: a class is added there.
  const [slot, setSlot] = useState<(Slot & { x: number; y: number }) | null>(null);
  const here = at ? { location: at.id } : {};
  // A day each, Monday to Sunday: seven reads, always in this order.
  const d0 = bookings.useDay({ date: monday, timeZone, ...here });
  const d1 = bookings.useDay({ date: addDays(monday, 1), timeZone, ...here });
  const d2 = bookings.useDay({ date: addDays(monday, 2), timeZone, ...here });
  const d3 = bookings.useDay({ date: addDays(monday, 3), timeZone, ...here });
  const d4 = bookings.useDay({ date: addDays(monday, 4), timeZone, ...here });
  const d5 = bookings.useDay({ date: addDays(monday, 5), timeZone, ...here });
  const d6 = bookings.useDay({ date: addDays(monday, 6), timeZone, ...here });
  const reads = [d0, d1, d2, d3, d4, d5, d6];
  // Setting classes up is for staff who hold its hooks, never a coach.
  const setup = Boolean(
    viewer !== "coach" &&
      bookings.useStreams &&
      bookings.useAddClass &&
      bookings.useAddStream &&
      bookings.useRemoveStream &&
      bookings.useChangeClass &&
      bookings.useAddOneOff &&
      bookings.useAddLabel,
  );
  const pickPlace = (value: string) => {
    setPlace(value === EVERYWHERE ? null : value);
    setRoom(EVERYWHERE);
    setOpened(null);
    setPressed(null);
    setSlot(null);
  };
  /** `all`: every location can be picked, not only one. */
  const placePick = (all: boolean) =>
    places.length ? (
      <Select value={at?.id ?? (all ? EVERYWHERE : places[0]?.id)} onValueChange={pickPlace}>
        <SelectTrigger aria-label="Location" size="sm" className="max-md:min-h-11">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {all ? <SelectItem value={EVERYWHERE}>All locations</SelectItem> : null}
          {places.map((l) => (
            <SelectItem key={l.id} value={l.id}>
              {l.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    ) : null;
  // A class is set up at one location: its days and rooms there are not another's.
  const setUpAt = (at ?? places[0])?.id;
  const views = setup ? (
    <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      aria-label="View"
      value={view}
      onValueChange={(next: string) => {
        if (next !== "calendar" && next !== "classes") return;
        setView(next);
        setOpened(null);
        setPressed(null);
        setSlot(null);
        setEditing(null);
      }}
    >
      <ToggleGroupItem value="calendar" className="px-3 max-md:min-h-11">
        Calendar
      </ToggleGroupItem>
      <ToggleGroupItem value="classes" className="px-3 max-md:min-h-11">
        Classes
      </ToggleGroupItem>
    </ToggleGroup>
  ) : null;
  if (setup && view === "classes") {
    return (
      <section aria-label="Classes">
        <SideDock scrolls>
          <ClassesSetup
            key={setUpAt}
            bookings={setupAt(bookings as SetupHooks, setUpAt)}
            today={today}
            toolbar={
              <div className="flex flex-wrap items-center gap-2">
                {views}
                {placePick(false)}
              </div>
            }
            onChanged={() => {
              for (const r of reads) void r.refetch?.();
            }}
          />
        </SideDock>
      </section>
    );
  }
  if (reads.some((r) => r.isPending))
    return <PageSkeleton shape="calendar" label="the timetable" />;
  if (reads.some((r) => r.error)) return <FieldError>We could not load the timetable.</FieldError>;
  const move = (days: number) => {
    const next = addDays(monday, days);
    setMonday(next);
    setOpened(null);
    setPressed(null);
    setSlot(null);
    setEditing(null);
    setChosen(next <= today && today < addDays(next, 7) ? today : next);
  };
  const sheets = Boolean(
    viewer !== "coach" &&
      bookings.useClassList &&
      bookings.useCancelFor &&
      bookings.useMove &&
      bookings.useBookFor &&
      bookings.useFindPeople &&
      bookings.useCancelClass,
  );
  const cards = Boolean(sheets && bookings.useCoaches && bookings.useChangeClass);
  const edited = reads.flatMap((r) => r.data?.classes ?? []).find((k) => k.id === editing);
  const klass = reads.flatMap((r) => r.data?.classes ?? []).find((k) => k.id === pressed?.classId);
  const desk = links ? () => links.go(links.screen("desk")) : undefined;
  // On the desk a class opens its card beside it; on a phone, its class list.
  const open =
    sheets && !phone
      ? (classId: string, chip: HTMLElement) =>
          cards ? setPressed({ classId, chip }) : setOpened(classId)
      : links
        ? (classId: string) => links.go(links.screen("classList", classId))
        : undefined;
  // Whoever sets classes up has the week on an hour scale, where a class is dragged (stage 102).
  const hours = setup;
  const refetchAll = () => {
    for (const r of reads) void r.refetch?.();
    setChanges((n) => n + 1);
  };
  // A class is on the week once, whichever days' reads it came with.
  const everyClass = [
    ...new Map(reads.flatMap((r) => r.data?.classes ?? []).map((k) => [k.id, k] as const)).values(),
  ];
  const rooms = [...new Set(everyClass.flatMap((k) => (k.room ? [k.room] : [])))].sort();
  const shown = rooms.includes(room) ? everyClass.filter((k) => k.room === room) : everyClass;
  const closedDays: Record<string, Closed> = {};
  reads.forEach((r, i) => {
    if (r.data?.closed) closedDays[addDays(monday, i)] = r.data.closed;
  });
  // Days with hours of their own whose classes are still on (Settings, Opening hours): said over
  // the week, since only a day the timetable is closed for covers its classes.
  const specialDays = reads.flatMap((r, i) =>
    r.data?.special ? [{ date: addDays(monday, i), ...r.data.special }] : [],
  );
  const partly = reads.flatMap((r, i) => {
    const names = places.filter((l) => r.data?.partly?.includes(l.id)).map((l) => l.name);
    return names.length ? [partlyLine(addDays(monday, i), names)] : [];
  });
  const closes = Boolean(hours && bookings.useCloseGym && bookings.useOpenGym);
  const pick = placePick(true);
  const tools =
    pick || (hours && (rooms.length > 1 || closes)) ? (
      <div className="flex flex-wrap items-center gap-2">
        {pick}
        {hours && rooms.length > 1 ? (
          <Select value={rooms.includes(room) ? room : EVERYWHERE} onValueChange={setRoom}>
            <SelectTrigger aria-label="Room" size="sm" className="max-md:min-h-11">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={EVERYWHERE}>All rooms</SelectItem>
              {rooms.map((name) => (
                <SelectItem key={name} value={name}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
        {closes ? (
          <Button
            variant="outline"
            size="sm"
            className="max-md:min-h-11"
            onClick={() => setClosing(phone ? chosen : monday < today ? today : monday)}
          >
            {say("Close the {term:business}")}
          </Button>
        ) : null}
      </div>
    ) : null;
  const calendar = hours ? (
    // The view's own week has no days here: the space it leaves under the heading is taken back.
    <div className="-mt-12 flex flex-col gap-2 px-4 max-md:mt-0 sm:px-6">
      {phone ? (
        <WeekStrip
          days={weekDays(monday, shown, today, closedDays)}
          chosen={chosen}
          onChoose={setChosen}
          onPrevious={() => move(-7)}
          onNext={() => move(7)}
        />
      ) : null}
      {specialDays.length || partly.length ? (
        <ul
          className="flex flex-col gap-0.5 text-sm text-muted-foreground"
          data-slot="special-days"
        >
          {specialDays.map((d) => (
            <li key={d.date}>{stillOnLine(d)}</li>
          ))}
          {partly.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      ) : null}
      <WeekCalendar
        bookings={bookings}
        monday={monday}
        today={today}
        classes={shown}
        snug={Boolean(opened || slot || edited)}
        current={opened ?? editing ?? pressed?.classId ?? null}
        {...(open ? { onOpen: open } : {})}
        onChanged={refetchAll}
        closed={closedDays}
        {...(closes ? { onClosed: setClosing } : {})}
        // An empty time adds a class there; one pressed while a new class is open is added to it.
        onAdd={(date, starts, at) => {
          setOpened(null);
          setPressed(null);
          setEditing(null);
          setSlot((was) => ({ ...(was ?? at), n: (was?.n ?? 0) + 1, date, starts }));
        }}
        {...(phone ? { day: chosen } : {})}
        className="h-[calc(100dvh-13rem)] min-h-[26rem] max-md:h-[calc(100dvh-19rem)]"
      />
    </div>
  ) : null;
  const week = {
    ...NO_SHEET,
    ...timetableProps(
      reads.map((r, i) => ({ date: addDays(monday, i), day: r.data })),
      chosen,
      today,
      {
        choose: setChosen,
        previous: () => move(-7),
        next: () => move(7),
        ...(open ? { open } : {}),
        ...(desk ? { bookSomeoneIn: desk } : {}),
        ...(links ? { classSettings: () => links.go(links.list("bookings.class")) } : {}),
      },
    ),
    // The hour-scale week is drawn under the view's heading, in place of its bands.
    ...(hours
      ? { empty: false, dayHeads: [], crewWeeks: [], toggleGroupItems: [], crewWeeks2: [] }
      : {}),
  } as StaffTimetableViewProps;
  return (
    <section aria-label="Timetable">
      <SideDock scrolls>
        {views || tools ? (
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3 sm:px-6">
            {views}
            {tools}
          </div>
        ) : null}
        {opened && sheets && !phone ? (
          <WeekWithSheet
            key={opened}
            changes={changes}
            bookings={bookings as SheetHooks}
            week={week}
            classId={opened}
            onClose={() => setOpened(null)}
            basicsOnly={basicsOnly}
            {...(desk ? { onDesk: desk } : {})}
            {...(links ? { links } : {})}
            {...(links ? { onRefused: () => links.go(links.screen("classList", opened)) } : {})}
            classesThisWeek={reads.flatMap((r) => r.data?.classes ?? [])}
            below={calendar}
          />
        ) : (
          <>
            <StaffTimetableView {...week} />
            {calendar}
          </>
        )}
        {slot && hours ? (
          <AddAtSlot
            bookings={setupAt(bookings as SetupHooks, setUpAt)}
            today={today}
            slot={slot}
            at={slot}
            onDone={(words) => {
              setSlot(null);
              setSaid(words);
              refetchAll();
            }}
            onClose={() => setSlot(null)}
          />
        ) : null}
        {edited && setup ? (
          <OneClassPanel
            key={edited.id}
            bookings={bookings as SetupHooks}
            klass={edited}
            onDone={(words) => {
              setEditing(null);
              setSaid(words);
              refetchAll();
            }}
            onClose={() => setEditing(null)}
          />
        ) : null}
      </SideDock>
      {closing && closes ? (
        <CloseGym
          bookings={bookings as CloseHooks}
          today={today}
          date={closing}
          closed={closedDays[closing] ?? null}
          locations={places}
          location={at?.id ?? null}
          onDone={(words) => {
            setClosing(null);
            setSaid(words);
            refetchAll();
          }}
          onClose={() => setClosing(null)}
        />
      ) : null}
      {said ? (
        <p role="status" className="sr-only">
          {said}
        </p>
      ) : null}
      {pressed && klass && cards && !phone ? (
        <ClassCard
          key={klass.id}
          bookings={bookings as CardHooks}
          klass={klass}
          at={pressed.chip}
          onOpen={() => {
            setPressed(null);
            setEditing(null);
            setOpened(klass.id);
          }}
          {...(setup
            ? {
                onEdit: () => {
                  setPressed(null);
                  setOpened(null);
                  setSlot(null);
                  setEditing(klass.id);
                },
              }
            : {})}
          onChanged={() => {
            for (const r of reads) void r.refetch?.();
            setChanges((n) => n + 1);
          }}
          onClose={() => setPressed(null)}
        />
      ) : null}
    </section>
  );
}
