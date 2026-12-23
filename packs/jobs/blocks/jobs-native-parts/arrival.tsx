// The parts of the crew's app: the drive to the next visit with its arrival time (this file), the
// day's run, the next visit, and the app's frame and tabs.
import { formatClock } from "@composable-os/client";
import { t } from "@composable-os/pack-jobs/messages";
import { StyleSheet, View } from "react-native";
import { Text } from "../native-base/text.tsx";

export interface ArrivalProps {
  minutes: string;
  time: string;
  timeZone: string | null;
}

export function Arrival({ minutes, time, timeZone }: ArrivalProps) {
  return (
    <View style={styles.root}>
      <Text size="title" tone="default" weight="semibold">
        {t("trade.myDay.arrival.away", { minutes })}
      </Text>
      <Text size="body" tone="muted" weight="regular">
        {t("trade.myDay.arrival.arriving", { time: formatClock(time, timeZone) })}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" },
});
