import { ChevronRight, Repeat } from "lucide-react-native";
import { Pressable, type PressableProps, StyleSheet, Text, View } from "react-native";
import { Icon } from "./icon.tsx";
import { theme } from "./theme.ts";

interface ItemRowLookProps {
  rootPress?: Omit<PressableProps, "style" | "children">;
  divider?: boolean;
  title: string;
  hasAttention?: boolean;
  attention?: string;
  hasDetail?: boolean;
  detail?: string;
  hasStatus?: boolean;
  status?: string;
  strongStatus?: boolean;
  /** Whose it is, under the detail, when it is not the member's own: a child's name. */
  whose?: string;
  /** What it comes to, large at the end of the row: a test's result ("8:21"). */
  value?: string | null;
  /** It comes round again: a mark beside the chevron, saying how often ("Every Tuesday"). */
  repeats?: string;
}

function ItemRowLook({
  rootPress,
  divider = false,
  title,
  hasAttention = false,
  attention,
  hasDetail = true,
  detail,
  hasStatus = true,
  status,
  strongStatus = false,
  whose,
  value,
  repeats,
}: ItemRowLookProps) {
  return (
    <Pressable style={styles.root} {...rootPress}>
      {divider && <View style={styles.divider} />}
      <View style={styles.row}>
        <View style={styles.words}>
          <Text style={styles.title}>{title}</Text>
          {hasAttention && <Text style={styles.attention}>{attention}</Text>}
          {hasDetail && <Text style={styles.detail}>{detail}</Text>}
          {whose ? <Text style={styles.whose}>{whose}</Text> : null}
          {hasStatus && <Text style={styles.status}>{status}</Text>}
          {strongStatus && <Text style={styles.statusStrong}>{status}</Text>}
        </View>
        {value ? <Text style={styles.value}>{value}</Text> : null}
        {repeats ? <Icon icon={Repeat} size={18} tone="muted" label={repeats} /> : null}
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
    gap: theme.space.sm,
    paddingLeft: theme.space.md,
    paddingRight: 12,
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
  attention: {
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
  status: {
    alignSelf: "stretch",
    fontFamily: theme.font.family,
    fontSize: theme.font.small,
    lineHeight: 16,
    color: theme.color.muted,
  },
  whose: {
    alignSelf: "stretch",
    fontFamily: theme.font.family,
    fontSize: theme.font.small,
    lineHeight: 16,
    fontWeight: "600",
    color: theme.color.child,
  },
  // Never wider than half the row, so a long one wraps before it squeezes the title.
  value: {
    maxWidth: "50%",
    fontFamily: theme.font.family,
    fontSize: theme.font.heading,
    lineHeight: Math.round(theme.font.heading * 1.21),
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    color: theme.color.text,
    textAlign: "right",
  },
  statusStrong: {
    alignSelf: "stretch",
    fontFamily: theme.font.family,
    fontSize: theme.font.small,
    lineHeight: 16,
    fontWeight: "600",
    color: theme.color.primaryText,
  },
});

/**
 * A row that opens something: its title, up to three lines under it (what needs attention, a
 * detail, where it is up to) and a chevron. `strongStatus` draws the status in the brand's
 * colour, for the one that is under way. `whose` names a child it is for, `value` is a number it
 * comes to, large at the end, and `repeats` marks one that comes round again. A line that opens
 * nothing is a Row; a label and its
 * value is a Fact.
 */
export function ItemRow({
  onPress,
  ...look
}: Omit<ItemRowLookProps, "rootPress"> & { onPress?: () => void }) {
  return (
    <ItemRowLook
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
