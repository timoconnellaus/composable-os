import { t } from "@composable-os/pack-jobs/messages";
import { StyleSheet, View } from "react-native";
import { Text } from "../native-base/text.tsx";
import { Arrival } from "./arrival.tsx";

export interface NextVisitProps {
  n: number;
  total: number;
  minutes: string;
  time: string;
  timeZone: string | null;
}

export function NextVisit({ n, total, minutes, time, timeZone }: NextVisitProps) {
  return (
    <View style={styles.root}>
      <Text size="small" tone="muted" weight="regular">
        {t("trade.myDay.visitCount", { n, total })}
      </Text>
      <View style={{ alignSelf: "stretch" }}>
        <Arrival minutes={minutes} time={time} timeZone={timeZone} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", gap: 2, alignItems: "flex-start" },
});
