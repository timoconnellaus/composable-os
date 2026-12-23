import { Delete } from "lucide-react-native";
import { Pressable, type PressableProps, StyleSheet, Text, View } from "react-native";
import { Icon } from "./icon.tsx";
import { theme } from "./theme.ts";

interface KeyLookProps {
  kind?: "digit" | "delete" | "none";
  rootPress?: Omit<PressableProps, "style" | "children">;
  label?: string;
}

function KeyLook({ kind = "digit", rootPress, label }: KeyLookProps) {
  return (
    <Pressable style={[keyLookStyles.root, kind === "digit" && keyLookStyles.root2]} {...rootPress}>
      {kind === "delete" && <Icon icon={Delete} tone="text" />}
      {kind === "digit" && <Text style={keyLookStyles.label}>{label}</Text>}
    </Pressable>
  );
}

const keyLookStyles = StyleSheet.create({
  root: {
    flexDirection: "row",
    gap: theme.space.sm,
    justifyContent: "center",
    alignItems: "center",
    height: 56,
    borderRadius: 8,
  },
  root2: { backgroundColor: theme.color.surface },
  label: {
    fontFamily: theme.font.family,
    fontSize: theme.font.title,
    lineHeight: 29,
    fontWeight: "500",
    color: theme.color.text,
    textAlign: "center",
  },
});

/** What a key of the keypad sends: a digit, or "delete". */
export type KeypadKey = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "delete";

/**
 * The number a press of `key` leaves, as its digits: a digit is added (a leading 0 replaced, and
 * no more than `maxDigits`), delete takes the last one away, and nothing is "0".
 */
export function keypadNext(value: string, key: KeypadKey, maxDigits = 6): string {
  const digits = /^\d+$/.test(value) ? value.replace(/^0+(?=\d)/, "") : "0";
  if (key === "delete") return digits.length > 1 ? digits.slice(0, -1) : "0";
  if (digits === "0") return key;
  return digits.length >= maxDigits ? digits : digits + key;
}

/**
 * One key of a Keypad: a digit, delete (its icon, with `accessibilityLabel` saying so), or the
 * empty place beside 0.
 */
export function Key({
  kind = "digit",
  label = "",
  accessibilityLabel,
  onPress,
}: {
  kind?: KeyLookProps["kind"];
  /** The digit. */
  label?: string;
  /** What the delete key says to a screen reader. */
  accessibilityLabel?: string;
  onPress?: () => void;
}) {
  if (kind === "none")
    return (
      <KeyLook
        kind="none"
        label=""
        rootPress={{
          disabled: true,
          accessibilityElementsHidden: true,
          importantForAccessibility: "no-hide-descendants",
        }}
      />
    );
  return (
    <KeyLook
      kind={kind}
      label={label}
      rootPress={{
        accessibilityRole: "button",
        accessibilityLabel: accessibilityLabel ?? label,
        "aria-disabled": !onPress,
        disabled: !onPress,
        onPress,
      }}
    />
  );
}

const KEY_ROWS = [
  ["1", "2", "3"],
  ["4", "5", "6"],
  ["7", "8", "9"],
] as const;

/**
 * The keys for typing a count: 1 to 9, then 0 with delete beside it. Each press is sent to
 * `onKey`; `keypadNext` gives the number it leaves. The screen shows the number (a Display).
 */
export function Keypad({
  onKey,
  deleteLabel,
}: {
  onKey?: (key: KeypadKey) => void;
  /** What the delete key says to a screen reader: "Delete". */
  deleteLabel: string;
}) {
  const press = (key: KeypadKey) => (onKey ? () => onKey(key) : undefined);
  return (
    <View style={keypadStyles.root}>
      {KEY_ROWS.map((row) => (
        <View key={row[0]} style={keypadStyles.keys}>
          {row.map((digit) => (
            <View key={digit} style={keypadStyles.cell}>
              <Key label={digit} onPress={press(digit)} />
            </View>
          ))}
        </View>
      ))}
      <View style={keypadStyles.keys}>
        <View style={keypadStyles.cell}>
          <Key kind="none" />
        </View>
        <View style={keypadStyles.cell}>
          <Key label="0" onPress={press("0")} />
        </View>
        <View style={keypadStyles.cell}>
          <Key kind="delete" accessibilityLabel={deleteLabel} onPress={press("delete")} />
        </View>
      </View>
    </View>
  );
}

const keypadStyles = StyleSheet.create({
  root: { gap: 12 },
  keys: { flexDirection: "row", gap: 12, alignItems: "center" },
  cell: { flex: 1, minWidth: 0 },
});
