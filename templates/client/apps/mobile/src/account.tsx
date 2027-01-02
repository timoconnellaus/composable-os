// What the Account tab is made of (stage 48): My account's native shell (`native-account`), with "Needs your
// attention" at the top and then the customer's sections, each the host's answer. `cos create
// --with-mobile` copies the shell and its sections into src/blocks/ (they are yours: restyle them,
// `cos diff native-account` shows what changes upstream) and writes src/blocks/
// account-sections.gen.ts, which names the sections of the packs product.ts lists: after adding a
// pack, run `cos add native-account` again. This file names no pack.
//
// What somebody pays every time is the website's (ADR 0714): their card, changing plan and
// an order from before open the business's website account page (`websiteUrl`). Paying for something
// used in person is done in the app, in the payment provider's own page (stage 171: src/pay-sheet.ts,
// given to the members' tabs). Leaving a plan, changing the sign-in address and
// deleting the account work here; when the host asks for a recent sign-in they sign in again in
// place with the app's own sign-in by code, which ends the session it replaces on the host.
// Deleting the account ends this device's session at once (`endSession`), then `onDeleted`, which
// src/tabs.tsx gives with Sign out: both are the phone shell's.
import {
  type AccountSignIn,
  createAccountHooks,
  createAgreementsHooks,
  createCreditHooks,
  createFriendsHooks,
  createGuestsHooks,
  createPerksHooks,
  createWarningsHooks,
} from "@composable-os/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type ComponentProps, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Linking } from "react-native";
import type { PhoneAlerts } from "./alerts.ts";
import { ACCOUNT_SECTIONS } from "./blocks/account-sections.gen.ts";
import { type AccountScreen, usePackSections } from "./blocks/native-account/account-screen.tsx";
import { calendarHooks } from "./calendar.ts";
import type { HostSession } from "./host.ts";

/** The React functions the packs' hooks are made with: at module level, so they are made once. */
const react = { useQuery, useMutation, useState, useEffect };

/** What the app gives its tabs (App.tsx). */
export interface AppParts {
  session: HostSession;
  /** The business's alerts on this phone (src/alerts.ts). */
  alerts: PhoneAlerts;
  /** The host's own address (`extra.hostUrl`), which a link for a calendar app starts with. */
  hostUrl: string;
  /** The business's website account page (`extra.websiteUrl`, from product.ts by app.config.ts). */
  websiteUrl: string;
  /** A picture of the host's media library, at a width (`mediaUrlFor`). */
  mediaUrl: (id: string, width: number) => string;
}

/** An app with no alerts: a state that never changes. */
const NOTHING: Pick<PhoneAlerts, "state" | "subscribe"> = {
  state: () => "none",
  subscribe: () => () => undefined,
};

/** The account's hooks, sections and sign-in, made once: what `AccountScreen` takes. */
export function useAccount({
  session,
  alerts,
  hostUrl,
  mediaUrl,
  websiteUrl,
}: Pick<AppParts, "hostUrl" | "mediaUrl" | "websiteUrl"> & {
  /** Without them Account says nothing of alerts. */
  alerts?: PhoneAlerts;
  session: Pick<HostSession, "api" | "requestCode" | "signIn" | "signOut">;
}): Pick<
  ComponentProps<typeof AccountScreen>,
  | "account"
  | "agreements"
  | "alerts"
  | "credit"
  | "guests"
  | "friends"
  | "perks"
  | "warnings"
  | "sections"
  | "websiteUrl"
  | "signIn"
  | "endSession"
> & { calendarLink: { calendar: ReturnType<typeof calendarHooks>; hostUrl: string } } {
  const sections = usePackSections(ACCOUNT_SECTIONS, react, session.api);
  const state = useSyncExternalStore(
    alerts?.subscribe ?? NOTHING.subscribe,
    alerts?.state ?? NOTHING.state,
    NOTHING.state,
  );
  return useMemo(() => {
    const signIn: AccountSignIn = {
      requestCode: (email) => session.requestCode(email),
      confirm: async (email, code) => {
        const done = await session.signIn(email, code);
        // The new sign-in takes the old one's place on the host, and its alerts with it.
        if (done) void alerts?.refresh();
        return done;
      },
    };
    return {
      // `useQueryClient` lets a deletion forget the cache at once.
      account: createAccountHooks({ useQuery, useMutation, useQueryClient }, session.api),
      agreements: createAgreementsHooks({ useQuery, useMutation }, session.api),
      credit: createCreditHooks({ useQuery, useMutation }, session.api),
      // Bring a friend: Account's section, and the row on a class or a room they have booked.
      guests: createGuestsHooks({ useQuery, useMutation }, session.api),
      // What a member gets when a friend joins, a visit to give, and Home's card for a milestone.
      friends: createFriendsHooks({ useQuery, useMutation }, session.api),
      perks: { hooks: createPerksHooks({ useQuery, useMutation }, session.api), mediaUrl },
      warnings: createWarningsHooks({ useQuery, useMutation }, session.api),
      // The link a calendar app follows; its hooks are the Calendar tab's too.
      calendarLink: { calendar: calendarHooks(session), hostUrl },
      sections,
      websiteUrl,
      signIn,
      endSession: () => session.signOut(),
      alerts:
        alerts && (state === "off" || state === "blocked")
          ? {
              blocked: state === "blocked",
              onTurnOn: () => void (state === "blocked" ? Linking.openSettings() : alerts.turnOn()),
            }
          : undefined,
    };
  }, [session, alerts, state, sections, hostUrl, mediaUrl, websiteUrl]);
}
