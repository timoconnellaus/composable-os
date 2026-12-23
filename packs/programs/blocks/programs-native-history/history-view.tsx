import { t } from "@composable-os/pack-programs/messages";
import { type ComponentProps, Fragment } from "react";
import { StyleSheet, View } from "react-native";
import { BackHeader } from "../native-base/back-header.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { List } from "../native-base/list.tsx";
import { Screen } from "../native-base/screen.tsx";

export interface HistoryViewItemRow extends Pick<ComponentProps<typeof ItemRow>, "onPress"> {
  id: string;
  detail: string;
  title: string;
  divider: boolean;
}

export interface HistoryViewGroupHeading {
  id: string;
  month: string;
  itemRows: HistoryViewItemRow[];
}

export interface HistoryViewProps {
  groupHeadings: HistoryViewGroupHeading[];
  trainingBack: ComponentProps<typeof BackHeader>["onBack"];
}

export function HistoryView({ groupHeadings, trainingBack }: HistoryViewProps) {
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
                  title={t("gym.training.history")}
                />
              </View>
              {groupHeadings.map((groupHeading) => (
                <Fragment key={groupHeading.id}>
                  <View style={{ alignSelf: "stretch" }}>
                    <GroupHeading tone="default" label={groupHeading.month} hasCount={false} />
                  </View>
                  <View style={{ alignSelf: "stretch" }}>
                    <List>
                      {groupHeading.itemRows.map((itemRow) => (
                        <View key={itemRow.id} style={{ alignSelf: "stretch" }}>
                          <ItemRow
                            title={itemRow.title}
                            hasAttention={false}
                            hasDetail
                            detail={itemRow.detail}
                            hasStatus={false}
                            strongStatus={false}
                            divider={itemRow.divider}
                            onPress={itemRow.onPress}
                          />
                        </View>
                      ))}
                    </List>
                  </View>
                </Fragment>
              ))}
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
