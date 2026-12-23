// The mobile app: sign-in, then two tabs, a public Home and the signed-in Account, which is My
// account's native shell with its sections (src/account.tsx; the blocks are in src/blocks/, copied
// by cos create). Calls go through React Query over the typed client; the host is src/host.ts.
//
// The phone's own bars: every screen starts under the status bar and ends above the home bar or
// Android's navigation bar (react-native-safe-area-context: React Native's own SafeAreaView does
// nothing on Android, where an app draws edge to edge). An app on the shared shell (the
// native-app block) passes the same insets on: `<AppShell top={insets.top} inset={insets.bottom}>`.
import { invalidateFromMeta } from "@composable-os/client";
import { MutationCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Constants from "expo-constants";
import { useEffect, useMemo, useState } from "react";
import { Button as NativeButton, StatusBar, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { AccountTab } from "./src/account.tsx";
import { isDark, theme } from "./src/blocks/native-base/theme.ts";
import { hostSession } from "./src/host.ts";
import { secureRandom } from "./src/secure-random.ts";
import { secureStore } from "./src/secure-store.ts";

type TabKey = "home" | "account";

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

export default function App() {
  return (
    <SafeAreaProvider>
      {/* The phone's clock and battery, in the colour that reads on the app's background. */}
      <StatusBar barStyle={isDark(theme.color.background) ? "light-content" : "dark-content"} />
      <Signed />
    </SafeAreaProvider>
  );
}

function Signed() {
  const session = useMemo(
    () =>
      hostSession({
        hostUrl: String(Constants.expoConfig?.extra?.hostUrl ?? ""),
        store: secureStore,
        deviceName: Constants.deviceName ?? "Phone",
        random: secureRandom,
      }),
    [],
  );
  const [queryClient] = useState(makeQueryClient);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [tab, setTab] = useState<TabKey>("home");
  const websiteUrl = String(Constants.expoConfig?.extra?.websiteUrl ?? "");

  useEffect(() => {
    session.signedIn().then(setSignedIn);
  }, [session]);

  if (signedIn === null) return null;
  if (!signedIn) return <SignIn session={session} onSignedIn={() => setSignedIn(true)} />;
  return (
    <QueryClientProvider client={queryClient}>
      <SafeAreaView style={styles.app}>
        <View style={styles.body}>
          {tab === "home" ? (
            <Text style={styles.title}>Welcome</Text>
          ) : (
            <AccountTab
              session={session}
              websiteUrl={websiteUrl}
              onSignedOut={() => {
                // Nothing of the account stays in memory for whoever signs in next.
                queryClient.clear();
                setSignedIn(false);
                setTab("home");
              }}
            />
          )}
        </View>
        <View style={styles.tabs}>
          <NativeButton title="Home" onPress={() => setTab("home")} />
          <NativeButton title="Account" onPress={() => setTab("account")} />
        </View>
      </SafeAreaView>
    </QueryClientProvider>
  );
}

type Session = ReturnType<typeof hostSession>;

function SignIn({ session, onSignedIn }: { session: Session; onSignedIn: () => void }) {
  // Copy the native-sign-in block (cos add native-sign-in) for a styled screen; this one is plain.
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  return (
    <SafeAreaView style={styles.app}>
      <View style={styles.body}>
        <Text style={styles.title}>Sign in</Text>
        <SimpleInput label="Email" value={email} onChange={setEmail} />
        {sent ? <SimpleInput label="Code" value={code} onChange={setCode} /> : null}
        <NativeButton
          title={sent ? "Sign in" : "Email me a code"}
          onPress={async () => {
            if (!sent) setSent(await session.requestCode(email));
            else if (await session.signIn(email, code)) onSignedIn();
          }}
        />
      </View>
    </SafeAreaView>
  );
}

function SimpleInput(props: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <TextInput
      accessibilityLabel={props.label}
      placeholder={props.label}
      autoCapitalize="none"
      value={props.value}
      onChangeText={props.onChange}
      style={styles.input}
    />
  );
}

const styles = StyleSheet.create({
  app: { flex: 1, backgroundColor: theme.color.background },
  body: { flex: 1, padding: 16, gap: 12 },
  title: { fontFamily: theme.font.family, fontSize: 24, fontWeight: "600" },
  input: {
    fontFamily: theme.font.family,
    borderWidth: 1,
    borderColor: "#ccc",
    borderRadius: 8,
    padding: 10,
  },
  tabs: { flexDirection: "row", justifyContent: "space-around", paddingBottom: 8 },
});
