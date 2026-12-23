import { Check } from "lucide-react-native";
import { Pressable, type PressableProps, StyleSheet, Text, View } from "react-native";
import { Icon } from "./icon.tsx";
import { theme } from "./theme.ts";

interface OptionRowLookProps {
  selected?: "false" | "true";
  rootPress?: Omit<PressableProps, "style" | "children">;
  divider?: boolean;
  title: string;
  hasDetail?: boolean;
  detail?: string;
}

function OptionRowLook({
  selected = "false",
  rootPress,
  divider = false,
  title,
  hasDetail = true,
  detail,
}: OptionRowLookProps) {
  return (
    <Pressable style={styles.root} {...rootPress}>
      {divider && <View style={styles.divider} />}
      <View style={styles.row}>
        <View style={styles.words}>
          <Text style={[styles.title, selected === "true" && styles.title2]}>{title}</Text>
          {hasDetail && <Text style={styles.detail}>{detail}</Text>}
        </View>
        {selected === "true" && <Icon icon={Check} tone="text" />}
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
    paddingVertical: 12,
    alignItems: "center",
    alignSelf: "stretch",
    minHeight: 60,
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
  title2: { fontWeight: "600" },
  detail: {
    alignSelf: "stretch",
    fontFamily: theme.font.family,
    fontSize: theme.font.small,
    lineHeight: 16,
    color: theme.color.muted,
  },
});

/**
 * One of the choices a PickRow opens: the chosen one is heavier and ticked. The whole row is the
 * press. A screen reader hears a radio button, chosen or not.
 */
export function OptionRow({
  selected = false,
  onPress,
  ...look
}: Omit<OptionRowLookProps, "rootPress" | "selected"> & {
  selected?: boolean;
  onPress?: () => void;
}) {
  return (
    <OptionRowLook
      {...look}
      selected={selected ? "true" : "false"}
      rootPress={{
        accessibilityRole: "radio",
        "aria-checked": selected,
        "aria-disabled": !onPress,
        disabled: !onPress,
        onPress,
      }}
    />
  );
}
