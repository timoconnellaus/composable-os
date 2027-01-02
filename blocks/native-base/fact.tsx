import { Check } from "lucide-react-native";
import {
  Pressable,
  type PressableProps,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { Icon } from "./icon.tsx";
import { theme } from "./theme.ts";

interface FactLookProps {
  pressable?: boolean;
  rootPress?: Omit<PressableProps, "style" | "children">;
  divider?: boolean;
  label: string;
  value: string;
  /** A tick before the value: what it says is done ("Agreed"). */
  tick?: boolean;
}

function FactLook({
  pressable = false,
  rootPress,
  divider = false,
  label,
  value,
  tick = false,
}: FactLookProps) {
  // With the phone's text large there is no room for the two beside each other: the value goes under.
  const under = useWindowDimensions().fontScale > 1.4;
  return (
    <Pressable style={factLookStyles.root} {...rootPress}>
      {divider && <View style={factLookStyles.divider} />}
      <View style={[factLookStyles.row, under && factLookStyles.stacked]}>
        <Text style={factLookStyles.label}>{label}</Text>
        {tick ? (
          <View style={factLookStyles.ticked}>
            <Icon icon={Check} size={18} />
            <Text style={factLookStyles.value}>{value}</Text>
          </View>
        ) : (
          <Text
            style={[
              factLookStyles.value,
              under ? factLookStyles.valueUnder : factLookStyles.fills,
              pressable && factLookStyles.value2,
            ]}
          >
            {value}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

const factLookStyles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "flex-start" },
  divider: { height: 1, flexShrink: 0, alignSelf: "stretch", backgroundColor: theme.color.border },
  row: {
    flexDirection: "row",
    gap: theme.space.sm,
    paddingHorizontal: theme.space.md,
    paddingVertical: 12,
    justifyContent: "space-between",
    alignItems: "center",
    alignSelf: "stretch",
    minHeight: 48,
  },
  stacked: { flexDirection: "column", alignItems: "flex-start", gap: theme.space.xs },
  valueUnder: { textAlign: "left" },
  label: {
    flexShrink: 1,
    fontFamily: theme.font.family,
    fontSize: theme.font.body,
    lineHeight: 19,
    color: theme.color.text,
  },
  value: {
    flexShrink: 1,
    fontFamily: theme.font.family,
    fontSize: theme.font.body,
    lineHeight: 19,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
    color: theme.color.text,
    textAlign: "right",
  },
  ticked: { flexDirection: "row", alignItems: "center", gap: 6 },
  // Next to a long label both give way, so neither is squeezed to a letter a line. An amount of
  // money ("$1,227.86") keeps the room to stay on one line.
  fills: { flexGrow: 1, flexShrink: 1, minWidth: 88 },
  value2: { textDecorationLine: "underline", color: theme.color.primaryText },
});

/**
 * A label and its value in a row. A pressable one (a phone number to call or text) draws its value
 * as a link and takes the press: `onPress` (the screen opens the call). One with no press is no
 * control: it takes no focus and says nothing to a screen reader but its words.
 */
export function Fact({
  onPress,
  ...look
}: Omit<FactLookProps, "rootPress"> & { onPress?: PressableProps["onPress"] }) {
  return (
    <FactLook
      {...look}
      rootPress={
        onPress
          ? {
              onPress,
              accessibilityRole: "link",
              accessibilityLabel: `${look.label} ${look.value}`,
            }
          : { disabled: true, focusable: false, accessible: false }
      }
    />
  );
}
