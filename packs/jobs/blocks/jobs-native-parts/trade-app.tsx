import type { ComponentProps, ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { TabBar } from "../native-base/tab-bar.tsx";
import { theme } from "../native-base/theme.ts";
import { tradeAppTabs } from "./trade-app-tabs.tsx";

export interface TradeAppProps {
  tabs?: "crew" | "store";
  screen?: ReactNode;
  tabBarOnChange: ComponentProps<typeof TabBar>["onChange"];
  tabBarCurrent: ComponentProps<typeof TabBar>["current"];
}

export function TradeApp({ tabs = "crew", screen, tabBarOnChange, tabBarCurrent }: TradeAppProps) {
  return (
    <View style={styles.root}>
      {/* The phone draws its own status bar. */}
      <View style={styles.screen}>{screen}</View>
      {tabs === "crew" ? (
        <TabBar tabs={tradeAppTabs.crew} current={tabBarCurrent} onChange={tabBarOnChange} />
      ) : (
        <TabBar tabs={tradeAppTabs.store} current={tabBarCurrent} onChange={tabBarOnChange} />
      )}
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
  screen: {
    flexDirection: "column",
    alignItems: "stretch",
    flex: 1,
    minHeight: 0,
    alignSelf: "stretch",
    overflow: "hidden",
  },
});
