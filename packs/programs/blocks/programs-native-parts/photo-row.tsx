// The parts of a member's progress photos in the app: a row of photos (this file) and one photo's
// tile.
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { theme } from "../native-base/theme.ts";

export interface PhotoRowProps {
  content?: ReactNode;
}

export function PhotoRow({ content }: PhotoRowProps) {
  return (
    <View style={styles.root}>
      <View style={styles.content}>{content}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "row", alignItems: "flex-start", overflow: "hidden" },
  content: {
    flexDirection: "row",
    gap: theme.space.md,
    alignItems: "stretch",
    flex: 1,
    minWidth: 0,
    overflow: "hidden",
  },
});
