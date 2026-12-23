import { StyleSheet, Text, View } from "react-native";
import { theme } from "./theme.ts";

export interface DisplayProps {
  size?: "40" | "64";
  text: string;
}

export function Display({ size = "40", text }: DisplayProps) {
  return (
    <View style={styles.root}>
      <Text style={[styles.text, size === "64" && styles.text2]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "flex-start", overflow: "hidden" },
  text: {
    alignSelf: "stretch",
    fontFamily: theme.font.headingFamily,
    fontSize: 40,
    lineHeight: 48,
    fontWeight: theme.font.headingWeight,
    textTransform: theme.font.headingCase,
    color: theme.color.text,
    textAlign: "center",
  },
  text2: { fontSize: 64, lineHeight: 77 },
});
