// What the Calendar tab needs of the phone (stage 142): the last calendar read, kept to show it with
// no signal (kept.ts), and the phone's own calendar, to save one booking in.
import { type CalendarEntry, createCalendarHooks, entryEventTitle } from "@composable-os/client";
import { useMutation, useQuery } from "@tanstack/react-query";
import { createEventInCalendarAsync, requestCalendarPermissionsAsync } from "expo-calendar/legacy";
import { Platform } from "react-native";
import type { HostSession } from "./host.ts";
import { keptAs } from "./kept.ts";

/** The calendar's hooks, over the last calendar the phone read. */
export const calendarHooks = (session: Pick<HostSession, "api">) =>
  createCalendarHooks({ useQuery, useMutation }, session.api, keptAs("calendar"));

/**
 * Opens the phone's own "new event" page with the booking filled in: true once it is saved. Android
 * never says whether it was, so there the app says nothing.
 */
export async function addToPhone(entry: CalendarEntry): Promise<boolean> {
  // iOS 17 and later, and Android, open their page with no permission asked for.
  if (Platform.OS === "ios" && Number.parseInt(String(Platform.Version), 10) < 17) {
    if (!(await requestCalendarPermissionsAsync()).granted) return false;
  }
  const { action } = await createEventInCalendarAsync({
    title: entryEventTitle(entry),
    startDate: new Date(entry.startsAt),
    endDate: new Date(entry.endsAt),
    timeZone: entry.timeZone,
    ...(entry.place ? { location: entry.place } : {}),
  });
  return action === "saved";
}
