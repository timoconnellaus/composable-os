import type { ReactNode } from "react";
import { Pressable, type PressableProps, StyleSheet, View } from "react-native";
import { theme } from "./theme.ts";

interface PullUpSheetLookProps {
  handleWrapPress?: Omit<PressableProps, "style" | "children">;
  content?: ReactNode;
}

function PullUpSheetLook({ handleWrapPress, content }: PullUpSheetLookProps) {
  return (
    <View style={styles.root}>
      {handleWrapPress ? (
        <Pressable style={styles.handleWrap} {...handleWrapPress}>
          <View style={styles.handle} />
        </Pressable>
      ) : (
        <View aria-hidden style={styles.handleWrap}>
          <View style={styles.handle} />
        </View>
      )}
      <View style={styles.content}>{content}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: "column",
    gap: 10,
    paddingHorizontal: theme.space.md,
    paddingTop: theme.space.sm,
    paddingBottom: theme.space.md,
    alignItems: "flex-start",
    backgroundColor: theme.color.background,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    boxShadow: theme.shadow.sheet,
    overflow: "hidden",
  },
  handleWrap: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "flex-start",
    alignSelf: "stretch",
  },
  handle: {
    width: 36,
    flexShrink: 0,
    height: 5,
    backgroundColor: theme.color.border,
    borderRadius: 3,
  },
  content: {
    flexDirection: "column",
    gap: 12,
    alignItems: "stretch",
    alignSelf: "stretch",
    minHeight: 40,
  },
});

/**
 * The sheet that sits over a map and is pulled up for more: a handle, then whatever the screen
 * puts in it. The part is the sheet's look. The screen holds how far up it is and moves it; a
 * press on the handle (`onHandle`, with `handleLabel` saying what it does: "Show the run") is
 * how a screen reader, or a tap, pulls it. Without one the handle is only drawn, and a screen
 * reader passes over it.
 */
export function PullUpSheet({
  content,
  handleLabel,
  onHandle,
}: {
  content?: ReactNode;
  /** What a press on the handle does, for a screen reader: needed with `onHandle`. */
  handleLabel?: string;
  onHandle?: () => void;
}) {
  return (
    <PullUpSheetLook
      content={content}
      {...(onHandle
        ? {
            handleWrapPress: {
              accessibilityRole: "button",
              accessibilityLabel: handleLabel,
              // The handle is 5 high: the press reaches the least a press may be around it.
              hitSlop: { top: theme.space.sm, bottom: theme.target - theme.space.sm - 5 },
              onPress: onHandle,
            },
          }
        : {})}
    />
  );
}
