import { t } from "@composable-os/pack-bookings/messages";
import type { ComponentProps, ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { TabBar } from "../native-base/tab-bar.tsx";
import { theme } from "../native-base/theme.ts";

export interface GymMemberAppProps {
  gym: string;
  screen?: ReactNode;
  tabBarOnChange: ComponentProps<typeof TabBar>["onChange"];
  tabBarCurrent: ComponentProps<typeof TabBar>["current"];
}

export function GymMemberApp({ gym, screen, tabBarOnChange, tabBarCurrent }: GymMemberAppProps) {
  return (
    <View style={styles.root}>
      {/* The phone draws its own status bar. */}
      <View style={styles.brand}>
        <Text style={styles.gym}>{gym}</Text>
      </View>
      <View style={styles.screen}>{screen}</View>
      <TabBar
        tabs={[
          { key: "classes", label: t("gym.app.tab.classes") },
          { key: "bookings", label: t("gym.app.tab.bookings") },
          { key: "training", label: t("gym.app.tab.training") },
          { key: "account", label: t("gym.app.tab.account") },
        ]}
        current={tabBarCurrent}
        onChange={tabBarOnChange}
      />
      {/* The phone draws its own home indicator. */}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: "column",
    alignItems: "flex-start",
    flex: 1,
    backgroundColor: theme.color.background,
    overflow: "hidden",
  },
  brand: {
    flexDirection: "row",
    paddingHorizontal: theme.space.md,
    paddingVertical: 12,
    alignItems: "flex-start",
    alignSelf: "stretch",
    backgroundColor: theme.color.primary,
    overflow: "hidden",
  },
  gym: {
    fontFamily: theme.font.family,
    fontSize: 20,
    lineHeight: 24,
    fontWeight: "800",
    textTransform: theme.font.headingCase,
    color: theme.color.onPrimary,
  },
  screen: {
    flexDirection: "column",
    alignItems: "stretch",
    flex: 1,
    minHeight: 0,
    alignSelf: "stretch",
    overflow: "hidden",
  },
});
