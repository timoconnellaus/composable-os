import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { theme } from "../native-base/theme.ts";

export interface PhotoTileProps {
  content?: ReactNode;
}

export function PhotoTile({ content }: PhotoTileProps) {
  return (
    <View style={styles.root}>
      <View style={styles.content}>{content}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "flex-start", overflow: "hidden" },
  content: {
    flexDirection: "column",
    gap: theme.space.sm,
    alignItems: "stretch",
    alignSelf: "stretch",
    overflow: "hidden",
  },
});
