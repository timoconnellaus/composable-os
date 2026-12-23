import type { ComponentProps } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Stepper } from "./stepper.tsx";
import { theme } from "./theme.ts";

export interface QuantityRowProps {
  divider?: boolean;
  title: string;
  hasMark?: boolean;
  mark?: string;
  hasDetail?: boolean;
  detail?: string;
  value: number;
  stepperOnChange: ComponentProps<typeof Stepper>["onChange"];
  stepperLabel: ComponentProps<typeof Stepper>["label"];
}

export function QuantityRow({
  divider = false,
  title,
  hasMark = false,
  mark,
  hasDetail = true,
  detail,
  value,
  stepperOnChange,
  stepperLabel,
}: QuantityRowProps) {
  return (
    <View style={styles.root}>
      {divider && <View style={styles.divider} />}
      <View style={styles.row}>
        <View style={styles.words}>
          <Text style={styles.title}>{title}</Text>
          {hasMark && <Text style={styles.mark}>{mark}</Text>}
          {hasDetail && <Text style={styles.detail}>{detail}</Text>}
        </View>
        <Stepper label={stepperLabel} value={value} onChange={stepperOnChange} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "flex-start" },
  divider: { height: 1, flexShrink: 0, alignSelf: "stretch", backgroundColor: theme.color.border },
  row: {
    flexDirection: "row",
    gap: 12,
    paddingLeft: theme.space.md,
    paddingRight: 12,
    paddingVertical: 10,
    alignItems: "center",
    alignSelf: "stretch",
    minHeight: 64,
  },
  words: { flexDirection: "column", gap: 2, alignItems: "flex-start", flex: 1, minWidth: 0 },
  title: {
    alignSelf: "stretch",
    fontFamily: theme.font.family,
    fontSize: theme.font.body,
    lineHeight: 19,
    fontWeight: "500",
    color: theme.color.text,
  },
  mark: {
    fontFamily: theme.font.family,
    fontSize: theme.font.small,
    lineHeight: 16,
    fontWeight: "600",
    color: theme.color.dangerText,
  },
  detail: {
    alignSelf: "stretch",
    fontFamily: theme.font.family,
    fontSize: theme.font.small,
    lineHeight: 16,
    color: theme.color.muted,
  },
});
