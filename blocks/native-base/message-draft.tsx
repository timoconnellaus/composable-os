import { StyleSheet, Text, View } from "react-native";
import { theme } from "./theme.ts";

export interface MessageDraftProps {
  to: string;
  message: string;
}

export function MessageDraft({ to, message }: MessageDraftProps) {
  return (
    <View style={styles.root}>
      <Text style={styles.to}>{to}</Text>
      <View style={styles.bubble}>
        <Text style={styles.message}>{message}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", gap: 6, alignItems: "flex-start" },
  to: {
    alignSelf: "stretch",
    fontFamily: theme.font.family,
    fontSize: theme.font.small,
    lineHeight: 16,
    color: theme.color.muted,
  },
  bubble: {
    flexDirection: "column",
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: "flex-start",
    alignSelf: "stretch",
    backgroundColor: theme.color.surface,
    borderRadius: 14,
  },
  message: {
    alignSelf: "stretch",
    fontFamily: theme.font.family,
    fontSize: 15,
    lineHeight: 21,
    color: theme.color.text,
  },
});
