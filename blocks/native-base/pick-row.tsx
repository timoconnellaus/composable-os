import { ChevronRight } from "lucide-react-native";
import { Pressable, type PressableProps, StyleSheet, Text, View } from "react-native";
import { Icon } from "./icon.tsx";
import { theme } from "./theme.ts";

interface PickRowLookProps {
  rootPress?: Omit<PressableProps, "style" | "children">;
  divider?: boolean;
  label: string;
  value: string;
  hasDetail?: boolean;
  detail?: string;
}

function PickRowLook({
  rootPress,
  divider = false,
  label,
  value,
  hasDetail = true,
  detail,
}: PickRowLookProps) {
  return (
    <Pressable style={styles.root} {...rootPress}>
      {divider && <View style={styles.divider} />}
      <View style={styles.row}>
        <View style={styles.labelWrap}>
          <Text style={styles.label}>{label}</Text>
        </View>
        <View style={styles.words}>
          <Text style={styles.value}>{value}</Text>
          {hasDetail && <Text style={styles.detail}>{detail}</Text>}
        </View>
        <Icon icon={ChevronRight} tone="muted" />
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
    minHeight: 64,
  },
  labelWrap: {
    flexDirection: "row",
    gap: theme.space.sm,
    alignItems: "center",
    width: 44,
    flexShrink: 0,
  },
  label: {
    fontFamily: theme.font.family,
    fontSize: theme.font.small,
    lineHeight: 16,
    color: theme.color.muted,
  },
  words: { flexDirection: "column", gap: 2, alignItems: "flex-start", flex: 1, minWidth: 0 },
  value: {
    alignSelf: "stretch",
    fontFamily: theme.font.family,
    fontSize: theme.font.body,
    lineHeight: 19,
    fontWeight: "600",
    color: theme.color.text,
  },
  detail: {
    alignSelf: "stretch",
    fontFamily: theme.font.family,
    fontSize: theme.font.small,
    lineHeight: 16,
    color: theme.color.muted,
  },
});

/**
 * A choice made on another screen or sheet: what is chosen ("To"), the choice, and a chevron. The
 * whole row is the press, which opens the choices.
 */
export function PickRow({
  onPress,
  ...look
}: Omit<PickRowLookProps, "rootPress"> & { onPress?: () => void }) {
  return (
    <PickRowLook
      {...look}
      rootPress={{
        accessibilityRole: "button",
        "aria-disabled": !onPress,
        disabled: !onPress,
        onPress,
      }}
    />
  );
}
