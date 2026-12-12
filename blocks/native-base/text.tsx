import type { ComponentProps } from "react";
import { Text as NativeText, StyleSheet } from "react-native";
import { theme } from "./theme.ts";

/**
 * Text in the theme's colour. React Native draws a bare <Text> black, unreadable on a dark theme,
 * so blocks write their text with this one: `muted` for what is said quietly (loading, a detail),
 * `danger` for what went wrong. `size` and `weight` are the design's Native / Text: a title, a
 * heading, body or small words, regular or semibold; with no size the text keeps the phone's own.
 * A style given still wins.
 */
export function Text({
  tone,
  size,
  weight,
  style,
  ...props
}: ComponentProps<typeof NativeText> & {
  tone?: "default" | "muted" | "danger" | undefined;
  size?: "title" | "heading" | "body" | "small" | undefined;
  weight?: "regular" | "semibold" | undefined;
}) {
  const toned = tone === "muted" ? styles.muted : tone === "danger" ? styles.danger : null;
  return (
    <NativeText
      style={[
        styles.text,
        toned,
        size ? sizes[size] : null,
        weight === "semibold" ? styles.semibold : null,
        style,
      ]}
      {...props}
    />
  );
}

const styles = StyleSheet.create({
  text: { color: theme.color.text, fontFamily: theme.font.family },
  muted: { color: theme.color.muted, fontFamily: theme.font.family },
  danger: { color: theme.color.dangerText, fontFamily: theme.font.family },
  semibold: { fontWeight: "600" },
});

// Each size with Inter's line height (1.21 of the size), as the designs draw it.
const sizes = StyleSheet.create({
  title: { fontSize: theme.font.title, lineHeight: Math.round(theme.font.title * 1.21) },
  heading: { fontSize: theme.font.heading, lineHeight: Math.round(theme.font.heading * 1.21) },
  body: { fontSize: theme.font.body, lineHeight: Math.round(theme.font.body * 1.21) },
  small: { fontSize: theme.font.small, lineHeight: Math.round(theme.font.small * 1.21) },
});
