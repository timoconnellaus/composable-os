import type { ComponentProps } from "react";
import { Pressable, type PressableProps, StyleSheet, Text, View } from "react-native";
import { theme } from "./theme.ts";

interface NoticeLookProps {
  tone?: "done" | "failed";
  message: string;
  hasAction?: boolean;
  actionPress?: Omit<PressableProps, "style" | "children">;
  action?: string;
}

function NoticeLook({
  tone = "done",
  message,
  hasAction = true,
  actionPress,
  action,
}: NoticeLookProps) {
  return (
    <View
      style={[
        noticeLookStyles.root,
        tone === "done" && noticeLookStyles.root2,
        tone === "failed" && noticeLookStyles.root3,
      ]}
    >
      <Text style={noticeLookStyles.message}>{message}</Text>
      {hasAction && (
        <Pressable style={noticeLookStyles.action} {...actionPress}>
          <Text style={noticeLookStyles.actionLabel}>{action}</Text>
        </Pressable>
      )}
    </View>
  );
}

const noticeLookStyles = StyleSheet.create({
  root: {
    flexDirection: "row",
    gap: 12,
    paddingLeft: theme.space.md,
    paddingRight: theme.space.sm,
    paddingVertical: 10,
    alignItems: "center",
    minHeight: 56,
    backgroundColor: theme.color.popover,
    borderRadius: 12,
    boxShadow: theme.shadow.notice,
  },
  root2: { borderWidth: 1, borderColor: theme.color.border },
  root3: { backgroundColor: theme.color.dangerSurface },
  message: {
    flex: 1,
    minWidth: 0,
    fontFamily: theme.font.family,
    fontSize: 15,
    lineHeight: 18,
    color: theme.color.text,
  },
  action: {
    flexDirection: "row",
    gap: theme.space.sm,
    paddingHorizontal: 12,
    justifyContent: "center",
    alignItems: "center",
    minHeight: 44,
  },
  actionLabel: {
    fontFamily: theme.font.family,
    fontSize: 15,
    lineHeight: 18,
    fontWeight: "600",
    textDecorationLine: "underline",
    color: theme.color.text,
  },
});

export interface NoticeBarProps {
  action: string;
  message: string;
  noticeOnAction?: ComponentProps<typeof Notice>["onAction"];
}

export function NoticeBar({ action, message, noticeOnAction }: NoticeBarProps) {
  return (
    <View style={noticeBarStyles.root}>
      <Notice tone="done" message={message} hasAction action={action} onAction={noticeOnAction} />
    </View>
  );
}

const noticeBarStyles = StyleSheet.create({
  root: {
    flexDirection: "column",
    paddingHorizontal: theme.space.md,
    paddingTop: theme.space.sm,
    paddingBottom: 12,
    alignItems: "flex-start",
    backgroundColor: theme.color.background,
    overflow: "hidden",
  },
});

export interface BannerProps {
  tone?: "quiet" | "attention";
  message: string;
}

export function Banner({ tone = "quiet", message }: BannerProps) {
  return (
    <View style={[bannerStyles.root, tone === "attention" && bannerStyles.root2]}>
      <Text style={bannerStyles.message}>{message}</Text>
    </View>
  );
}

const bannerStyles = StyleSheet.create({
  root: {
    flexDirection: "row",
    gap: theme.space.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    alignItems: "center",
    backgroundColor: theme.color.surface,
    borderRadius: 8,
  },
  root2: { backgroundColor: theme.color.dangerSurface },
  message: {
    flex: 1,
    minWidth: 0,
    fontFamily: theme.font.family,
    fontSize: 14,
    lineHeight: 17,
    color: theme.color.text,
  },
});

/**
 * What just happened, said over the screen for a few seconds: done ("1 PVC trap 50 mm used from
 * Van 1"), with one press to take it back, or failed, with one to try again. The screen shows it
 * and takes it away; a NoticeBar places it at the foot of the screen.
 */
export function Notice({
  onAction,
  action = "",
  hasAction = true,
  ...look
}: Omit<NoticeLookProps, "actionPress" | "action"> & {
  /** The press's word: "Undo", "Try again". */
  action?: string;
  onAction?: () => void;
}) {
  return (
    <NoticeLook
      {...look}
      action={action}
      hasAction={hasAction}
      actionPress={{
        accessibilityRole: "button",
        "aria-disabled": !onAction,
        disabled: !onAction,
        onPress: onAction,
      }}
    />
  );
}
