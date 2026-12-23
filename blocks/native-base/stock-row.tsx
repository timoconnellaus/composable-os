import { StyleSheet, Text, View } from "react-native";
import { theme } from "./theme.ts";

export interface StockRowProps {
  level?: "none" | "low" | "mid" | "high" | "full";
  divider?: boolean;
  title: string;
  hasMark?: boolean;
  mark?: string;
  hasDetail?: boolean;
  detail?: string;
  quantity: string;
  hasUnit?: boolean;
  unit?: string;
}

export function StockRow({
  level = "none",
  divider = false,
  title,
  hasMark = false,
  mark,
  hasDetail = true,
  detail,
  quantity,
  hasUnit = false,
  unit,
}: StockRowProps) {
  return (
    <View style={styles.root}>
      {divider && <View style={styles.divider} />}
      <View style={styles.row}>
        <View style={styles.words}>
          <Text style={styles.title}>{title}</Text>
          {hasMark && <Text style={styles.mark}>{mark}</Text>}
          {hasDetail && <Text style={styles.detail}>{detail}</Text>}
          {level !== "none" && (
            <View style={styles.levelWrap}>
              <View style={styles.level}>
                <View
                  style={[
                    styles.has,
                    level === "mid" && styles.has2,
                    level !== "low" && styles.has3,
                    level === "high" && styles.has4,
                    level === "full" && styles.has5,
                  ]}
                />
              </View>
            </View>
          )}
        </View>
        <View style={styles.amount}>
          <Text style={styles.quantity}>{quantity}</Text>
          {hasUnit && <Text style={styles.unit}>{unit}</Text>}
        </View>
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
    paddingHorizontal: theme.space.md,
    paddingVertical: 14,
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
  levelWrap: {
    flexDirection: "column",
    gap: theme.space.sm,
    paddingTop: 6,
    alignItems: "flex-start",
    alignSelf: "stretch",
  },
  level: {
    flexDirection: "row",
    alignItems: "flex-start",
    height: 6,
    flexShrink: 0,
    alignSelf: "stretch",
    backgroundColor: theme.color.border,
    borderRadius: 3,
    overflow: "hidden",
  },
  has: { width: 53, flexShrink: 0, height: 6, backgroundColor: theme.color.dangerText },
  has2: { width: 133 },
  has3: { backgroundColor: theme.color.text },
  has4: { width: 213 },
  has5: { width: 266 },
  amount: { flexDirection: "column", alignItems: "flex-end", minWidth: 44 },
  quantity: {
    fontFamily: theme.font.family,
    fontSize: 28,
    lineHeight: 34,
    fontWeight: "600",
    letterSpacing: -0.28,
    fontVariant: ["tabular-nums"],
    color: theme.color.text,
    textAlign: "right",
  },
  unit: {
    fontFamily: theme.font.family,
    fontSize: theme.font.small,
    lineHeight: 16,
    color: theme.color.muted,
    textAlign: "right",
  },
});
