// A page of the shop in the app: its way back and title, what was refused, what it holds, and the
// button along the foot with the line that goes with it.
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { ActionBar } from "../native-base/action-bar.tsx";
import { BackHeader } from "../native-base/back-header.tsx";
import { Banner } from "../native-base/notice.tsx";
import { Screen } from "../native-base/screen.tsx";
import { useWholeScreen } from "../native-base/whole-screen.ts";

export function Page({
  back,
  onBack,
  title,
  line,
  said,
  problem,
  children,
  footLine,
  foot,
}: {
  back: string;
  onBack: () => void;
  title: string;
  line?: string | null;
  /** What was just done. */
  said?: string | null;
  problem?: string | null;
  children?: ReactNode;
  footLine?: string | null;
  foot?: ReactNode;
}) {
  useWholeScreen();
  return (
    <View style={styles.root}>
      <View style={styles.page}>
        <Screen>
          <BackHeader back={back} onBack={onBack} title={title} line={line ?? null} />
          {problem ? (
            <View accessibilityRole="alert" accessibilityLiveRegion="polite">
              <Banner tone="attention" message={problem} />
            </View>
          ) : null}
          {said ? (
            <View accessibilityLiveRegion="polite">
              <Banner message={said} />
            </View>
          ) : null}
          {children}
        </Screen>
      </View>
      {foot ? (
        <ActionBar
          hasLine={Boolean(footLine)}
          {...(footLine ? { line: footLine } : {})}
          actions={foot}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
  page: { flex: 1, minHeight: 0 },
});
