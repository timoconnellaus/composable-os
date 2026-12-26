// What a member has every week, in their calendar (stage 166): a week that is not booked yet, on its
// own page, and what the calendar asks when the class has moved. Written by hand from the shared
// phone parts, to match the drawing the owner agreed (.kim/mockups/gym/classes/, "rep-one"); the
// question when a class moves has no drawing of its own. When a week books itself is the host's.
import { type CalendarEntry, entryWhen } from "@composable-os/client";
import {
  type BookingsHooks,
  bookedOnLabel,
  dayAndClock,
  everyDay,
  useWeeklyBooking,
  type WeeklyBooking,
  type WeeklyWeek,
  weekdayName,
  whereLabel,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { StopSheet } from "../bookings-native-timetable/repeat-parts.tsx";
import { Button } from "../native-base/button.tsx";
import { Banner } from "../native-base/notice.tsx";
import { NoticeCard } from "../native-base/notice-card.tsx";
import { theme } from "../native-base/theme.ts";
import type { OpenedEntry } from "../native-calendar/calendar-screen.tsx";
import { type EntryFact, EntryPage } from "../native-calendar/entry-page.tsx";

export type RepeatHooks = Pick<
  BookingsHooks,
  "useRepeats" | "useRepeatSet" | "useRepeatSkip" | "useRepeatStop" | "useRepeatFollow"
>;

/** The kind the calendar gives a week that books itself later: it is no record of its own yet. */
export const WEEK = "bookings.repeat";

const weekId = (repeat: WeeklyBooking, week: WeeklyWeek) => `${repeat.id}:${week.date}`;

/** The weeks still to book themselves between two days, as entries of the calendar. */
export function weekEntries(
  repeats: readonly WeeklyBooking[],
  range: { from: string; until: string },
  children: readonly { id: string; name: string }[],
): CalendarEntry[] {
  return repeats.flatMap((repeat) =>
    repeat.weeks
      .filter((week) => week.state === "opens" && week.date >= range.from)
      .filter((week) => week.date <= range.until)
      .map((week): CalendarEntry => {
        const child = children.find((one) => one.id === repeat.personId);
        return {
          kind: WEEK,
          label: t("gym.repeat.repeats"),
          id: weekId(repeat, week),
          title: repeat.title ?? "Class",
          startsAt: week.startsAt,
          endsAt: week.endsAt ?? week.startsAt,
          timeZone: repeat.timeZone ?? "UTC",
          place: whereLabel(week) || null,
          who: week.staffMember,
          person: { id: repeat.personId ?? "", self: !child, name: child?.name ?? null },
          state: "booked",
          section: null,
        };
      }),
  );
}

/** The weekly booking and the week an entry of `weekEntries` stands for. */
export function weekAt(repeats: readonly WeeklyBooking[] | undefined, id: string) {
  for (const repeat of repeats ?? []) {
    const week = repeat.weeks.find((one) => weekId(repeat, one) === id);
    if (week) return { repeat, week };
  }
  return null;
}

/** A week that books itself later: skip it, or stop it every week. */
export function WeekPage({
  bookings,
  id,
  entry,
  back,
  onBack,
  done,
  refresh,
}: OpenedEntry & { bookings: RepeatHooks }) {
  const read = bookings.useRepeats();
  const found = weekAt(read.data?.repeats, id);
  const steps = useWeeklyBooking({ useState }, bookings, {
    said: (message, undo) =>
      done({ message, ...(undo ? { action: t("gym.app.undo"), onAction: undo } : {}) }),
    stale: refresh,
  });
  // Booked or stopped meanwhile: the calendar, which has it as it is now.
  const gone = !entry || Boolean(read.data && !found);
  useEffect(() => {
    if (gone) onBack();
  }, [gone, onBack]);
  if (!found || !entry) return null;
  const { repeat, week } = found;
  const facts: EntryFact[] = [
    { label: t("gym.bookings.coach"), value: week.staffMember ?? "" },
    { label: t("gym.bookings.where"), value: whereLabel(week) },
    { label: t("gym.repeat.repeats"), value: everyDay(repeat) },
    { label: t("gym.repeat.booksWhen"), value: bookedOnLabel(week, repeat.timeZone) },
  ].filter((fact) => fact.value);
  return (
    <>
      <EntryPage
        back={back}
        onBack={onBack}
        title={entry.title}
        when={entryWhen(entry)}
        facts={facts}
        problem={steps.problem}
        actions={[
          {
            label: t("gym.repeat.skip"),
            quiet: true,
            busy: steps.busy && !steps.asked,
            onPress: () => void steps.skip(repeat, week),
          },
          {
            label: t("gym.repeat.stop", { day: weekdayName(repeat.weekday) }),
            destructive: true,
            disabled: steps.busy,
            onPress: () =>
              steps.askStop({ repeatId: repeat.id, weekday: repeat.weekday, held: repeat.held }),
          },
        ]}
      />
      <StopSheet steps={steps} />
    </>
  );
}

/** Over the calendar, for each class that moved: book the new time every week, or stop. */
export function MovedAsk({
  bookings,
  say,
  refresh,
}: Pick<OpenedEntry, "say" | "refresh"> & { bookings: RepeatHooks }) {
  const read = bookings.useRepeats();
  const steps = useWeeklyBooking({ useState }, bookings, {
    said: (message) => say({ message }),
    stale: refresh,
  });
  const asking = (read.data?.repeats ?? []).filter((repeat) => repeat.state === "asking");
  if (!asking.length) return null;
  return (
    <View style={{ gap: theme.space.md }}>
      {steps.problem ? <Banner tone="attention" message={steps.problem} /> : null}
      {asking.map((repeat) => {
        const className = repeat.title ?? "Class";
        const day = weekdayName(repeat.weekday);
        const to = repeat.newTime;
        const stop = () =>
          repeat.held && to
            ? steps.askStop({ repeatId: repeat.id, weekday: repeat.weekday, held: repeat.held })
            : void steps.stop({ repeatId: repeat.id, weekday: repeat.weekday, held: 0 }, true);
        return (
          <View key={repeat.id} style={{ gap: theme.space.sm }}>
            <NoticeCard
              title={
                to
                  ? t("gym.repeat.ask.moved", { className, when: dayAndClock(to) })
                  : t("gym.repeat.ask.over", { className, day })
              }
              line={to ? t("gym.repeat.ask.movedLine", { day }) : t("gym.repeat.ask.overLine")}
            />
            {to ? (
              <Button
                label={t("gym.repeat.ask.follow", { day: weekdayName(to.weekday) })}
                busy={steps.busy}
                onPress={() => void steps.follow(repeat)}
              />
            ) : null}
            <Button
              quiet
              label={to ? t("gym.repeat.ask.stop") : t("gym.repeat.ask.ok")}
              disabled={steps.busy}
              onPress={stop}
            />
          </View>
        );
      })}
      <StopSheet steps={steps} />
    </View>
  );
}
