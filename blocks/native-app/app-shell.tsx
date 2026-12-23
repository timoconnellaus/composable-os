// The phone app's shell, shared by every product (the crew app's plan of 2026-12-23): sign in by
// emailed code, then the product's tabs along the bottom, each drawing its own screen. A product
// gives its tabs; the shell holds no screen of a product and calls no operation.
//
// The app passes in its session (the template's `hostSession` or `staffSession`). Signing out is
// the session's; the shell then forgets which tab was open and shows sign-in again, and the app
// clears what it kept in memory (`onSignedOut`).
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import type { LucideIcon } from "../native-base/icon.tsx";
import { Screen } from "../native-base/screen.tsx";
import { TabBar } from "../native-base/tab-bar.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";
import { type SignInActions, SignInScreen } from "../native-sign-in/sign-in-screen.tsx";

/** What the shell needs of the app's session. */
export interface AppSession extends SignInActions {
  signedIn(): Promise<boolean>;
  signOut(): Promise<unknown>;
}

/** What a tab's screen is handed. */
export interface AppTabContext {
  /** The email this phone signed in with, when the shell saw the sign-in. */
  email: string | null;
  /** Signs out of this phone. */
  signOut: () => Promise<void>;
}

export interface AppTab<K extends string> {
  key: K;
  label: string;
  icon?: LucideIcon;
  /** The tab's screen: drawn inside the shell's scrolling, padded screen. */
  render: (context: AppTabContext) => ReactNode;
}

export function AppShell<K extends string>({
  session,
  tabs,
  inset,
  onSignedIn,
  onSignedOut,
}: {
  session: AppSession;
  /** The product's tabs, the first one opening first. At least one. */
  tabs: readonly [AppTab<K>, ...AppTab<K>[]];
  /** The height the phone keeps under the tab bar, when the app knows it. */
  inset?: number;
  onSignedIn?: (email: string) => void;
  /** After the session ended: the app clears what it kept of the account. */
  onSignedOut?: () => void;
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

  const signOut = useCallback(async () => {
    // The phone forgets the account even when the host could not be told: the session drops its
    // tokens itself, and the host ends a session nobody refreshes.
    await Promise.resolve(session.signOut()).catch(() => undefined);
    setSignedIn(false);
    setEmail(null);
    setCurrent(tabs[0].key);
    onSignedOut?.();
  }, [session, tabs, onSignedOut]);

  if (signedIn === null) {
    return (
      <Screen>
        <Text tone="muted">Loading…</Text>
      </Screen>
    );
  }
  if (!signedIn) {
    return (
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
    );
  }
  const tab = tabs.find((t) => t.key === current) ?? tabs[0];
  return (
    <View style={styles.app}>
      <Screen>{tab.render({ email, signOut })}</Screen>
      {tabs.length > 1 ? (
        <TabBar
          tabs={tabs.map(({ key, label, icon }) => ({ key, label, ...(icon ? { icon } : {}) }))}
          current={tab.key}
          onChange={setCurrent}
          {...(inset === undefined ? {} : { inset })}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  app: { flex: 1, backgroundColor: theme.color.background },
});
