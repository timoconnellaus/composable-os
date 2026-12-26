// Get in, for a customer's phone app (stage 169, ADR 2291): the small button across from a tab's
// title (the shell's `headerRight`), which opens the door code or says why the door won't open yet.
// Agreed drawing: .kim/mockups/gym/getting-in/index.html, screen 1.
//
// The host says whether there is a button at all: none where staff let people in, and none for
// someone with nothing to come in for.
import { KeyRound } from "lucide-react-native";
import type { ComponentProps, ReactNode } from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import { Icon } from "../native-base/icon.tsx";
import { theme } from "../native-base/theme.ts";
import { GetInScreen } from "./get-in-screen.tsx";

export function GetInButton({
  show,
  ...screen
}: {
  /** Opens a screen over the tab (the shell's `show`). */
  show: (draw: (onBack: () => void) => ReactNode) => void;
} & Omit<ComponentProps<typeof GetInScreen>, "onBack">) {
  const { data } = screen.door.useGetIn(screen.location ?? undefined);
  if (!data?.button) return null;
  return (
    <Pressable
      accessibilityRole="button"
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      onPress={() => show((onBack) => <GetInScreen {...screen} onBack={onBack} />)}
    >
      <Icon icon={KeyRound} size={16} />
      <Text style={styles.label}>Get in</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: theme.target,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: theme.target / 2,
    borderWidth: 1,
    borderColor: theme.color.buttonBorder,
    backgroundColor: theme.color.surface,
  },
  pressed: { opacity: 0.7 },
  label: {
    fontSize: theme.font.small,
    fontWeight: "600",
    color: theme.color.text,
    fontFamily: theme.font.family,
  },
});
