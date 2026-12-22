import type { ReactNode } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { theme } from "./theme.ts";

/** What dims the screen behind a sheet; a tap on it closes the sheet. */
export function Scrim({ onPress }: { onPress: () => void }) {
  return <Pressable accessibilityLabel="Close" style={styles.scrim} onPress={onPress} />;
}

/** The sheet itself: its title and what it holds, on the background with its top corners round. */
export function SheetPanel({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <View style={styles.sheet}>
      {title ? <Text style={styles.title}>{title}</Text> : null}
      {children}
    </View>
  );
}

/** A sheet from the bottom of the screen, closed by its button or a tap outside it. */
export function Sheet({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <Scrim onPress={onClose} />
      <SheetPanel title={title}>{children}</SheetPanel>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: theme.color.scrim },
  sheet: {
    backgroundColor: theme.color.background,
    padding: theme.space.lg,
    borderTopLeftRadius: theme.radius * 2,
    borderTopRightRadius: theme.radius * 2,
    gap: theme.space.md,
  },
  title: {
    fontSize: theme.font.body + 2,
    fontWeight: "600",
    color: theme.color.text,
    fontFamily: theme.font.family,
  },
});
