// A tick on the brand's colour, at the head of a screen that says something is done (a session
// finished). Written by hand from the agreed mock-up "Gym members' app in two themes" (ADR 1770).
import { Check } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { Icon } from "./icon.tsx";
import { theme } from "./theme.ts";

/** The words beside it say what is done, so a screen reader passes over the mark. */
export function DoneMark() {
  return (
    <View accessible={false} importantForAccessibility="no" style={styles.mark}>
      <Icon icon={Check} size={34} tone="onPrimary" />
    </View>
  );
}

const styles = StyleSheet.create({
  mark: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: theme.color.primary,
    alignItems: "center",
    justifyContent: "center",
  },
});
