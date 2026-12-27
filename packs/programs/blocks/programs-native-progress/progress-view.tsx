import { t } from "@composable-os/pack-programs/messages";
import type { ComponentProps, ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { BackHeader } from "../native-base/back-header.tsx";
import { Fact } from "../native-base/fact.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { List } from "../native-base/list.tsx";
import { Screen } from "../native-base/screen.tsx";

export interface ProgressViewItemRow extends Pick<ComponentProps<typeof ItemRow>, "onPress"> {
  id: string;
  detail: string;
  status: string;
  exerciseName: string;
  divider: boolean;
}

export interface ProgressViewProps {
  since: string;
  value: string;
  value2: string;
  itemRows: ProgressViewItemRow[];
  /** Where back goes. Default Training. */
  back?: string | undefined;
  trainingBack: ComponentProps<typeof BackHeader>["onBack"];
  /** The switch between lifts, tests, body scans and goals, for an app that has them (stage 172). */
  tabs?: ReactNode;
}

export function ProgressView({
  since,
  value,
  value2,
  itemRows,
  back,
  trainingBack,
  tabs,
}: ProgressViewProps) {
  return (
    <View style={styles.root}>
      <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
        <Screen>
          {
            <>
              <View style={{ alignSelf: "stretch" }}>
                <BackHeader
                  back={back ?? t("gym.training.training")}
                  onBack={trainingBack}
                  title={t("gym.training.progress")}
                  line={since}
                />
              </View>
              {tabs ? <View style={{ alignSelf: "stretch" }}>{tabs}</View> : null}
              <View style={{ alignSelf: "stretch" }}>
                <List>
                  {
                    <>
                      <View style={{ alignSelf: "stretch" }}>
                        <Fact
                          label={t("gym.training.sessionsDone")}
                          value={value}
                          divider={false}
                        />
                      </View>
                      <View style={{ alignSelf: "stretch" }}>
                        <Fact label={t("gym.training.thisWeek")} value={value2} divider />
                      </View>
                    </>
                  }
                </List>
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <GroupHeading tone="default" label={t("gym.results.bestLifts")} hasCount={false} />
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
                        hasStatus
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
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
});
