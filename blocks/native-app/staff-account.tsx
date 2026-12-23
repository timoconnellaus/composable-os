// The Account tab of a staff app (the crew app's click-through, agreed 2026-12-23): who is signed
// in, the business, the product's own rows (the crew app's "Directions open in"), and Sign out.
// A customer's app has its own account shell (native-account).
import type { ReactNode } from "react";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Button } from "../native-base/button.tsx";
import { Fact } from "../native-base/fact.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";

export function StaffAccount({
  name,
  email,
  business,
  children,
  onSignOut,
}: {
  name?: string | null;
  email?: string | null;
  business?: string | null;
  /** The product's own rows, under the account's. */
  children?: ReactNode;
  onSignOut: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <View style={styles.screen}>
      <Text size="title" weight="semibold" accessibilityRole="header">
        Account
      </Text>
      <View>
        {name ? <Fact label="Name" value={name} divider /> : null}
        {email ? <Fact label="Email" value={email} divider /> : null}
        {business ? <Fact label="Business" value={business} divider /> : null}
        {children}
      </View>
      <Button
        label="Sign out"
        quiet
        busy={busy}
        onPress={() => {
          setBusy(true);
          void onSignOut().finally(() => setBusy(false));
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { gap: theme.space.md, flexGrow: 1 },
});
