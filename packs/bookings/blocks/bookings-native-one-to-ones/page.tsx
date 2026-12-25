// A page of a one to one: its way back and title, what it holds, what was refused over that, and
// the one press along the foot with the line that goes with it.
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
  problem,
  children,
  footLine,
  foot,
}: {
  back: string;
  onBack: () => void;
  title: string;
  line?: string | null;
  problem?: string | null;
  children?: ReactNode;
  footLine?: string | null;
  /** The button along the foot, or nothing. */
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
