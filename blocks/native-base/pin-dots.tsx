import { StyleSheet, View } from "react-native";
import { theme } from "./theme.ts";

export interface PinDotsProps {
  entered?: "0" | "2" | "4" | "1" | "3";
}

export function PinDots({ entered = "0" }: PinDotsProps) {
  return (
    <View style={styles.root}>
      <View style={[styles.dot, entered === "0" && styles.dot2, entered !== "0" && styles.dot3]} />
      <View
        style={[
          styles.dot4,
          (entered === "0" || entered === "1") && styles.dot42,
          (entered === "2" || entered === "4" || entered === "3") && styles.dot43,
        ]}
      />
      <View
        style={[
          styles.dot5,
          (entered === "0" || entered === "2" || entered === "1") && styles.dot52,
          (entered === "4" || entered === "3") && styles.dot53,
        ]}
      />
      <View
        style={[
          styles.dot6,
          (entered === "0" || entered === "2" || entered === "1") && styles.dot62,
          (entered === "4" || entered === "3") && styles.dot63,
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: "row",
    gap: theme.space.md,
    justifyContent: "center",
    alignItems: "flex-start",
    overflow: "hidden",
  },
  dot: { width: 16, flexShrink: 0, height: 16, borderRadius: 9999 },
  dot2: { borderWidth: 1.5, borderColor: theme.color.muted },
  dot3: { backgroundColor: theme.color.text },
  dot4: { width: 16, flexShrink: 0, height: 16, borderRadius: 9999 },
  dot42: { borderWidth: 1.5, borderColor: theme.color.muted },
  dot43: { backgroundColor: theme.color.text },
  dot5: { width: 16, flexShrink: 0, height: 16, borderRadius: 9999 },
  dot52: { borderWidth: 1.5, borderColor: theme.color.muted },
  dot53: { backgroundColor: theme.color.text },
  dot6: { width: 16, flexShrink: 0, height: 16, borderRadius: 9999 },
  dot62: { borderWidth: 1.5, borderColor: theme.color.muted },
  dot63: { backgroundColor: theme.color.text },
});
