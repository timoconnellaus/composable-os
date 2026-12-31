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
  createChatsHooks,
  createDoorHooks,
  createHealthHooks,
  createLocationHooks,
  createOpeningHoursHooks,
  createPayInAppHooks,
  createPhotosHooks,
} from "@composable-os/client";
import { createBookingsHooks } from "@composable-os/pack-bookings/client";
import {
  createCommunityHooks,
  createGroupChatHooks,
  sendToGroup,
} from "@composable-os/pack-community/client";
import { createContentHooks } from "@composable-os/pack-content/client";
import { createLevelsHooks } from "@composable-os/pack-levels/client";
import { createMembershipsHooks } from "@composable-os/pack-memberships/client";
import { t } from "@composable-os/pack-memberships/messages";
import { createProgramsHooks } from "@composable-os/pack-programs/client";
import { createShopHooks, memoryStorage } from "@composable-os/pack-shop/client";
import { createTicketingHooks } from "@composable-os/pack-ticketing/client";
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
import { challengesCard } from "./blocks/community-native-challenges/challenges-card.tsx";
import { chatsPart } from "./blocks/community-native-chats/chats-part.tsx";
import { communityPart } from "./blocks/community-native-feed/feed-screen.tsx";
import { useSeenRow } from "./blocks/community-native-seen/seen-screen.tsx";
import { newsOpener } from "./blocks/content-native-news/news-part.tsx";
import { levelsPart } from "./blocks/levels-native-mine/my-levels.tsx";
import { PlansScreen } from "./blocks/memberships-native-plans/plans-screen.tsx";
import type { AppTab } from "./blocks/native-app/app-shell.tsx";
import { letterFormOpener } from "./blocks/native-health/letter-form.ts";
import { milestonePart } from "./blocks/native-perks/milestone-card.tsx";
import { photoDevice, savePhoto } from "./blocks/native-photos/device.ts";
import { openFile } from "./blocks/native-photos/open-file.ts";
import { TrainingTab } from "./blocks/programs-native-training/training-tab.tsx";
import { useShopRow } from "./blocks/shop-native-shop/shop-screen.tsx";
import { eventOpener } from "./blocks/ticketing-native-events/calendar-opener.tsx";
import { openEvent, useEventCard } from "./blocks/ticketing-native-events/events-part.tsx";
import { addToPhone } from "./calendar.ts";
import { chatOutbox } from "./chats.ts";
import { keptAs } from "./kept.ts";
import { lastLocation } from "./last-location.ts";
import { messageUs } from "./message-us.ts";
import { paySheet } from "./pay-sheet.ts";
import { where } from "./where.ts";

export type TabKey = MemberTab;

/** Every tab's key, for a link into the app. */
export const TAB_KEYS: readonly TabKey[] = ["home", "book", "calendar", "training", "account"];

/** The tab the plans open from, for the way back. */
const ACCOUNT = "Account";

/** The React functions the packs' hooks are made with: at module level, so they are made once. */
const react = { useQuery, useMutation, useState, useEffect };

/** The shop's basket, kept while the app is open. */
const basket = memoryStorage();

export function useTabs(app: AppParts): readonly [AppTab<TabKey>, ...AppTab<TabKey>[]] {
  const { session, hostUrl, mediaUrl } = app;
  const account = useAccount(app);
  const hooks = useMemo(
    () => ({
      bookings: createBookingsHooks(react, session.api),
      // Home opens on the last posts it read when there is no signal.
      community: createCommunityHooks(react, session.api, keptAs("home")),
      content: createContentHooks(react, session.api),
      chats: {
        chats: {
          ...createCommunityHooks(react, session.api),
          ...createGroupChatHooks(react, session.api),
        },
        own: createChatsHooks(react, session.api),
        outbox: chatOutbox(session, { group: sendToGroup(session.api) }),
      },
      levels: createLevelsHooks(react, session.api),
      memberships: createMembershipsHooks(react, session.api),
      programs: createProgramsHooks(react, session.api),
      shop: createShopHooks(react, session.api, () => basket),
      ticketing: createTicketingHooks(react, session.api),
      hours: createOpeningHoursHooks(react, session.api),
      locations: createLocationHooks(react, session.api),
      door: createDoorHooks(react, session.api),
      photos: {
        hooks: createPhotosHooks(react, session.api, session.photos),
        device: photoDevice,
        upload: session.sendPhoto,
        onSave: savePhoto,
      },
      health: createHealthHooks(react, session.api),
      // Paying by card for what is used in person: a room, a class, a session, a pass, a plan. Whether
      // the business takes cards in the app is its own setting (Settings, Orders).
      pay: { hooks: createPayInAppHooks(react, session.api), sheet: paySheet },
    }),
    [session],
  );
  // A page about each coach, opened from Home, a class and a one to one.
  const coaches = useCoachPages({
    bookings: hooks.bookings,
    agreements: account.agreements,
    mediaUrl,
  });
  // Their picture, the name others see and where they choose to be shown: none for a child.
  const seen = useSeenRow(hooks);
  // What a member books with one coach: beside the classes under Book, once the business offers one.
  const oneToOnes = useOneToOnesPart({
    bookings: hooks.bookings,
    agreements: account.agreements,
    mediaUrl,
    coaches,
    pay: hooks.pay,
  });
  // A sauna, a studio, a court: beside them once the business opens one to its members.
  const rooms = useRoomsPart({
    bookings: hooks.bookings,
    agreements: account.agreements,
    mediaUrl,
    pay: hooks.pay,
  });
  // Under Account: things to buy and collect, lockers and hire, once the business has any.
  const shop = useShopRow({
    shop: hooks.shop,
    pay: hooks.pay,
    mediaUrl,
    onWebsite: () => void Linking.openURL(app.websiteUrl),
  });
  // An event: a card on Home among the posts, and its page from there and from the calendar.
  const events = useMemo(
    () => ({
      ticketing: hooks.ticketing,
      pay: hooks.pay,
      agreements: account.agreements,
      onMessage: () => void messageUs(session.api, app.websiteUrl),
    }),
    [hooks, session, account.agreements, app.websiteUrl],
  );
  const eventCard = useEventCard(events);
  // The picture or PDF kept with a body scan, and the photo in an update their coach asked for:
  // private, a PDF opened with the phone's share sheet.
  const files = useMemo(() => ({ ...hooks.photos, onOpenFile: openFile }), [hooks]);
  // A level's certificate, which the host draws for whoever may read it.
  const saveFile = useMemo(
    () => async (path: string) =>
      openFile({
        large: { uri: hostUrl.replace(/\/+$/, "") + path, headers: await session.headers() },
      }),
    [session, hostUrl],
  );
  // A doctor's letter, sent from the phone's camera or files to the staff who may read it.
  const health = useMemo(
    () => ({
      health: hooks.health,
      device: photoDevice,
      upload: session.sendPhoto,
      onLetterForm: letterFormOpener({ baseUrl: hostUrl, headers: session.headers }),
    }),
    [hooks, session, hostUrl],
  );
  // The groups, the business and their coach, across from Home's title; one group's from what it is for.
  const chats = useMemo(() => chatsPart({ ...hooks.chats, photos: hooks.photos }), [hooks]);
  return useMemo(
    () =>
      memberTabs({
        ...account,
        health,
        home: [
          // "100 visits!", until they close it.
          ...(account.friends ? [milestonePart(account.friends)] : []),
          // The news, the business's posts and what people post, as one list.
          communityPart({
            community: hooks.community,
            photos: hooks.photos,
            mediaUrl,
            // The next event, then a challenge that is on, under the newest post.
            cards: [
              ...eventCard,
              challengesCard({
                community: hooks.community,
                pay: hooks.pay,
                photos: hooks.photos,
                mediaUrl,
                chat: chats.group,
              }),
            ],
            openNews: newsOpener({
              content: hooks.content,
              mediaUrl,
              openUrl: (url) => void Linking.openURL(url),
            }),
          }),
          ...coachesParts(coaches),
        ],
        coaches,
        book: oneToOnes ? (rooms ? [oneToOnes, rooms] : [oneToOnes]) : rooms ? [rooms] : [],
        // Their groups' chats, the business and whoever looks after them, from Home's title.
        chats,
        calendar: calendarTab({
          calendar: account.calendarLink.calendar,
          bookings: hooks.bookings,
          openers: {
            ...oneToOneOpener(hooks.bookings, hooks.pay),
            ...roomOpener(hooks.bookings, hooks.pay, account.guests),
            ...eventOpener(events),
          },
          addToPhone,
          pay: hooks.pay,
          photos: hooks.photos.hooks,
          guests: account.guests,
        }),
        training: <TrainingTab programs={hooks.programs} files={files} />,
        // Their level and what is left for the next, a parent's children's, and a grading any of them
        // is invited to, which opens the event to book it.
        trainingParts: [levelsPart(hooks.levels, { event: openEvent(events), saveFile })],
        bookings: hooks.bookings,
        photos: hooks.photos.hooks,
        hours: hooks.hours,
        // Shown once the business has more than one location.
        locations: {
          locations: hooks.locations,
          kept: lastLocation,
          openUrl: (url) => void Linking.openURL(url),
        },
        door: hooks.door,
        ...(where ? { where } : {}),
        pay: hooks.pay,
        // What else they can join or buy, under their account.
        rows: [
          ...(seen ? [seen] : []),
          {
            key: "plans",
            label: t("gym.memberships.plans.title"),
            render: ({ onBack }) => (
              <PlansScreen
                memberships={hooks.memberships}
                pay={hooks.pay}
                agreements={account.agreements}
                back={ACCOUNT}
                onBack={onBack}
                onJoin={() => void Linking.openURL(app.websiteUrl)}
              />
            ),
          },
          ...(shop ? [shop] : []),
        ],
        // The shell signs this phone out once the account is deleted.
        onDeleted: () => {},
      }),
    [
      account,
      files,
      saveFile,
      health,
      hooks,
      mediaUrl,
      app.websiteUrl,
      coaches,
      oneToOnes,
      rooms,
      chats,
      events,
      eventCard,
      shop,
      seen,
    ],
  );
}
