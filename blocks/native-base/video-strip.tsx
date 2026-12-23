// An exercise's demo video in a session: a strip that says there is one and plays it in place.
// Until it is pressed it draws no player (nothing loads); pressed, it holds the app's own player
// (`children`), so this part needs no device package. Written by hand from the agreed mock-up
// "Gym members' app in two themes" (ADR 1770).
import { Play } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Icon } from "./icon.tsx";
import { theme } from "./theme.ts";

export function VideoStrip({
  label,
  playing,
  onPlay,
  children,
}: {
  /** What pressing it does, as words: "Watch demo". */
  label: string;
  playing: boolean;
  onPlay: () => void;
  /** The app's player, drawn while playing; it fills the strip. */
  children?: ReactNode;
}) {
  if (playing) return <View style={styles.strip}>{children}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPlay}
      style={[styles.strip, styles.poster]}
    >
      <View style={styles.play}>
        <Icon icon={Play} size={16} tone="onPrimary" />
      </View>
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  strip: {
    alignSelf: "stretch",
    height: 150,
    borderRadius: theme.radius * 1.5,
    borderWidth: 1,
    borderColor: theme.color.border,
    backgroundColor: theme.color.surface,
    overflow: "hidden",
  },
  poster: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 10,
    padding: 12,
  },
  play: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: theme.color.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    flex: 1,
    height: 36,
    lineHeight: 36,
    fontFamily: theme.font.family,
    fontSize: theme.font.small,
    fontWeight: "700",
    color: theme.color.text,
  },
});
