import type { ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { ActionBar } from "../../../../blocks/native-base/action-bar.tsx";
import { BackHeader } from "../../../../blocks/native-base/back-header.tsx";
import { Button } from "../../../../blocks/native-base/button.tsx";
import { GroupHeading } from "../../../../blocks/native-base/group-heading.tsx";
import { ItemRow } from "../../../../blocks/native-base/item-row.tsx";
import { List } from "../../../../blocks/native-base/list.tsx";
import { NoticeBar } from "../../../../blocks/native-base/notice.tsx";
import { QuantityRow } from "../../../../blocks/native-base/quantity-row.tsx";
import { Screen } from "../../../../blocks/native-base/screen.tsx";
import { t } from "./messages/en";

export interface LoadListViewQuantityRow
  extends Pick<
    ComponentProps<typeof QuantityRow>,
    "stepperOnChange" | "stepperCaption" | "stepperLabel" | "value"
  > {
  id: string;
  detail: string;
  title: string;
  divider: boolean;
}

export interface LoadListViewItemRow extends Pick<ComponentProps<typeof ItemRow>, "onPress"> {
  id: string;
  detail: string;
  status: string;
  title: string;
  divider: boolean;
}

export interface LoadListViewProps {
  sent?: boolean;
  van: string;
  person: string;
  when: string;
  title: string;
  count: ComponentProps<typeof GroupHeading>["count"];
  title3: string;
  detail3: string;
  quantityRows: LoadListViewQuantityRow[];
  parts: string;
  place: string;
  itemRows: LoadListViewItemRow[];
  count2: ComponentProps<typeof GroupHeading>["count"];
  status3: string;
  count3: ComponentProps<typeof GroupHeading>["count"];
  itemRows2: LoadListViewItemRow[];
  action: string;
  message: string;
  transfersBack: ComponentProps<typeof BackHeader>["onBack"];
  nativeItemRowPress: ComponentProps<typeof ItemRow>["onPress"];
  nativeNoticeBarNoticeOnAction: ComponentProps<typeof NoticeBar>["noticeOnAction"];
  sendPress: ComponentProps<typeof Button>["onPress"];
  newPress: ComponentProps<typeof Button>["onPress"];
}

export function LoadListView({
  sent = false,
  van,
  person,
  when,
  title,
  count,
  title3,
  detail3,
  quantityRows,
  parts,
  place,
  itemRows,
  count2,
  status3,
  count3,
  itemRows2,
  action,
  message,
  transfersBack,
  nativeItemRowPress,
  nativeNoticeBarNoticeOnAction,
  sendPress,
  newPress,
}: LoadListViewProps) {
  return (
    <View style={styles.root}>
      {!sent ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <BackHeader
                    back={t("trade.transfer.back.transfers")}
                    onBack={transfersBack}
                    title={title}
                    line={t("trade.transfer.back.loadListAsked", { van, person, when })}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <GroupHeading
                    tone="default"
                    label={t("trade.transfer.group.partsToSend")}
                    hasCount
                    count={count}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {quantityRows.map((quantityRow) => (
                      <View key={quantityRow.id} style={{ alignSelf: "stretch" }}>
                        <QuantityRow
                          title={quantityRow.title}
                          hasMark={false}
                          hasDetail
                          detail={quantityRow.detail}
                          divider={quantityRow.divider}
                          value={quantityRow.value}
                          stepperLabel={quantityRow.stepperLabel}
                          stepperCaption={quantityRow.stepperCaption}
                          stepperOnChange={quantityRow.stepperOnChange}
                        />
                      </View>
                    ))}
                  </List>
                </View>
              </>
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
                    label={t("trade.transfer.group.transfersSentNotReceivedYet")}
                    hasCount
                    count={count2}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {
                      <View style={{ alignSelf: "stretch" }}>
                        <ItemRow
                          title={title3}
                          hasAttention={false}
                          hasDetail
                          detail={detail3}
                          hasStatus
                          strongStatus={false}
                          status={status3}
                          divider={false}
                          onPress={nativeItemRowPress}
                        />
                      </View>
                    }
                  </List>
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <GroupHeading
                    tone="default"
                    label={t("trade.transfer.group.transfersReceived")}
                    hasCount
                    count={count3}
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
      {sent && (
        <View style={{ alignSelf: "stretch" }}>
          <NoticeBar
            message={message}
            action={action}
            noticeOnAction={nativeNoticeBarNoticeOnAction}
          />
        </View>
      )}
      {!sent ? (
        <View style={{ alignSelf: "stretch" }}>
          <ActionBar
            hasLine={false}
            actions={
              <View style={{ alignSelf: "stretch" }}>
                <Button
                  label={t("trade.transfer.new.send", { parts, place })}
                  size="large"
                  onPress={sendPress}
                />
              </View>
            }
          />
        </View>
      ) : (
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
