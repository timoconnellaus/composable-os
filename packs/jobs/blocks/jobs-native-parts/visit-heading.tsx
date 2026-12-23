import { t } from "@composable-os/pack-jobs/messages";
import { StyleSheet, View } from "react-native";
import { Text } from "../native-base/text.tsx";

export interface VisitHeadingProps {
  address: string;
  summary: string;
  window: string;
}

export function VisitHeading({ address, summary, window }: VisitHeadingProps) {
  return (
    <View style={styles.root}>
      <Text size="heading" tone="default" weight="semibold">
        {address}
      </Text>
      <Text size="body" tone="muted" weight="regular">
        {summary}
      </Text>
      <Text size="body" tone="default" weight="regular">
        {t("trade.myDay.visit.window", { window })}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", gap: 3, alignItems: "flex-start" },
});
