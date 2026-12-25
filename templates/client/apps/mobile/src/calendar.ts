// What the Calendar tab needs of the phone (stage 142): somewhere to keep the last calendar read, to
// show it with no signal, and the phone's own calendar, to save one booking in.
import {
  type CalendarEntry,
  type CalendarKeep,
  createCalendarHooks,
  entryEventTitle,
  forgetCalendar as forget,
} from "@composable-os/client";
import { useMutation, useQuery } from "@tanstack/react-query";
import { createEventInCalendarAsync, requestCalendarPermissionsAsync } from "expo-calendar/legacy";
import { File, Paths } from "expo-file-system";
import { Platform } from "react-native";
import type { HostSession } from "./host.ts";

const file = (key: string) => new File(Paths.cache, `${key}.json`);

/**
 * One file for the app: it signs in one person at a time, and App.tsx takes the file away when they
 * sign out and before the next one's first read. In the phone's cache, so no backup of the phone
 * holds a family's bookings.
 */
const keep: CalendarKeep = {
  key: "calendar",
  storage: {
    getItem: async (key) => (file(key).exists ? await file(key).text() : null),
    setItem: (key, value) => file(key).write(value),
    removeItem: (key) => {
      if (file(key).exists) file(key).delete();
    },
  },
};

/** The calendar's hooks, over the last calendar the phone read. */
export const calendarHooks = (session: Pick<HostSession, "api">) =>
  createCalendarHooks({ useQuery, useMutation }, session.api, keep);

/** Takes the kept calendar off the phone. */
export const forgetCalendar = () => forget(keep);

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
