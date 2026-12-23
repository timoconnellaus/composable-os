import { Pressable, type PressableProps, StyleSheet, Text, View } from "react-native";
import { theme } from "./theme.ts";

interface FactLookProps {
  pressable?: boolean;
  rootPress?: Omit<PressableProps, "style" | "children">;
  divider?: boolean;
  label: string;
  value: string;
}

function FactLook({ pressable = false, rootPress, divider = false, label, value }: FactLookProps) {
  return (
    <Pressable style={factLookStyles.root} {...rootPress}>
      {divider && <View style={factLookStyles.divider} />}
      <View style={factLookStyles.row}>
        <Text style={factLookStyles.label}>{label}</Text>
        <Text style={[factLookStyles.value, pressable && factLookStyles.value2]}>{value}</Text>
      </View>
    </Pressable>
  );
}

const factLookStyles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "flex-start" },
  divider: { height: 1, flexShrink: 0, alignSelf: "stretch", backgroundColor: theme.color.border },
  row: {
    flexDirection: "row",
    paddingHorizontal: theme.space.md,
    paddingVertical: 12,
    justifyContent: "space-between",
    alignItems: "center",
    alignSelf: "stretch",
    minHeight: 48,
  },
  label: {
    fontFamily: theme.font.family,
    fontSize: theme.font.body,
    lineHeight: 19,
    color: theme.color.text,
  },
  value: {
    flex: 1,
    minWidth: 0,
    fontFamily: theme.font.family,
    fontSize: theme.font.body,
    lineHeight: 19,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
    color: theme.color.text,
    textAlign: "right",
  },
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
