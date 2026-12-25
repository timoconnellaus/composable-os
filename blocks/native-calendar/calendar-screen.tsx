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
  daySaid,
  entryDetail,
  entryState,
  entryTitle,
  entryWhen,
  keptWords,
  monthAfter,
  monthMarks,
  monthStart,
  monthTitle,
  monthWeeks,
  nothingOn,
  todayIn,
} from "@composable-os/client";
import { Fragment, type ReactNode, useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Button } from "../native-base/button.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { List } from "../native-base/list.tsx";
import { MonthGrid } from "../native-base/month-grid.tsx";
import { Banner, Notice, NoticeBar } from "../native-base/notice.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";
import { useWholeScreen } from "../native-base/whole-screen.ts";
import { type EntryFact, EntryPage } from "./entry-page.tsx";

/** What just happened, at the foot of the calendar, with one press to take it back. */
export interface CalendarNotice {
  message: string;
  action?: string;
  onAction?: () => void;
}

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
  const marks = monthMarks(entries, month);
  const days = calendarDays(entries, { month, today, day });
  const names = childrenKey((read.data ?? last.current)?.children ?? []);

  return (
    <View style={styles.root}>
      <View style={styles.page}>
        <Screen title={title}>
          {read.data?.keptAt ? <Banner message={keptWords(read.data.keptAt)} /> : null}
          <MonthGrid
            title={monthTitle(month, today)}
            previous={{ label: CALENDAR_SAYS.previous, onPress: () => step(-1) }}
            next={{ label: CALENDAR_SAYS.next, onPress: () => step(1) }}
            legend={names ? { mine: CALENDAR_SAYS.you, child: names } : null}
            onDay={(pressed) => setDay(pressed === day ? null : pressed)}
            weeks={monthWeeks(month).map((week) =>
              week.map((date) => {
                if (!date) return null;
                const on = marks.get(date);
                return {
                  key: date,
                  number: String(Number(date.slice(8))),
                  said: daySaid(date, today, on),
                  mine: on?.mine ?? false,
                  child: on?.child ?? false,
                  today: date === today,
                  past: date < today,
                  picked: date === day,
                };
              }),
            )}
          />
          {!read.data ? (
            read.error ? (
              <>
                <Text tone="danger" accessibilityRole="alert">
                  {CALENDAR_SAYS.failed}
                </Text>
                {read.refetch ? (
                  <Button quiet label={CALENDAR_SAYS.again} onPress={() => read.refetch?.()} />
                ) : null}
              </>
            ) : (
              <Text tone="muted" accessibilityRole="progressbar">
                {CALENDAR_SAYS.loading}
              </Text>
            )
          ) : days.length ? (
            days.map((group) => (
              <Fragment key={group.day}>
                <GroupHeading label={group.title} hasCount={false} />
                <List>
                  {group.entries.map((entry, i) => (
                    <EntryRow
                      key={`${entry.kind}:${entry.id}`}
                      entry={entry}
                      divider={i > 0}
                      onPress={() => {
                        setNotice(null);
                        setOpened({ kind: entry.kind, id: entry.id });
                      }}
                    />
                  ))}
                </List>
              </Fragment>
            ))
          ) : (
            <NothingOn
              words={nothingOn({ month, today, day })}
              // A day or a month gone by has nothing left to book.
              book={(day ?? calendarRange(month, today).until) >= today ? book : undefined}
            />
          )}
          {read.data?.more ? <Text tone="muted">{CALENDAR_SAYS.more}</Text> : null}
        </Screen>
      </View>
      {notice?.action ? (
        <NoticeBar
          message={notice.message}
          action={notice.action}
          noticeOnAction={() => {
            setNotice(null);
            notice.onAction?.();
          }}
        />
      ) : notice ? (
        <View style={styles.foot} accessibilityLiveRegion="polite">
          <Notice message={notice.message} hasAction={false} />
        </View>
      ) : null}
    </View>
  );
}

function EntryRow({
  entry,
  divider,
  onPress,
}: {
  entry: CalendarEntry;
  divider: boolean;
  onPress: () => void;
}) {
  const state = entryState(entry);
  return (
    <ItemRow
      title={entryTitle(entry)}
      hasDetail
      detail={entryDetail(entry)}
      whose={entry.person.self ? undefined : (entry.person.name ?? undefined)}
      hasStatus={state !== null}
      status={state ?? undefined}
      divider={divider}
      onPress={onPress}
    />
  );
}

function NothingOn({
  words,
  book,
}: {
  words: string;
  book: { label: string; onPress: () => void } | undefined;
}) {
  if (!book) return <Text tone="muted">{words}</Text>;
  return (
    <List>
      <ItemRow
        title={words}
        hasDetail={false}
        hasStatus={false}
        strongStatus
        status={book.label}
        onPress={book.onPress}
      />
    </List>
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
  const live = entry && (entry.state === "booked" || entry.state === "waiting");
  if (!entry || !addToPhone || !live || Date.parse(entry.endsAt) < Date.now()) {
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

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
  page: { flex: 1, minHeight: 0 },
  foot: {
    paddingHorizontal: theme.space.md,
    paddingTop: theme.space.sm,
    paddingBottom: 12,
    backgroundColor: theme.color.background,
  },
});
