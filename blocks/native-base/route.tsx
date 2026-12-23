import { ArrowRight } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import { Icon } from "./icon.tsx";
import { theme } from "./theme.ts";

export interface RouteProps {
  from: string;
  fromDetail: string;
  to: string;
  toDetail: string;
}

export function Route({ from, fromDetail, to, toDetail }: RouteProps) {
  return (
    <View style={styles.root}>
      <View style={styles.giver}>
        <Text style={styles.from}>{from}</Text>
        <Text style={styles.fromDetail}>{fromDetail}</Text>
      </View>
      <Icon icon={ArrowRight} tone="muted" />
      <View style={styles.receiver}>
        <Text style={styles.to}>{to}</Text>
        <Text style={styles.toDetail}>{toDetail}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: "row",
    gap: theme.space.sm,
    paddingHorizontal: theme.space.md,
    paddingVertical: 14,
    alignItems: "center",
    backgroundColor: theme.color.surface,
    borderRadius: 8,
  },
  giver: { flexDirection: "column", gap: 2, alignItems: "flex-start", flex: 1, minWidth: 0 },
  from: {
    alignSelf: "stretch",
    fontFamily: theme.font.family,
    fontSize: theme.font.body,
    lineHeight: 19,
    fontWeight: "600",
    color: theme.color.text,
  },
  fromDetail: {
    alignSelf: "stretch",
    fontFamily: theme.font.family,
    fontSize: theme.font.small,
    lineHeight: 16,
    color: theme.color.muted,
  },
  receiver: { flexDirection: "column", gap: 2, alignItems: "flex-start", flex: 1, minWidth: 0 },
  to: {
    alignSelf: "stretch",
    fontFamily: theme.font.family,
    fontSize: theme.font.body,
    lineHeight: 19,
    fontWeight: "600",
    color: theme.color.text,
  },
  toDetail: {
    alignSelf: "stretch",
    fontFamily: theme.font.family,
    fontSize: theme.font.small,
    lineHeight: 16,
    color: theme.color.muted,
  },
});
