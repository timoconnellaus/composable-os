import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Button } from "./button.tsx";
import { theme } from "./theme.ts";

/**
 * What an empty list says when there is a next step to offer: an icon, a title, an optional line
 * and one action, centred (the web's EmptyState, `packages/ui`). A list with no next step says a
 * single line through `List` instead ("Nothing needs your attention.").
 */
export function EmptyState({
  icon,
  title,
  line,
  action,
}: {
  /** A symbol drawn in a quiet tile above the title ("◎"), or an icon element of the block's. */
  icon?: ReactNode;
  /** What is not there: "You have no subscription". */
  title: string;
  line?: string | null;
  /** What to do about it. */
  action?: { label: string; onPress: () => void } | null;
}) {
  return (
    <View testID="empty-state" style={styles.empty}>
      {icon ? (
        <View style={styles.icon} accessibilityElementsHidden importantForAccessibility="no">
          {typeof icon === "string" ? <Text style={styles.glyph}>{icon}</Text> : icon}
        </View>
      ) : null}
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      {line ? <Text style={styles.line}>{line}</Text> : null}
      {action ? (
        <View style={styles.action}>
          <Button label={action.label} onPress={action.onPress} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: {
    alignItems: "center",
    paddingVertical: theme.space.lg * 2,
    paddingHorizontal: theme.space.lg,
  },
  icon: {
    width: 48,
    height: 48,
    borderRadius: theme.radius * 1.5,
    backgroundColor: theme.color.surface,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: theme.space.sm + 6,
  },
  glyph: { fontSize: 22, color: theme.color.text, fontFamily: theme.font.family },
  title: {
    fontSize: theme.font.body + 1,
    fontWeight: "600",
    color: theme.color.text,
    fontFamily: theme.font.family,
    textAlign: "center",
  },
  line: {
    fontSize: theme.font.body - 1,
    lineHeight: 21,
    color: theme.color.muted,
    fontFamily: theme.font.family,
    textAlign: "center",
    marginTop: theme.space.xs + 2,
  },
  action: { marginTop: theme.space.md + 2 },
});
