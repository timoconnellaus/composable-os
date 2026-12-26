// The app's tabs for a gym's members, on the shared phone shell (the native-app block): Home, Book,
// Calendar, Training and Account. Written by cos with the Bookings pack's member app; the file is
// yours. What each tab takes from another pack is a slot of `memberTabs`
// (src/blocks/bookings-native-member-app/member-app.tsx says them all).
//
// Give the app what only a phone has here: `Qr` draws the check-in code in Account (for example
// react-native-qrcode-svg), and TrainingTab's `DemoVideo`, `onRestDone` and `onHoldDone` play an
// exercise's video and buzz. `storage` (getItem and setItem, for example AsyncStorage) keeps what a
// member filters classes by; without it the filter lasts while the app is open.
import {
  createDoorHooks,
  createLocationHooks,
  createOpeningHoursHooks,
} from "@composable-os/client";
import { createBookingsHooks } from "@composable-os/pack-bookings/client";
import { createContentHooks } from "@composable-os/pack-content/client";
import { createLevelsHooks } from "@composable-os/pack-levels/client";
import { createProgramsHooks } from "@composable-os/pack-programs/client";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Linking } from "react-native";
import { type AppParts, useAccount } from "./account.tsx";
import { calendarTab } from "./blocks/bookings-native-calendar/calendar-tab.tsx";
import { coachesParts, useCoachPages } from "./blocks/bookings-native-coaches/coaches-part.tsx";
import { type MemberTab, memberTabs } from "./blocks/bookings-native-member-app/member-app.tsx";
import { oneToOneOpener } from "./blocks/bookings-native-one-to-ones/calendar-opener.tsx";
import { useOneToOnesPart } from "./blocks/bookings-native-one-to-ones/one-to-ones-part.tsx";
import { roomOpener } from "./blocks/bookings-native-rooms/calendar-opener.tsx";
import { useRoomsPart } from "./blocks/bookings-native-rooms/rooms-part.tsx";
import { newsPart } from "./blocks/content-native-news/news-part.tsx";
import { levelsPart } from "./blocks/levels-native-mine/my-levels.tsx";
import type { AppTab } from "./blocks/native-app/app-shell.tsx";
import { TrainingTab } from "./blocks/programs-native-training/training-tab.tsx";
import { addToPhone } from "./calendar.ts";
import { lastLocation } from "./last-location.ts";
import { where } from "./where.ts";

export type TabKey = MemberTab;

/** Every tab's key, for a link into the app. */
export const TAB_KEYS: readonly TabKey[] = ["home", "book", "calendar", "training", "account"];

/** The React functions the packs' hooks are made with: at module level, so they are made once. */
const react = { useQuery, useMutation, useState, useEffect };

export function useTabs(app: AppParts): readonly [AppTab<TabKey>, ...AppTab<TabKey>[]] {
  const { session, mediaUrl } = app;
  const account = useAccount(app);
  const hooks = useMemo(
    () => ({
      bookings: createBookingsHooks(react, session.api),
      content: createContentHooks(react, session.api),
      levels: createLevelsHooks(react, session.api),
      programs: createProgramsHooks(react, session.api),
      hours: createOpeningHoursHooks(react, session.api),
      locations: createLocationHooks(react, session.api),
      door: createDoorHooks(react, session.api),
    }),
    [session],
  );
  // A page about each coach, opened from Home, a class and a one to one.
  const coaches = useCoachPages({
    bookings: hooks.bookings,
    agreements: account.agreements,
    mediaUrl,
  });
  // What a member books with one coach: beside the classes under Book, once the business offers one.
  const oneToOnes = useOneToOnesPart({
    bookings: hooks.bookings,
    agreements: account.agreements,
    mediaUrl,
    coaches,
  });
  // A sauna, a studio, a court: beside them once the business opens one to its members.
  const rooms = useRoomsPart({
    bookings: hooks.bookings,
    agreements: account.agreements,
    mediaUrl,
  });
  return useMemo(
    () =>
      memberTabs({
        ...account,
        home: [
          newsPart({
            content: hooks.content,
            mediaUrl,
            openUrl: (url) => void Linking.openURL(url),
          }),
          ...coachesParts(coaches),
        ],
        coaches,
        book: oneToOnes ? (rooms ? [oneToOnes, rooms] : [oneToOnes]) : rooms ? [rooms] : [],
        calendar: calendarTab({
          calendar: account.calendarLink.calendar,
          bookings: hooks.bookings,
          openers: { ...oneToOneOpener(hooks.bookings), ...roomOpener(hooks.bookings) },
          addToPhone,
        }),
        training: <TrainingTab programs={hooks.programs} />,
        // Their level and what is left for the next, and a parent's children's.
        trainingParts: [levelsPart(hooks.levels)],
        bookings: hooks.bookings,
        hours: hooks.hours,
        // Shown once the business has more than one location.
        locations: {
          locations: hooks.locations,
          kept: lastLocation,
          openUrl: (url) => void Linking.openURL(url),
        },
        door: hooks.door,
        ...(where ? { where } : {}),
        // The shell signs this phone out once the account is deleted.
        onDeleted: () => {},
      }),
    [account, hooks, mediaUrl, coaches, oneToOnes, rooms],
  );
}
