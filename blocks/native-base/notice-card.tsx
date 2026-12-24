import { StyleSheet, Text, View } from "react-native";
import { theme } from "./theme.ts";

/**
 * What a person must know before anything else on the screen, and what follows from it: "This class
 * is now full", "Your agreements are saved." Edged in the brand's colour. For one line, or what
 * went wrong, use Banner.
 */
export function NoticeCard({ title, line }: { title: string; line?: string | null }) {
  return (
    <View style={styles.card} accessibilityLiveRegion="polite">
      <Text style={styles.title}>{title}</Text>
      {line ? <Text style={styles.line}>{line}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: theme.space.xs,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.color.primary,
    borderRadius: theme.radius,
    backgroundColor: theme.color.surface,
  },
  title: {
    fontSize: theme.font.body,
    fontWeight: "600",
    color: theme.color.text,
    fontFamily: theme.font.family,
  },
  line: {
    fontSize: theme.font.small,
    lineHeight: 18,
    color: theme.color.muted,
    fontFamily: theme.font.family,
  },
});
