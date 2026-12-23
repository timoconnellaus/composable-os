import { Pressable, type PressableProps, StyleSheet, Text, View } from "react-native";
import { theme } from "./theme.ts";

interface CountRowLookProps {
  state?: "waiting" | "counted";
  rootPress?: Omit<PressableProps, "style" | "children">;
  divider?: boolean;
  title: string;
  hasDetail?: boolean;
  detail?: string;
  count?: string;
}

function CountRowLook({
  state = "waiting",
  rootPress,
  divider = false,
  title,
  hasDetail = true,
  detail,
  count,
}: CountRowLookProps) {
  return (
    <Pressable style={styles.root} {...rootPress}>
      {divider && <View style={styles.divider} />}
      <View style={styles.row}>
        <View style={styles.words}>
          <Text style={styles.title}>{title}</Text>
          {hasDetail && <Text style={styles.detail}>{detail}</Text>}
        </View>
        <View style={[styles.box, state === "counted" && styles.box2]}>
          {state === "counted" && <Text style={styles.count}>{count}</Text>}
        </View>
      </View>
    </Pressable>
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
  detail: {
    alignSelf: "stretch",
    fontFamily: theme.font.family,
    fontSize: theme.font.small,
    lineHeight: 16,
    color: theme.color.muted,
  },
  box: {
    flexDirection: "row",
    gap: theme.space.sm,
    justifyContent: "center",
    alignItems: "center",
    width: 72,
    flexShrink: 0,
    height: 44,
    backgroundColor: theme.color.background,
    borderWidth: 2,
    borderColor: theme.color.muted,
    borderRadius: 8,
  },
  box2: { borderWidth: 1, borderColor: theme.color.border },
  count: {
    fontFamily: theme.font.family,
    fontSize: 20,
    lineHeight: 24,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
    color: theme.color.text,
  },
});

/**
 * A part to count: its name, and a box that is empty until it is counted and then holds the
 * count. The whole row is the press, which opens the count (a keypad).
 */
export function CountRow({
  onPress,
  count = "",
  ...look
}: Omit<CountRowLookProps, "rootPress" | "count"> & {
  /** The number counted, drawn when `state` is "counted". */
  count?: string;
  onPress?: () => void;
}) {
  return (
    <CountRowLook
      {...look}
      count={count}
      rootPress={{
        accessibilityRole: "button",
        "aria-disabled": !onPress,
        disabled: !onPress,
        onPress,
      }}
    />
  );
}
