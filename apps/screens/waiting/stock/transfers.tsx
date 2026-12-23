import type { ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { ActionBar } from "../../../../blocks/native-base/action-bar.tsx";
import { Button } from "../../../../blocks/native-base/button.tsx";
import { EmptyState } from "../../../../blocks/native-base/empty-state.tsx";
import { GroupHeading } from "../../../../blocks/native-base/group-heading.tsx";
import { ItemRow } from "../../../../blocks/native-base/item-row.tsx";
import { List } from "../../../../blocks/native-base/list.tsx";
import { Screen } from "../../../../blocks/native-base/screen.tsx";
import { t } from "./messages/en";

export interface TransfersViewItemRow extends Pick<ComponentProps<typeof ItemRow>, "onPress"> {
  id: string;
  detail: string;
  status: string;
  title: string;
  divider: boolean;
}

export interface TransfersViewItemRow2 extends Pick<ComponentProps<typeof ItemRow>, "onPress"> {
  id: string;
  detail: string;
  status: string;
  title: string;
}

export interface TransfersViewProps {
  none?: boolean;
  warehouse?: boolean;
  count: ComponentProps<typeof GroupHeading>["count"];
  itemRows: TransfersViewItemRow[];
  count2: ComponentProps<typeof GroupHeading>["count"];
  itemRows2: TransfersViewItemRow2[];
  itemRows3: TransfersViewItemRow[];
  titleAction: ComponentProps<typeof EmptyState>["action"];
  newPress: ComponentProps<typeof Button>["onPress"];
}

export function TransfersView({
  none = false,
  warehouse = false,
  count,
  itemRows,
  count2,
  itemRows2,
  itemRows3,
  titleAction,
  newPress,
}: TransfersViewProps) {
  return (
    <View style={styles.root}>
      {!none && !warehouse ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen title={t("trade.app.title.transfers")}>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <GroupHeading
                    tone="default"
                    label={t("trade.transfer.group.transfersToReceive")}
                    hasCount
                    count={count}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {itemRows.map((itemRow) => (
                      <View key={itemRow.id} style={{ alignSelf: "stretch" }}>
                        <ItemRow
                          title={itemRow.title}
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
                <View style={{ alignSelf: "stretch" }}>
                  <GroupHeading
                    tone="default"
                    label={t("trade.transfer.group.transfersReceived")}
                    hasCount
                    count={count2}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {itemRows2.map((itemRow) => (
                      <View key={itemRow.id} style={{ alignSelf: "stretch" }}>
                        <ItemRow
                          title={itemRow.title}
                          hasAttention={false}
                          hasDetail
                          detail={itemRow.detail}
                          hasStatus
                          strongStatus={false}
                          status={itemRow.status}
                          divider={false}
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
      ) : none ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen title={t("trade.app.title.transfers")}>
            {
              <View style={{ alignSelf: "stretch" }}>
                <EmptyState title={t("trade.transfer.empty.title")} action={titleAction} />
              </View>
            }
          </Screen>
        </View>
      ) : (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen title={t("trade.app.title.transfers")}>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <GroupHeading
                    tone="default"
                    label={t("trade.transfer.group.transfersToSend")}
                    hasCount
                    count={count}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {itemRows.map((itemRow) => (
                      <View key={itemRow.id} style={{ alignSelf: "stretch" }}>
                        <ItemRow
                          title={itemRow.title}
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
                <View style={{ alignSelf: "stretch" }}>
                  <GroupHeading
                    tone="default"
                    label={t("trade.transfer.group.transfersReceived")}
                    hasCount
                    count={count2}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {itemRows3.map((itemRow) => (
                      <View key={itemRow.id} style={{ alignSelf: "stretch" }}>
                        <ItemRow
                          title={itemRow.title}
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
      )}
      {!none && (
        <View style={{ alignSelf: "stretch" }}>
          <ActionBar
            hasLine={false}
            actions={
              <View style={{ alignSelf: "stretch" }}>
                <Button label={t("trade.transfer.new")} size="large" onPress={newPress} />
              </View>
            }
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
});
