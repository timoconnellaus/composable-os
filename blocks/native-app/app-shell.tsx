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
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { AppState, SafeAreaView, StatusBar, StyleSheet, View } from "react-native";
import type { LucideIcon } from "../native-base/icon.tsx";
import { Screen } from "../native-base/screen.tsx";
import { TabBar } from "../native-base/tab-bar.tsx";
import { Text } from "../native-base/text.tsx";
import { isDark, theme } from "../native-base/theme.ts";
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
  /** Opens another tab, for a way there from this one ("See classes" with nothing booked). */
  open: (key: K) => void;
}

export interface AppTab<K extends string> {
  key: K;
  label: string;
  icon?: LucideIcon;
  /** The tab's screen: drawn inside the shell's scrolling, padded screen. */
  render: (context: AppTabContext<K>) => ReactNode;
  /** True for a block that draws its own `Screen`: the shell then adds none around it. */
  ownScreen?: boolean;
}

export function AppShell<K extends string>({
  session,
  tabs,
  top,
  inset,
  email: kept,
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
  const [current, setCurrent] = useState<K>(tabs[0].key);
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
  const ended = useCallback(() => {
    setSignedIn(false);
    setEmail(null);
    setCurrent(first);
    onSignedOut();
  }, [first, onSignedOut]);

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
    (key: K) => {
      setCurrent(key);
      look();
    },
    [look],
  );

  // Android's back, on a tab's own first screen: to the first tab, and from there out of the app
  // (the phone's own answer). A screen opened from another hears it first (`BackHeader`).
  useBack(signedIn && current !== first ? () => setCurrent(first) : null);

  // The screens opened from a tab that take the whole phone (`useWholeScreen`), counted: the tab
  // bar is hidden while there is one.
  const [whole, setWhole] = useState(0);
  const hideTabs = useCallback(() => {
    setWhole((n) => n + 1);
    return () => setWhole((n) => n - 1);
  }, []);

  // Every screen starts under the phone's status bar, whose clock reads on the background.
  const head = top === undefined ? null : { paddingTop: top };
  const bar = <StatusBar barStyle={dark ? "light-content" : "dark-content"} />;
  if (signedIn === null) {
    return (
      <View style={[styles.app, head]}>
        {bar}
        <Screen>
          <Text tone="muted">Loading…</Text>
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
  const tab = tabs.find((t) => t.key === current) ?? tabs[0];
  const drawn = tab.render({ email: email ?? kept ?? null, signOut, open });
  const tabBar = tabs.length > 1 && whole === 0;
  // The space the phone keeps at the foot, which the tab bar leaves clear when it is there.
  const foot = !tabBar && inset !== undefined ? { paddingBottom: inset } : null;
  return (
    <View style={[styles.app, head, foot]}>
      {bar}
      {/* Keyed by tab: each tab starts at its top, with its own state. */}
      <SheetFoot value={inset ?? 0}>
        <WholeScreen value={hideTabs}>
          {tab.ownScreen ? (
            <SafeAreaView key={tab.key} style={styles.own}>
              {drawn}
            </SafeAreaView>
          ) : (
            <Screen key={tab.key}>{drawn}</Screen>
          )}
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
const dark = isDark(theme.color.background);

const styles = StyleSheet.create({
  app: { flex: 1, backgroundColor: theme.color.background },
  own: { flex: 1, backgroundColor: theme.color.background },
});
