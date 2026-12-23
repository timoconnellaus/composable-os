import { Check, Minus } from "lucide-react-native";
import { Pressable, type PressableProps, StyleSheet, Text, View } from "react-native";
import { Icon } from "./icon.tsx";
import { theme } from "./theme.ts";

interface CheckRowLookProps {
  state?: "waiting" | "checked" | "problem";
  rootPress?: Omit<PressableProps, "style" | "children">;
  divider?: boolean;
  quantity: string;
  title: string;
  hasDetail?: boolean;
  detail?: string;
  mark?: string;
}

function CheckRowLook({
  state = "waiting",
  rootPress,
  divider = false,
  quantity,
  title,
  hasDetail = true,
  detail,
  mark,
}: CheckRowLookProps) {
  return (
    <Pressable style={styles.root} {...rootPress}>
      {divider && <View style={styles.divider} />}
      <View style={styles.row}>
        <View style={styles.amount}>
          <Text style={styles.quantity}>{quantity}</Text>
        </View>
        <View style={styles.words}>
          <Text style={styles.title}>{title}</Text>
          {state === "problem" && <Text style={styles.mark}>{mark}</Text>}
          {hasDetail && <Text style={styles.detail}>{detail}</Text>}
        </View>
        <View
          style={[
            styles.tick,
            state !== "checked" && styles.tick2,
            state === "waiting" && styles.tick3,
            state === "checked" && styles.tick4,
            state === "problem" && styles.tick5,
          ]}
        >
          {state !== "waiting" &&
            (state === "checked" ? (
              <Icon icon={Check} tone="onPrimary" />
            ) : (
              <Icon icon={Minus} tone="danger" />
            ))}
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
  amount: {
    flexDirection: "row",
    gap: theme.space.sm,
    alignItems: "center",
    width: 44,
    flexShrink: 0,
  },
  quantity: {
    fontFamily: theme.font.family,
    fontSize: theme.font.title,
    lineHeight: 29,
    fontWeight: "600",
    letterSpacing: -0.24,
    fontVariant: ["tabular-nums"],
    color: theme.color.text,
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
    alignSelf: "stretch",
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
  tick: {
    flexDirection: "row",
    gap: theme.space.sm,
    justifyContent: "center",
    alignItems: "center",
    width: 44,
    flexShrink: 0,
    height: 44,
    backgroundColor: theme.color.background,
    borderRadius: 8,
  },
  tick2: { borderWidth: 2 },
  tick3: { borderColor: theme.color.muted },
  tick4: { backgroundColor: theme.color.primary },
  tick5: { borderColor: theme.color.dangerText },
});

/**
 * A line of a delivery to check off: how many, what, and a box that is empty while it waits,
 * ticked once it is checked, and marked when it is short (`mark` says how: "18 arrived, 2
 * short"). The whole row is the press. A screen reader hears a checkbox: ticked, not ticked, or
 * partly, for a problem.
 */
export function CheckRow({
  onPress,
  mark = "",
  ...look
}: Omit<CheckRowLookProps, "rootPress" | "mark"> & {
  /** What is wrong, drawn when `state` is "problem". */
  mark?: string;
  onPress?: () => void;
}) {
  const checked = look.state === "checked" ? true : look.state === "problem" ? "mixed" : false;
  return (
    <CheckRowLook
      {...look}
      mark={mark}
      rootPress={{
        accessibilityRole: "checkbox",
        "aria-checked": checked,
        "aria-disabled": !onPress,
        disabled: !onPress,
        onPress,
      }}
    />
  );
}
