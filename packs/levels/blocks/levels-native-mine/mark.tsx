// A level's belt with its stripes, or a round mark, in its colour. Its name always stands beside it.
import { StyleSheet, View } from "react-native";
import { theme } from "../native-base/theme.ts";

export function Mark({
  paint,
  stripes,
  look,
  wide = false,
}: {
  paint: string;
  stripes: number;
  look: "belt" | "mark";
  /** A belt as a certificate has it. */
  wide?: boolean;
}) {
  return (
    <View
      style={[
        look === "belt" ? styles.belt : styles.mark,
        wide && look === "belt" ? styles.wide : null,
        { backgroundColor: paint },
      ]}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      {look === "belt"
        ? ["one", "two", "three", "four"]
            .slice(0, stripes)
            .map((stripe) => <View key={stripe} style={styles.stripe} />)
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  belt: {
    width: 54,
    height: 14,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: theme.color.border,
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 2,
    paddingRight: 4,
  },
  wide: { width: 160, height: 16 },
  mark: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.color.border,
  },
  stripe: { width: 3, backgroundColor: theme.color.background },
});
