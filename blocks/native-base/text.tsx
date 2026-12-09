import type { ComponentProps } from "react";
import { Text as NativeText, StyleSheet } from "react-native";
import { theme } from "./theme.ts";

/**
 * Text in the theme's colour. React Native draws a bare <Text> black, unreadable on a dark theme,
 * so blocks write their text with this one: `muted` for what is said quietly (loading, a detail),
 * `danger` for what went wrong. `size` is one of the theme's four (a screen's title, a heading, the
 * body, a small detail), `weight="semibold"` for what is said firmly, and `fit="hug"` keeps the
 * text as wide as its words where its column would stretch it. A style given still wins.
 */
export function Text({
  tone,
  size,
  weight,
  fit,
  style,
  ...props
}: ComponentProps<typeof NativeText> & {
  tone?: "muted" | "danger" | undefined;
  size?: "title" | "heading" | "body" | "small" | undefined;
  weight?: "semibold" | undefined;
  fit?: "hug" | undefined;
}) {
  const toned = tone === "muted" ? styles.muted : tone === "danger" ? styles.danger : null;
  return (
    <NativeText
      style={[
        styles.text,
        toned,
        size ? styles[size] : null,
        weight === "semibold" ? styles.semibold : null,
        fit === "hug" ? styles.hug : null,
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
  title: { fontSize: theme.font.title },
  heading: { fontSize: theme.font.heading },
  body: { fontSize: theme.font.body },
  small: { fontSize: theme.font.small },
  semibold: { fontWeight: "600" },
  hug: { alignSelf: "flex-start" },
});
