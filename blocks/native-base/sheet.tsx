import { type ReactNode, useContext, useEffect, useRef } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useOpening } from "./motion.ts";
import { theme } from "./theme.ts";
import { SheetFoot } from "./whole-screen.ts";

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

/**
 * A sheet from the bottom of the screen, closed by its button, a tap outside it or Android's
 * back, which puts the keyboard away first when it is up. The keyboard pushes the sheet up, so a field in it and the buttons under the field stay in view;
 * on a short screen what it holds scrolls. Closing it is not saving: the screen that opens it
 * keeps what was typed (its own state), so opening it again shows the words still there.
 */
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
  // Android's back with the keyboard up puts the keyboard away, as it does on any screen; the
  // next one closes the sheet.
  const typing = useRef(false);
  const foot = useContext(SheetFoot);
  const opening = useOpening("slide");
  useEffect(() => {
    // Only while it is open: a keyboard up for a field on the screen behind is not the sheet's.
    if (!open) return;
    typing.current = Keyboard.isVisible();
    const shown = Keyboard.addListener("keyboardDidShow", () => {
      typing.current = true;
    });
    const hidden = Keyboard.addListener("keyboardDidHide", () => {
      typing.current = false;
    });
    return () => {
      shown.remove();
      hidden.remove();
      typing.current = false;
    };
  }, [open]);
  const back = () => {
    if (typing.current) {
      // Said once: were the keyboard's going never heard, the next back still closes the sheet.
      typing.current = false;
      Keyboard.dismiss();
    } else onClose();
  };
  return (
    <Modal visible={open} transparent animationType={opening} onRequestClose={back}>
      <KeyboardAvoidingView behavior="padding" style={styles.over}>
        <Scrim onPress={onClose} />
        <View style={styles.hold}>
          <ScrollView bounces={false} keyboardShouldPersistTaps="handled">
            <SheetPanel title={title}>{children}</SheetPanel>
            {foot > 0 ? <View style={[styles.foot, { height: foot }]} /> : null}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  over: { flex: 1 },
  foot: { backgroundColor: theme.color.background },
  // At least a strip of the screen behind stays, to press to close.
  scrim: { flex: 1, minHeight: theme.target, backgroundColor: theme.color.scrim },
  // The sheet is as tall as what it holds, and no taller than the room above the keyboard.
  hold: { flexShrink: 1, backgroundColor: theme.color.scrim },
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
