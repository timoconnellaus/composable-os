import { StyleSheet, Text, View } from "react-native";
import { theme } from "./theme.ts";

export interface GroupHeadingProps {
  tone?: "default" | "attention";
  label: string;
  hasCount?: boolean;
  count?: string;
}

export function GroupHeading({
  tone = "default",
  label,
  hasCount = true,
  count,
}: GroupHeadingProps) {
  return (
    <View style={styles.root}>
      <Text style={[styles.label, tone === "attention" && styles.label2]}>{label}</Text>
      {hasCount && <Text style={styles.count}>{count}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: "row",
    gap: theme.space.sm,
    paddingTop: theme.space.sm,
    alignItems: "baseline",
  },
  label: {
    fontFamily: theme.font.headingFamily,
    fontSize: theme.font.sectionHead,
    lineHeight: Math.round(theme.font.sectionHead * 1.21),
    fontWeight: theme.font.headingWeight,
    textTransform: theme.font.headingCase,
    color: theme.color.text,
  },
  label2: { color: theme.color.dangerText },
  count: {
    fontFamily: theme.font.family,
    fontSize: theme.font.body,
    lineHeight: 19,
    color: theme.color.muted,
  },
});
