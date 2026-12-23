import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { theme } from "./theme.ts";

export interface ActionBarProps {
  hasLine?: boolean;
  line?: string;
  actions?: ReactNode;
}

export function ActionBar({ hasLine = false, line, actions }: ActionBarProps) {
  return (
    <View style={styles.root}>
      <View style={styles.hairline} />
      <View style={styles.inner}>
        {hasLine && <Text style={styles.line}>{line}</Text>}
        <View style={styles.actions}>{actions}</View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: "column",
    alignItems: "flex-start",
    backgroundColor: theme.color.background,
  },
  hairline: { height: 1, flexShrink: 0, alignSelf: "stretch", backgroundColor: theme.color.border },
  inner: {
    flexDirection: "column",
    gap: 10,
    paddingHorizontal: theme.space.md,
    paddingVertical: 12,
    alignItems: "flex-start",
    alignSelf: "stretch",
  },
  line: {
    alignSelf: "stretch",
    fontFamily: theme.font.family,
    fontSize: theme.font.small,
    lineHeight: 16,
    color: theme.color.muted,
  },
  actions: {
    flexDirection: "column",
    gap: theme.space.sm,
    alignItems: "stretch",
    alignSelf: "stretch",
  },
});
