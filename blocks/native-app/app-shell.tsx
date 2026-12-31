// The phone app's shell, shared by every product (the crew app's plan of 2026-12-23): sign in by
// emailed code, then the product's tabs along the bottom, each drawing its own screen. A product
// gives its tabs; the shell holds no screen of a product and calls no operation.
//
// The app passes in its session (the template's `hostSession` or `staffSession`). Signing out is
// the session's; the shell then forgets which tab was open and shows sign-in again, and the app
// clears what it kept in memory (`onSignedOut`). A session the host ended (a removed account) is
// noticed when the app comes back to the front or a tab is opened.
//
// The phone's own bars: the app gives the heights the phone keeps at the top and the foot (`top`
// and `inset`, from its safe-area insets; the template's App.tsx reads them), and the shell keeps
// every screen, sign-in included, clear of both. It also sets the status bar's clock and battery
// to the colour that reads on the theme's background.
//
// A tab may hold parts from several packs (ADR 2010): `parts` are cards and sections its own screen
// draws where it puts `TabParts`, and a part opens its own screen over the tab with `show`. What
// goes across from a tab's title (a gym's "Get in", the chat icon) is the app's `headerRight`.
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, SafeAreaView, StatusBar, StyleSheet, View } from "react-native";
import type { LucideIcon } from "../native-base/icon.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Screen } from "../native-base/screen.tsx";
import { TabBar } from "../native-base/tab-bar.tsx";
import { TabHead } from "../native-base/tab-head.ts";
import { type TabPart, type TabPartContext, TabPartsContext } from "../native-base/tab-parts.tsx";
import { theme } from "../native-base/theme.ts";
import { useBack } from "../native-base/use-back.ts";
import { SheetFoot, WholeScreen } from "../native-base/whole-screen.ts";
import { type SignInActions, SignInScreen } from "../native-sign-in/sign-in-screen.tsx";

/** What the shell needs of the app's session. */
export interface AppSession extends SignInActions {
  signedIn(): Promise<boolean>;
  signOut(): Promise<unknown>;
}

/** What a tab's screen is handed. */
export interface AppTabContext<K extends string = string> {
  /** The email this phone signed in with: seen at sign-in, or kept by the app (`email`). */
  email: string | null;
  /** Signs out of this phone. Rejects when the phone could not forget the account. */
  signOut: () => Promise<void>;
  /**
   * Opens another tab, for a way there from this one ("See classes" with nothing booked), and
   * there the thing with the id `at` when one is given.
   */
  open: (key: K, at?: string) => void;
  /** What to open on this tab, by its id: a booking pressed on Home, or a link into the app. */
  at?: string;
  /** Opens a screen over this tab, which draws its own way back and calls `onBack`. */
  show: TabPartContext["show"];
}

/** Where a link into the app goes: a tab, and there the thing with this id. */
export interface AppLink<K extends string> {
  tab: K;
  at?: string;
}

export interface AppTab<K extends string> {
  key: K;
  label: string;
  icon?: LucideIcon;
  /** The tab's screen: drawn inside the shell's scrolling, padded screen. */
  render: (context: AppTabContext<K>) => ReactNode;
  /** True for a block that draws its own `Screen`: the shell then adds none around it. */
  ownScreen?: boolean;
  /** What other packs put on the tab, drawn where its screen has `TabParts` (native-base). */
  parts?: readonly TabPart[];
  /**
   * What the tab's own block puts across from its title (a gym's "Get in"), before the app's
   * `headerRight`. A screen opened from the tab never has it.
   */
  headerRight?: (context: AppTabContext<K>) => ReactNode;
}

export function AppShell<K extends string>({
  session,
  tabs,
  top,
  inset,
  email: kept,
  headerRight,
  link,
  onSignedIn,
  onSignedOut,
}: {
  session: AppSession;
  /**
   * The product's tabs, the first one opening first. At least one. Make them once (`useMemo`):
   * which tab is first stays the same while the app is open.
   */
  tabs: readonly [AppTab<K>, ...AppTab<K>[]];
  /** The height the phone keeps at its top (the status bar, a notch), when the app knows it. */
  top?: number;
  /** The height the phone keeps under the tab bar, when the app knows it. */
  inset?: number;
  /** The email the app kept from the last sign-in, shown after the app is opened again. */
  email?: string | null;
  /**
   * What goes across from the title of a tab's own screen, at most two small controls; nothing for
   * a tab with none. A screen opened from a tab never has it.
   */
  headerRight?: (tab: K, context: AppTabContext<K>) => ReactNode;
  /**
   * A link that opened the app (from an email): each new one opens its tab, after signing in when
   * the phone has to.
   */
  link?: AppLink<K> | null;
  /** The app keeps the email, to pass back as `email` the next time it opens. */
  onSignedIn?: (email: string) => void;
  /**
   * After the session ended: the app clears what it kept of the account (its query cache, the
   * email), so nothing of one person is shown to the next.
   */
  onSignedOut: () => void;
}) {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  // The tab shown, what to open on it, and how many times one was opened at something: a tab opened
  // at another thing starts afresh there.
  const [place, setPlace] = useState<{ tab: K; at?: string | undefined; visit: number }>({
    tab: link?.tab ?? tabs[0].key,
    at: link?.at,
    visit: 0,
  });
  const current = place.tab;
  // The screen a tab or a part of it opened over the tab.
  const [shown, setShown] = useState<{ draw: (onBack: () => void) => ReactNode } | null>(null);
  // The address being signed in with, kept as it is typed into the sign-in screen.
  const typed = useRef("");

  useEffect(() => {
    let live = true;
    session.signedIn().then(
      (yes) => live && setSignedIn(yes),
      () => live && setSignedIn(false),
    );
    return () => {
      live = false;
    };
  }, [session]);

  const first = tabs[0].key;
  const go = useCallback((tab: K, at?: string) => {
    setShown(null);
    setPlace((was) => ({ tab, at, visit: at === undefined ? was.visit : was.visit + 1 }));
  }, []);
  const show = useCallback<TabPartContext["show"]>((draw) => setShown({ draw }), []);
  const unshow = useCallback(() => setShown(null), []);
  // A link that came while the app was open. The one it opened with is where it starts.
  const followed = useRef(link);
  useEffect(() => {
    if (!link || link === followed.current) return;
    followed.current = link;
    go(link.tab, link.at);
  }, [link, go]);
  const ended = useCallback(() => {
    setSignedIn(false);
    setEmail(null);
    go(first);
    onSignedOut();
  }, [first, go, onSignedOut]);

  const signOut = useCallback(async () => {
    // The phone forgets the account even when the host could not be told: the session drops its
    // tokens itself, and the host ends a session nobody refreshes.
    await Promise.resolve(session.signOut()).catch(() => undefined);
    // Only a phone that could not forget its tokens is still signed in: say so, and stay.
    if (await session.signedIn().catch(() => false)) throw new Error("still signed in");
    ended();
  }, [session, ended]);

  // A session the host ended has no tokens left on the phone: look when the app comes back to the
  // front and when a tab is pressed.
  const look = useCallback(() => {
    session.signedIn().then(
      (yes) => {
        if (!yes) ended();
      },
      () => undefined,
    );
  }, [session, ended]);
  useEffect(() => {
    if (!signedIn) return;
    const watch = AppState.addEventListener("change", (state) => {
      if (state === "active") look();
    });
    return () => watch.remove();
  }, [signedIn, look]);

  const open = useCallback(
    (key: K, at?: string) => {
      go(key, at);
      look();
    },
    [go, look],
  );

  // Android's back, on a tab's own first screen: to the first tab, and from there out of the app
  // (the phone's own answer). A screen opened from another hears it first (`BackHeader`).
  useBack(!signedIn ? null : shown ? unshow : current !== first ? () => go(first) : null);

  // The screens opened from a tab that take the whole phone (`useWholeScreen`), counted: the tab
  // bar is hidden while there is one.
  const [whole, setWhole] = useState(0);
  const hideTabs = useCallback(() => {
    setWhole((n) => n + 1);
    return () => setWhole((n) => n - 1);
  }, []);

  const tab = tabs.find((t) => t.key === current) ?? tabs[0];
  const { parts, label } = tab;
  const partsHere = useMemo(
    () => ({
      parts: parts ?? [],
      // A part names a tab in its own words: one this app has not got opens nothing.
      context: {
        from: label,
        show,
        open: (key: string, at?: string) => {
          const known = tabs.find((t) => t.key === key);
          if (known) open(known.key, at);
        },
      },
    }),
    [parts, label, show, open, tabs],
  );

  // Every screen starts under the phone's status bar, whose clock reads on the background.
  const head = top === undefined ? null : { paddingTop: top };
  const bar = <StatusBar barStyle={dark ? "light-content" : "dark-content"} />;
  if (signedIn === null) {
    return (
      <View style={[styles.app, head]}>
        {bar}
        <Screen>
          <PageSkeleton shape="list" label="the app" />
        </Screen>
      </View>
    );
  }
  if (!signedIn) {
    // Sign-in has no tab bar under it: it keeps clear of the phone's foot itself.
    const signInFoot = inset === undefined ? null : { paddingBottom: inset };
    return (
      <View style={[styles.app, head, signInFoot]}>
        {bar}
        <SignInScreen
          actions={{
            requestCode: (address) => {
              typed.current = address.trim();
              return session.requestCode(address);
            },
            signIn: (address, code) => {
              typed.current = address.trim();
              return session.signIn(address, code);
            },
          }}
          onSignedIn={() => {
            setEmail(typed.current || null);
            setSignedIn(true);
            onSignedIn?.(typed.current);
          }}
        />
      </View>
    );
  }
  const context: AppTabContext<K> = {
    email: email ?? kept ?? null,
    signOut,
    open,
    show,
    ...(place.at === undefined ? {} : { at: place.at }),
  };
  const drawn = tab.render(context);
  // Only a tab's own first screen has it: not one opened from the tab, over it or in its place.
  const [mine, theApps] =
    shown || whole > 0 ? [] : [tab.headerRight?.(context), headerRight?.(tab.key, context)];
  const right =
    mine && theApps ? (
      <>
        {mine}
        {theApps}
      </>
    ) : (
      mine || theApps
    );
  const tabKey = `${tab.key}:${place.visit}`;
  const tabBar = tabs.length > 1 && whole === 0;
  // The space the phone keeps at the foot, which the tab bar leaves clear when it is there.
  const foot = !tabBar && inset !== undefined ? { paddingBottom: inset } : null;
  return (
    <View style={[styles.app, head, foot]}>
      {bar}
      {/* Keyed by tab: each tab starts at its top, with its own state. */}
      <SheetFoot value={inset ?? 0}>
        <WholeScreen value={hideTabs}>
          <TabHead value={right ? { right } : NO_HEAD}>
            <TabPartsContext value={partsHere}>
              {/* Kept as it was, out of sight and out of a screen reader's hearing, while a screen
                  opened over it is shown. */}
              <View style={shown ? styles.behind : styles.own} aria-hidden={Boolean(shown)}>
                {tab.ownScreen ? (
                  <SafeAreaView key={tabKey} style={styles.own}>
                    {drawn}
                  </SafeAreaView>
                ) : (
                  <Screen key={tabKey}>{drawn}</Screen>
                )}
              </View>
            </TabPartsContext>
          </TabHead>
          {shown ? <SafeAreaView style={styles.own}>{shown.draw(unshow)}</SafeAreaView> : null}
        </WholeScreen>
      </SheetFoot>
      {tabBar ? (
        <TabBar
          tabs={tabs.map(({ key, label, icon }) => ({ key, label, ...(icon ? { icon } : {}) }))}
          current={tab.key}
          onChange={open}
          {...(inset === undefined ? {} : { inset })}
        />
      ) : null}
    </View>
  );
}

/** A dark background takes the status bar's light clock and battery. */
const dark = theme.dark;

/** Nothing around the title: one object, so a screen is not drawn again for it. */
const NO_HEAD = {};

const styles = StyleSheet.create({
  app: { flex: 1, backgroundColor: theme.color.background },
  own: { flex: 1, backgroundColor: theme.color.background },
  behind: { display: "none" },
});
