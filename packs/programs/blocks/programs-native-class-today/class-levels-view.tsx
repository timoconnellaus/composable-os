import { formatClock } from "@composable-os/client";
import { t } from "@composable-os/pack-programs/messages";
import type { ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { ActionBar } from "../native-base/action-bar.tsx";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { List } from "../native-base/list.tsx";
import { Row } from "../native-base/row.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Segments } from "../native-base/segments.tsx";

export interface ClassLevelsViewItemRow extends Pick<ComponentProps<typeof ItemRow>, "onPress"> {
  id: string;
  detail: string;
  status?: string;
  exerciseName: string;
  divider: boolean;
  hasStatus: boolean;
}

export interface ClassLevelsViewItemRow2 extends Pick<ComponentProps<typeof ItemRow>, "onPress"> {
  id: string;
  detail: string;
  exerciseName: string;
  status?: string;
  divider: boolean;
  hasStatus: boolean;
}

export interface ClassLevelsViewProps {
  line: string;
  className: string;
  detail: string;
  exerciseName: string;
  label: string;
  itemRows: ClassLevelsViewItemRow[];
  label2: string;
  itemRows2: ClassLevelsViewItemRow2[];
  time: string;
  timeZone: string | null;
  trainingBack: ComponentProps<typeof BackHeader>["onBack"];
  nativeSegmentsChange: ComponentProps<typeof Segments>["onChange"];
  nativeSegmentsCurrent: ComponentProps<typeof Segments>["current"];
  nativeSegmentsSegments: ComponentProps<typeof Segments>["segments"];
  startPress: ComponentProps<typeof Button>["onPress"];
}

export function ClassLevelsView({
  line,
  className,
  detail,
  exerciseName,
  label,
  itemRows,
  label2,
  itemRows2,
  time,
  timeZone,
  trainingBack,
  nativeSegmentsChange,
  nativeSegmentsCurrent,
  nativeSegmentsSegments,
  startPress,
}: ClassLevelsViewProps) {
  return (
    <View style={styles.root}>
      <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
        <Screen>
          {
            <>
              <View style={{ alignSelf: "stretch" }}>
                <BackHeader
                  back={t("gym.training.training")}
                  onBack={trainingBack}
                  title={className}
                  line={line}
                />
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <Segments
                  segments={nativeSegmentsSegments}
                  current={nativeSegmentsCurrent}
                  onChange={nativeSegmentsChange}
                />
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <GroupHeading tone="default" label={t("gym.training.warmUp")} hasCount={false} />
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <List>
                  {
                    <View style={{ alignSelf: "stretch" }}>
                      <Row title={exerciseName} detail={detail} />
                    </View>
                  }
                </List>
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <GroupHeading tone="default" label={label} hasCount={false} />
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <List>
                  {itemRows.map((itemRow) => (
                    <View key={itemRow.id} style={{ alignSelf: "stretch" }}>
                      <ItemRow
                        title={itemRow.exerciseName}
                        hasAttention={false}
                        hasDetail
                        detail={itemRow.detail}
                        hasStatus={itemRow.hasStatus}
                        strongStatus={false}
                        status={itemRow.status}
                        divider={itemRow.divider}
                        onPress={itemRow.onPress}
                      />
                    </View>
                  ))}
                </List>
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <GroupHeading tone="default" label={label2} hasCount={false} />
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <List>
                  {itemRows2.map((itemRow) => (
                    <View key={itemRow.id} style={{ alignSelf: "stretch" }}>
                      <ItemRow
                        title={itemRow.exerciseName}
                        hasAttention={false}
                        hasDetail
                        detail={itemRow.detail}
                        hasStatus={itemRow.hasStatus}
                        strongStatus={false}
                        status={itemRow.status}
                        divider={itemRow.divider}
                        onPress={itemRow.onPress}
                      />
                    </View>
                  ))}
                </List>
              </View>
            </>
          }
        </Screen>
      </View>
      <View style={{ alignSelf: "stretch" }}>
        <ActionBar
          hasLine
          line={t("gym.training.youAreBookedLogFrom", { time: formatClock(time, timeZone) })}
          actions={
            <View style={{ alignSelf: "stretch" }}>
              <Button label={t("gym.training.start")} quiet size="large" onPress={startPress} />
            </View>
          }
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
});
