import { ChevronLeft } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Icon } from "./icon.tsx";
import { theme } from "./theme.ts";
import { useBack } from "./use-back.ts";

/**
 * The top of a screen opened from another: the way back, named for where it goes ("Van stock"),
 * then the title, an optional line that says which one this is, and one optional action across
 * from the way back. `over` is a few words over the title: where this is in a run of screens
 * ("1 of 2"). Put it first in a `Screen` that has no title of its own. Android's back does
 * what the way back does.
 */
export function BackHeader({
  back,
  onBack,
  title,
  over,
  line,
  action,
  beside,
  picture,
}: {
  /** Where the way back goes: the screen before this one. */
  back: string;
  onBack: () => void;
  title: string;
  over?: string | null;
  line?: string | null;
  action?: { label: string; onPress: () => void } | null;
  /** One control beside the title (the map button by a visit's address). */
  beside?: ReactNode;
  /** A wide picture of the thing, between the way back and the title (an event's). */
  picture?: ReactNode;
}) {
  useBack(onBack);
  return (
    <View style={styles.header}>
      <View style={styles.top}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Back to ${back}`}
          hitSlop={{ left: theme.space.sm, right: theme.space.sm }}
          onPress={onBack}
          style={styles.back}
        >
          <Icon icon={ChevronLeft} size={24} />
          <Text style={styles.backLabel} numberOfLines={1}>
            {back}
          </Text>
        </Pressable>
        {action ? (
          <Pressable
            accessibilityRole="button"
            hitSlop={{ left: theme.space.sm, right: theme.space.sm }}
            onPress={action.onPress}
            style={styles.action}
          >
            <Text style={styles.actionLabel}>{action.label}</Text>
          </Pressable>
        ) : null}
      </View>
      {picture ? <View style={styles.picture}>{picture}</View> : null}
      {over ? <Text style={styles.over}>{over}</Text> : null}
      {beside ? (
        <View style={styles.titled}>
          <Text
            style={[styles.title, styles.grows]}
            maxFontSizeMultiplier={TITLE_GROWS}
            accessibilityRole="header"
          >
            {title}
          </Text>
          {beside}
        </View>
      ) : (
        <Text style={styles.title} maxFontSizeMultiplier={TITLE_GROWS} accessibilityRole="header">
          {title}
        </Text>
      )}
      {line ? <Text style={styles.line}>{line}</Text> : null}
    </View>
  );
}

/** A title is large already: it grows less than the words, so a long one still fits a small phone. */
const TITLE_GROWS = 1.4;

const styles = StyleSheet.create({
  header: { gap: theme.space.xs },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  // 16 by 9, rounded, with room before the title as the drawing has it.
  picture: {
    aspectRatio: 16 / 9,
    borderRadius: theme.radius,
    overflow: "hidden",
    marginTop: theme.space.xs,
    marginBottom: 12,
  },
  titled: { flexDirection: "row", alignItems: "flex-start", gap: theme.space.sm },
  grows: { flex: 1 },
  back: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 44,
    paddingRight: theme.space.sm,
    flexShrink: 1,
  },
  backLabel: { fontSize: theme.font.body, color: theme.color.text, fontFamily: theme.font.family },
  action: { minHeight: 44, justifyContent: "center", paddingLeft: theme.space.sm },
  actionLabel: {
    fontSize: theme.font.body,
    fontWeight: "600",
    // The brand's colour for words: a lime main colour cannot be read on white.
    color: theme.color.primaryText,
    fontFamily: theme.font.family,
  },
  // The brand's heading face, weight and case, as a screen's title (the design binds it to them).
  title: {
    fontSize: theme.font.title,
    fontWeight: theme.font.headingWeight,
    textTransform: theme.font.headingCase,
    color: theme.color.text,
    fontFamily: theme.font.headingFamily,
  },
  over: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1,
    textTransform: "uppercase",
    color: theme.color.muted,
    fontFamily: theme.font.family,
  },
  line: { fontSize: theme.font.body, color: theme.color.muted, fontFamily: theme.font.family },
});
