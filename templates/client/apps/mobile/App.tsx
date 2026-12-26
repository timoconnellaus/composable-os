// The mobile app: the shared phone shell (the native-app block), which signs a customer in with an
// emailed code and then draws the app's tabs (src/tabs.tsx). The blocks are in src/blocks/, copied by
// cos create and cos add. Calls go through React Query over the typed client; the host is
// src/host.ts, and whether the app is light or dark src/look.ts.
//
// The phone's own bars: every screen starts under the status bar and ends above the home bar or
// Android's navigation bar, by the insets the shell is given.
import { invalidateFromMeta } from "@composable-os/client";
import { MutationCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Constants from "expo-constants";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Appearance } from "react-native";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { AppShell } from "./src/blocks/native-app/app-shell.tsx";
import { theme } from "./src/blocks/native-base/theme.ts";
import { hostSession, mediaUrlFor } from "./src/host.ts";
import { forgetKept } from "./src/kept.ts";
import { useAppLink } from "./src/link.ts";
import { keepLook } from "./src/look.ts";
import { secureRandom } from "./src/secure-random.ts";
import { secureStore } from "./src/secure-store.ts";
import { TAB_KEYS, useTabs } from "./src/tabs.tsx";

const hostUrl = String(Constants.expoConfig?.extra?.hostUrl ?? "");
const websiteUrl = String(Constants.expoConfig?.extra?.websiteUrl ?? "");
const mediaUrl = mediaUrlFor({ hostUrl });

// What the phone draws itself (its keyboard, its date picker, an alert) follows the app's look.
Appearance.setColorScheme(theme.dark ? "dark" : "light");

/** The app's query cache: a mutation makes stale what it changed (`meta.invalidates`). */
function makeQueryClient(): QueryClient {
  const client: QueryClient = new QueryClient({
    mutationCache: new MutationCache({
      onSuccess: (data, variables, context, mutation) =>
        invalidateFromMeta(client)(data, variables, context, mutation),
    }),
  });
  return client;
}

/** Nothing of one person stays on the phone for the next. */
function forget(): void {
  try {
    forgetKept();
  } catch {
    // A file the phone is still writing goes with the next sign-in, before anything is read.
  }
}

export default function App() {
  const [queryClient] = useState(makeQueryClient);
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <Shell queryClient={queryClient} />
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

function Shell({ queryClient }: { queryClient: QueryClient }) {
  const insets = useSafeAreaInsets();
  const session = useMemo(
    () =>
      hostSession({
        hostUrl,
        store: secureStore,
        deviceName: Constants.deviceName ?? "Phone",
        random: secureRandom,
      }),
    [],
  );
  const tabs = useTabs(useMemo(() => ({ session, hostUrl, websiteUrl, mediaUrl }), [session]));
  const link = useAppLink(TAB_KEYS);
  const askLook = useCallback(() => void keepLook(session), [session]);
  useEffect(askLook, [askLook]);
  const signedOut = useCallback(() => {
    queryClient.clear();
    forget();
  }, [queryClient]);
  const signedIn = useCallback(() => {
    // The last person's session may have run out with nobody signing them out.
    forget();
    askLook();
  }, [askLook]);
  return (
    <AppShell
      session={session}
      tabs={tabs}
      link={link}
      top={insets.top}
      inset={insets.bottom}
      onSignedIn={signedIn}
      // Nothing of the account stays in memory, or on the phone, for whoever signs in next.
      onSignedOut={signedOut}
    />
  );
}
