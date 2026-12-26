// A page of the family screens, for the mobile app: its way back, what went wrong, and its buttons
// at the bottom. One with buttons is a step to finish, so it has the whole phone.
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { ActionBar } from "../native-base/action-bar.tsx";
import { BackHeader } from "../native-base/back-header.tsx";
import { Banner } from "../native-base/notice.tsx";
import { Screen } from "../native-base/screen.tsx";
import { theme } from "../native-base/theme.ts";
import { useWholeScreen } from "../native-base/whole-screen.ts";

function Whole() {
  useWholeScreen();
  return null;
}

/** A page with its way back, what went wrong, and its buttons at the bottom. */
export function Page({
  back,
  onBack,
  title,
  line,
  problem,
  actions,
  children,
}: {
  back: string;
  onBack: () => void;
  title: string;
  line?: string | null;
  problem?: string | null;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <View style={styles.root}>
      {actions ? <Whole /> : null}
      <View style={styles.page}>
        <Screen>
          <BackHeader back={back} onBack={onBack} title={title} line={line ?? null} />
          {problem ? (
            <View accessibilityRole="alert" accessibilityLiveRegion="assertive">
              <Banner tone="attention" message={problem} />
            </View>
          ) : null}
          {children}
        </Screen>
      </View>
      {actions ? <ActionBar actions={actions} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, overflow: "hidden", backgroundColor: theme.color.background },
  page: { flex: 1, minHeight: 0 },
});
