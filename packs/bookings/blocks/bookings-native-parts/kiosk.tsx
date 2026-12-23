import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";

export interface KioskProps {
  gymName: string;
  screen?: ReactNode;
}

export function Kiosk({ gymName, screen }: KioskProps) {
  return (
    <View style={styles.root}>
      <Text size="title" tone="default" weight="semibold">
        {gymName}
      </Text>
      <View style={styles.screen}>{screen}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: "column",
    gap: 32,
    padding: 48,
    alignItems: "center",
    flex: 1,
    backgroundColor: theme.color.background,
    overflow: "hidden",
  },
  screen: {
    flexDirection: "column",
    gap: 32,
    justifyContent: "center",
    alignItems: "center",
    flex: 1,
    minHeight: 0,
    alignSelf: "stretch",
    overflow: "hidden",
  },
});
