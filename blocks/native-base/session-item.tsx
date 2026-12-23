import { Check } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, type PressableProps, StyleSheet, Text, View } from "react-native";
import { Icon } from "./icon.tsx";
import { theme } from "./theme.ts";

interface SessionItemLookProps {
  open?: "false" | "true";
  divider?: boolean;
  rowPress?: Omit<PressableProps, "style" | "children">;
  hasLabel?: boolean;
  label?: string;
  title: string;
  hasTag?: boolean;
  tag?: string;
  hasFacts?: boolean;
  facts?: string;
  done?: boolean;
  content?: ReactNode;
}

function SessionItemLook({
  open = "false",
  divider = false,
  rowPress,
  hasLabel = true,
  label,
  title,
  hasTag = false,
  tag,
  hasFacts = true,
  facts,
  done = false,
  content,
}: SessionItemLookProps) {
  return (
    <View style={[styles.root, open === "true" && styles.root2]}>
      {open === "false" && divider && <View style={styles.divider} />}
      <Pressable
        style={[styles.row, open === "false" && styles.row2, open === "true" && styles.row3]}
        {...rowPress}
      >
        {hasLabel && <Text style={styles.label}>{label}</Text>}
        <View style={styles.words}>
          <View style={styles.name}>
            <Text style={[styles.title, open === "true" && styles.title2]}>{title}</Text>
            {hasTag && (
              <View style={styles.tag}>
                <Text style={styles.tagLabel}>{tag}</Text>
              </View>
            )}
          </View>
          {hasFacts && <Text style={styles.facts}>{facts}</Text>}
        </View>
        {open === "false" && done && <Icon icon={Check} tone="text" />}
      </Pressable>
      {open === "true" && <View style={styles.content}>{content}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "flex-start", backgroundColor: theme.color.surface },
  root2: { borderWidth: 1, borderColor: theme.color.text, borderRadius: 8 },
  divider: { height: 1, flexShrink: 0, alignSelf: "stretch", backgroundColor: theme.color.border },
  row: {
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: theme.space.md,
    alignItems: "flex-start",
    alignSelf: "stretch",
  },
  row2: { paddingVertical: 14 },
  row3: { paddingTop: theme.space.md, paddingBottom: theme.space.sm },
  label: {
    width: 26,
    flexShrink: 0,
    fontFamily: theme.font.family,
    fontSize: theme.font.small,
    lineHeight: 16,
    fontWeight: "600",
    color: theme.color.muted,
  },
  words: { flexDirection: "column", gap: 2, alignItems: "flex-start", flex: 1, minWidth: 0 },
  name: { flexDirection: "row", gap: theme.space.sm, alignItems: "center", alignSelf: "stretch" },
  title: {
    fontFamily: theme.font.family,
    fontSize: theme.font.body,
    lineHeight: 19,
    fontWeight: "500",
    color: theme.color.text,
  },
  title2: { fontSize: 18, lineHeight: 22, fontWeight: "600" },
  tag: {
    flexDirection: "row",
    paddingHorizontal: 6,
    paddingVertical: 2,
    alignItems: "flex-start",
    backgroundColor: theme.color.background,
    borderRadius: 6,
  },
  tagLabel: {
    fontFamily: theme.font.family,
    fontSize: 11,
    lineHeight: 13,
    fontWeight: "500",
    color: theme.color.muted,
  },
  facts: {
    alignSelf: "stretch",
    fontFamily: theme.font.family,
    fontSize: theme.font.small,
    lineHeight: 16,
    color: theme.color.muted,
  },
  content: {
    flexDirection: "column",
    gap: theme.space.sm,
    paddingHorizontal: theme.space.md,
    paddingTop: theme.space.xs,
    paddingBottom: theme.space.md,
    alignItems: "stretch",
    alignSelf: "stretch",
  },
});

/**
 * One item of a member's session: its label ("A1"), name and facts, ticked when done. Pressed, it
 * opens in place (`open`), outlined, with whatever the screen puts under it (`content`: the sets
 * to log). The screen holds which item is open.
 */
export function SessionItem({
  open = false,
  onToggle,
  ...look
}: Omit<SessionItemLookProps, "rowPress" | "open"> & {
  open?: boolean;
  onToggle?: () => void;
}) {
  return (
    <SessionItemLook
      {...look}
      open={open ? "true" : "false"}
      rowPress={{
        accessibilityRole: "button",
        "aria-expanded": open,
        "aria-disabled": !onToggle,
        disabled: !onToggle,
        onPress: onToggle,
      }}
    />
  );
}
