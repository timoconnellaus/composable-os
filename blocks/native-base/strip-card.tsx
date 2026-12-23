import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { theme } from "./theme.ts";

export interface StripCardProps {
  content?: ReactNode;
}

export function StripCard({ content }: StripCardProps) {
  return (
    <View style={styles.root}>
      <View style={styles.content}>{content}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: "column",
    paddingHorizontal: 14,
    paddingTop: 6,
    paddingBottom: theme.space.sm,
    alignItems: "flex-start",
    backgroundColor: theme.color.background,
    borderRadius: 14,
    boxShadow: theme.shadow.card,
    overflow: "hidden",
  },
  content: { flexDirection: "column", alignItems: "stretch", alignSelf: "stretch", minHeight: 40 },
});
