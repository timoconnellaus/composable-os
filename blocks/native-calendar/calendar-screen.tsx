// The Calendar tab (stage 142, ADR 2020): everything booked for the member and the children they
// act for, whichever pack it is: a month to press a day of, and the list under it by day. Written
// by hand from the shared phone parts, to match the drawing the owner agreed
// (.kim/mockups/gym/one-calendar/).
//
// It names no pack. What is booked is the host's one list (`me.calendar`); a pressed row opens the
// page its pack draws, by the entry's kind (`openers`), and one no pack draws opens with what the
// list knows of it. The app passes the openers in, since a pack's block imports no other pack's:
//
//   <CalendarScreen
//     calendar={createCalendarHooks({ useQuery, useMutation }, api, keep)}
//     openers={{ "bookings.booking": (opened) => <BookingPage bookings={bookings} {...opened} /> }}
//     addToPhone={saveToPhoneCalendar}
//   />
//
// With no signal it shows the last list the phone kept, and says from when.
import {
  CALENDAR_SAYS,
  type CalendarAnswer,
  type CalendarEntry,
  type CalendarHooks,
  calendarDays,
  calendarRange,
  childrenKey,
  entryDetail,
  entryState,
  entryTitle,
  entryWhen,
  keptWords,
  monthAfter,
  monthCells,
  monthStart,
  monthTitle,
  nothingOn,
  todayIn,
} from "@composable-os/client";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { useWholeScreen } from "../native-base/whole-screen.ts";
import { type CalendarNotice, CalendarView } from "./calendar-view.tsx";
import { type EntryFact, EntryPage } from "./entry-page.tsx";

export type { CalendarNotice } from "./calendar-view.tsx";

/** Saves one entry to the phone's own calendar: true once saved, false when they thought better. */
export type AddToPhone = (entry: CalendarEntry) => Promise<boolean>;

/** What a pack's page is given for the entry pressed. */
export interface OpenedEntry {
  id: string;
  /** What the list knows of it; null when a link opened it and the list does not hold it. */
  entry: CalendarEntry | null;
  /** The calendar's name, for the way back. */
  back: string;
  onBack: () => void;
  /** Back to the calendar with something said there: "Cancelled: Mobility, Mon 7:00 pm". */
  done: (notice: CalendarNotice) => void;
  /** Says something on the calendar already shown: an Undo that could not be done. */
  say: (notice: CalendarNotice) => void;
  /** Reads the calendar again, after the pack changed something. */
  refresh: () => void;
  addToPhone?: AddToPhone;
}

/** The pages packs draw for their own entries, by the entry's kind. */
export type EntryOpeners = Readonly<Record<string, (opened: OpenedEntry) => ReactNode>>;

/** How long the calendar says what just happened. */
const NOTICE_MS = 8000;

export function CalendarScreen({
  title = CALENDAR_SAYS.title,
  calendar,
  openers = {},
  at,
  book,
  addToPhone,
  above,
  more,
}: {
  title?: string;
  calendar: Pick<CalendarHooks, "useCalendar">;
  openers?: EntryOpeners;
  /** What to open on: a booking a link names. `kind` says whose page opens it. */
  at?: { kind: string; id: string } | null;
  /** The way to book, offered where nothing is: "Book a class". */
  book?: { label: string; onPress: () => void };
  /** Saves to the phone's calendar. Left out, the row is not offered. */
  addToPhone?: AddToPhone;
  /** Over the month: what waits for the member's answer. It may say what came of it below. */
  above?: (calendar: Pick<OpenedEntry, "say" | "refresh">) => ReactNode;
  /** What a pack knows of a row beyond the list: that it comes round again, a line of its own. */
  more?: (entry: CalendarEntry) => { repeats?: string; detail?: string } | null;
}) {
  // The answer before this one: its zone, its children and whose month it was stay on the screen
  // while another month is on its way.
  const last = useRef<CalendarAnswer | null>(null);
  const today = todayIn(last.current?.timeZone);
  const [asked, setAsked] = useState<string | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [opened, setOpened] = useState<{ kind: string; id: string } | null>(at ?? null);
  const [notice, setNotice] = useState<CalendarNotice | null>(null);
  const month = asked ?? monthStart(today);
  const read = calendar.useCalendar(calendarRange(month, today));
  if (read.data) last.current = read.data;
  const entry = opened
    ? (read.data?.entries.find((e) => e.kind === opened.kind && e.id === opened.id) ?? null)
    : null;
  const opener = opened ? openers[opened.kind] : undefined;
  // One no pack opens and the list does not hold (a link to something long past) is not a page.
  useWholeScreen(Boolean(opened && (opener || entry)));

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  // A link's booking is a child's or the member's own: which, the list says.
  if (opened && !entry && read.isPending) {
    return (
      <Screen title={title}>
        <Text tone="muted" size="body" accessibilityRole="progressbar">
          {CALENDAR_SAYS.loading}
        </Text>
      </Screen>
    );
  }
  if (opened) {
    const onBack = () => setOpened(null);
    const page: OpenedEntry = {
      id: opened.id,
      entry,
      back: title,
      onBack,
      done: (said) => {
        setOpened(null);
        setNotice(said);
        read.refetch?.();
      },
      say: setNotice,
      refresh: () => void read.refetch?.(),
      ...(addToPhone ? { addToPhone } : {}),
    };
    if (opener) return opener(page);
    if (entry) return <PlainEntry {...page} entry={entry} />;
  }

  const step = (by: number) => {
    setAsked(monthAfter(month, by));
    setDay(null);
  };
  const entries = read.data?.entries ?? [];
  const days = calendarDays(entries, { month, today, day });
  const names = childrenKey((read.data ?? last.current)?.children ?? []);

  return (
    <CalendarView
      title={title}
      above={above?.({ say: setNotice, refresh: () => void read.refetch?.() })}
      kept={read.data?.keptAt ? keptWords(read.data.keptAt) : null}
      month={{
        title: monthTitle(month, today),
        previous: { label: CALENDAR_SAYS.previous, onPress: () => step(-1) },
        next: { label: CALENDAR_SAYS.next, onPress: () => step(1) },
        legend: names ? { mine: CALENDAR_SAYS.you, child: names } : null,
        onDay: (pressed) => setDay(pressed === day ? null : pressed),
        weeks: monthCells(entries, { month, today, day }),
      }}
      loading={!read.data && !read.error}
      failed={
        !read.data && read.error
          ? { onAgain: read.refetch ? () => read.refetch?.() : undefined }
          : null
      }
      days={days.map((group) => ({
        key: group.day,
        title: group.title,
        rows: group.entries.map((one) => ({
          key: `${one.kind}:${one.id}`,
          title: entryTitle(one),
          detail: more?.(one)?.detail ?? entryDetail(one),
          repeats: more?.(one)?.repeats,
          whose: one.person.self ? undefined : (one.person.name ?? undefined),
          state: entryState(one) ?? undefined,
          onPress: () => {
            setNotice(null);
            setOpened({ kind: one.kind, id: one.id });
          },
        })),
      }))}
      nothing={
        read.data && !days.length
          ? {
              words: nothingOn({ month, today, day }),
              // A day or a month gone by has nothing left to book.
              book: (day ?? calendarRange(month, today).until) >= today ? book : undefined,
            }
          : null
      }
      more={read.data?.more}
      notice={
        notice && {
          ...notice,
          onAction: () => {
            setNotice(null);
            notice.onAction?.();
          },
        }
      }
    />
  );
}

/** What an entry's own page says of it from the list alone: for whom, who runs it, where. */
export function entryFacts(entry: CalendarEntry): EntryFact[] {
  const state = entryState(entry);
  return [
    { label: CALENDAR_SAYS.whose, value: entry.person.name ?? CALENDAR_SAYS.you },
    { label: CALENDAR_SAYS.staff, value: entry.who },
    { label: CALENDAR_SAYS.where, value: entry.place },
    { label: entry.label, value: state },
  ].filter((fact): fact is EntryFact => Boolean(fact.value));
}

/**
 * "Add to phone calendar" for an entry still to come: the row to press, and what it said. A pack's
 * page uses it for its own booking. No row without the app's `addToPhone`, or once it is past.
 */
export function useAddToPhone(entry: CalendarEntry | null, addToPhone: AddToPhone | undefined) {
  const [said, setSaid] = useState<string | null>(null);
  useEffect(() => {
    if (!said) return;
    const timer = setTimeout(() => setSaid(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [said]);
  if (!entry || !addToPhone || entry.state !== "booked" || Date.parse(entry.endsAt) < Date.now()) {
    return { rows: [], said: null };
  }
  async function add(to: CalendarEntry, save: AddToPhone) {
    setSaid(null);
    try {
      if (await save(to)) setSaid(CALENDAR_SAYS.added);
    } catch {
      setSaid(CALENDAR_SAYS.notAdded);
    }
  }
  return {
    rows: [{ label: CALENDAR_SAYS.addToPhone, onPress: () => void add(entry, addToPhone) }],
    said,
  };
}

/** An entry no pack here opens: what the list knows of it. */
function PlainEntry({
  entry,
  back,
  onBack,
  addToPhone,
}: OpenedEntry & {
  entry: CalendarEntry;
}) {
  const phone = useAddToPhone(entry, addToPhone);
  return (
    <EntryPage
      back={back}
      onBack={onBack}
      title={entry.title}
      when={entryWhen(entry)}
      facts={entryFacts(entry)}
      rows={phone.rows}
      toast={phone.said}
    />
  );
}
