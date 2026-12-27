// The mobile app: the shared phone shell (the native-app block), which signs a customer in with an
// emailed code and then draws the app's tabs (src/tabs.tsx). The blocks are in src/blocks/, copied by
// cos create and cos add. Calls go through React Query over the typed client; the host is
// src/host.ts, whether the app is light or dark src/look.ts, and the business's alerts src/alerts.ts.
//
// The phone's own bars: every screen starts under the status bar and ends above the home bar or
// Android's navigation bar, by the insets the shell is given.
import { invalidateFromMeta } from "@composable-os/client";
import { MutationCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Constants from "expo-constants";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Appearance, AppState } from "react-native";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { phoneAlerts, tookAPlace } from "./src/alerts.ts";
import { AppShell } from "./src/blocks/native-app/app-shell.tsx";
import { theme } from "./src/blocks/native-base/theme.ts";
import { forgetChats } from "./src/chats.ts";
import { hostSession, mediaUrlFor } from "./src/host.ts";
import { forgetKept } from "./src/kept.ts";
import { useAppLink } from "./src/link.ts";
import { keepLook } from "./src/look.ts";
import { phone } from "./src/phone.ts";
import { secureRandom } from "./src/secure-random.ts";
import { secureStore } from "./src/secure-store.ts";
import { TAB_KEYS, useTabs } from "./src/tabs.tsx";

const hostUrl = String(Constants.expoConfig?.extra?.hostUrl ?? "");
const websiteUrl = String(Constants.expoConfig?.extra?.websiteUrl ?? "");
const mediaUrl = mediaUrlFor({ hostUrl });

// What the phone draws itself (its keyboard, its date picker, an alert) follows the app's look.
Appearance.setColorScheme(theme.dark ? "dark" : "light");

/** What the app keeps while it runs: its person's session, the alerts on this phone, the cache. */
function start() {
  const session = hostSession({
    hostUrl,
    store: secureStore,
    deviceName: Constants.deviceName ?? "Phone",
    random: secureRandom,
  });
  const alerts = phoneAlerts({ session, phone, appVersion: Constants.expoConfig?.version });
  const queryClient: QueryClient = new QueryClient({
    mutationCache: new MutationCache({
      onSuccess: (data, variables, context, mutation) => {
        // The first time an alert would help: a place booked, or waited for.
        if (tookAPlace(data)) void alerts.placeTaken();
        // A mutation makes stale what it changed (`meta.invalidates`).
        return invalidateFromMeta(queryClient)(data, variables, context, mutation);
      },
    }),
  });
  return { session, alerts, queryClient };
}
type Running = ReturnType<typeof start>;

/** Nothing of one person stays on the phone for the next. */
function forget(): void {
  try {
    forgetKept();
  } catch {
    // A file the phone is still writing goes with the next sign-in, before anything is read.
  }
  // Messages not sent yet are theirs too.
  void forgetChats().catch(() => undefined);
}

export default function App() {
  const [running] = useState(start);
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={running.queryClient}>
        <Shell {...running} />
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

function Shell({ session, alerts, queryClient }: Running) {
  const insets = useSafeAreaInsets();
  const tabs = useTabs(
    useMemo(() => ({ session, alerts, hostUrl, websiteUrl, mediaUrl }), [session, alerts]),
  );
  const link = useAppLink(TAB_KEYS);
  const refresh = useCallback(() => {
    void keepLook(session);
    void alerts.refresh();
  }, [session, alerts]);
  useEffect(refresh, [refresh]);
  // Back from the phone's settings, where alerts are allowed or not.
  useEffect(() => {
    const back = AppState.addEventListener("change", (state) => {
      if (state === "active") void alerts.refresh();
    });
    return () => back.remove();
  }, [alerts]);
  const signedOut = useCallback(() => {
    queryClient.clear();
    forget();
    void alerts.signedOut();
  }, [queryClient, alerts]);
  const signedIn = useCallback(() => {
    // The last person's session may have run out with nobody signing them out.
    forget();
    refresh();
  }, [refresh]);
  return (
    <AppShell
      session={session}
      tabs={tabs}
      link={link}
      top={insets.top}
      inset={insets.bottom}
      onSignedIn={signedIn}
      // Nothing of the account stays in memory, or on the phone, for whoever signs in next, and no
      // alert of theirs comes to this phone.
      onSignedOut={signedOut}
    />
  );
}
