import type { ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { ActionBar } from "../../../../blocks/native-base/action-bar.tsx";
import { BackHeader } from "../../../../blocks/native-base/back-header.tsx";
import { Button } from "../../../../blocks/native-base/button.tsx";
import { CheckRow } from "../../../../blocks/native-base/check-row.tsx";
import { GroupHeading } from "../../../../blocks/native-base/group-heading.tsx";
import { ItemRow } from "../../../../blocks/native-base/item-row.tsx";
import { List } from "../../../../blocks/native-base/list.tsx";
import { NoticeBar } from "../../../../blocks/native-base/notice.tsx";
import { Screen } from "../../../../blocks/native-base/screen.tsx";
import { Sheet } from "../../../../blocks/native-base/sheet.tsx";
import { Stepper } from "../../../../blocks/native-base/stepper.tsx";
import { t } from "./messages/en";

export interface TransferViewCheckRow extends Pick<ComponentProps<typeof CheckRow>, "onPress"> {
  id: string;
  quantity: ComponentProps<typeof CheckRow>["quantity"];
  title: string;
  divider: boolean;
}

export interface TransferViewCheckRow2 extends Pick<ComponentProps<typeof CheckRow>, "onPress"> {
  id: string;
  quantity: ComponentProps<typeof CheckRow>["quantity"];
  title: string;
  mark?: string;
  state: NonNullable<ComponentProps<typeof CheckRow>["state"]>;
  divider: boolean;
}

export interface TransferViewItemRow extends Pick<ComponentProps<typeof ItemRow>, "onPress"> {
  id: string;
  attention?: string;
  detail: string;
  status: string;
  title: string;
  divider: boolean;
  hasAttention: boolean;
}

export interface TransferViewProps {
  short?: boolean;
  received?: boolean;
  setArrived?: boolean;
  person: string;
  when: string;
  title: string;
  checkRows: TransferViewCheckRow[];
  count: number;
  checkRows2: TransferViewCheckRow2[];
  name: string;
  count2: number;
  part: string;
  count3: ComponentProps<typeof GroupHeading>["count"];
  detail: string;
  status: string;
  count4: ComponentProps<typeof GroupHeading>["count"];
  itemRows: TransferViewItemRow[];
  action: string;
  message: string;
  value: ComponentProps<typeof Stepper>["value"];
  arrived: number;
  short2: number;
  title5: string;
  transfersBack: ComponentProps<typeof BackHeader>["onBack"];
  nativeItemRowPress: ComponentProps<typeof ItemRow>["onPress"];
  nativeNoticeBarNoticeOnAction: ComponentProps<typeof NoticeBar>["noticeOnAction"];
  receiveAllPress: ComponentProps<typeof Button>["onPress"];
  receiveShortPress: ComponentProps<typeof Button>["onPress"];
  newPress: ComponentProps<typeof Button>["onPress"];
  ofChange: ComponentProps<typeof Stepper>["onChange"];
  ofLabel: ComponentProps<typeof Stepper>["label"];
  savePress: ComponentProps<typeof Button>["onPress"];
  sheetClose: ComponentProps<typeof Sheet>["onClose"];
  sheetOpenChange: ComponentProps<typeof Sheet>["onOpenChange"];
}

export function TransferView({
  short = false,
  received = false,
  setArrived = false,
  person,
  when,
  title,
  checkRows,
  count,
  checkRows2,
  name,
  count2,
  part,
  count3,
  detail,
  status,
  count4,
  itemRows,
  action,
  message,
  value,
  arrived,
  short2,
  title5,
  transfersBack,
  nativeItemRowPress,
  nativeNoticeBarNoticeOnAction,
  receiveAllPress,
  receiveShortPress,
  newPress,
  ofChange,
  ofLabel,
  savePress,
  sheetClose,
  sheetOpenChange,
}: TransferViewProps) {
  return (
    <View style={styles.root}>
      {(!short && !received && !setArrived) || (!short && !received && setArrived) ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <BackHeader
                    back={t("trade.transfer.back.transfers")}
                    onBack={transfersBack}
                    title={title}
                    line={t("trade.transfer.back.sentBy", { person, when })}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {checkRows.map((checkRow) => (
                      <View key={checkRow.id} style={{ alignSelf: "stretch" }}>
                        <CheckRow
                          state="waiting"
                          quantity={checkRow.quantity}
                          title={checkRow.title}
                          hasDetail={false}
                          divider={checkRow.divider}
                          onPress={checkRow.onPress}
                        />
                      </View>
                    ))}
                  </List>
                </View>
              </>
            }
          </Screen>
        </View>
      ) : short ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <BackHeader
                    back={t("trade.transfer.back.transfers")}
                    onBack={transfersBack}
                    title={title}
                    line={t("trade.transfer.back.sentBy", { person, when })}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {checkRows2.map((checkRow) => (
                      <View key={checkRow.id} style={{ alignSelf: "stretch" }}>
                        <CheckRow
                          state={checkRow.state}
                          quantity={checkRow.quantity}
                          title={checkRow.title}
                          hasDetail={false}
                          mark={checkRow.mark}
                          divider={checkRow.divider}
                          onPress={checkRow.onPress}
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
                    label={t("trade.transfer.group.transfersToReceive")}
                    hasCount
                    count={count3}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {
                      <View style={{ alignSelf: "stretch" }}>
                        <ItemRow
                          title={title}
                          hasAttention={false}
                          hasDetail
                          detail={detail}
                          hasStatus
                          strongStatus={false}
                          status={status}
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
                    count={count4}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {itemRows.map((itemRow) => (
                      <View key={itemRow.id} style={{ alignSelf: "stretch" }}>
                        <ItemRow
                          title={itemRow.title}
                          hasAttention={itemRow.hasAttention}
                          attention={itemRow.attention}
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
      {received && (
        <View style={{ alignSelf: "stretch" }}>
          <NoticeBar
            message={message}
            action={action}
            noticeOnAction={nativeNoticeBarNoticeOnAction}
          />
        </View>
      )}
      {(!short && !received && !setArrived) || (!short && !received && setArrived) ? (
        <View style={{ alignSelf: "stretch" }}>
          <ActionBar
            hasLine={false}
            actions={
              <View style={{ alignSelf: "stretch" }}>
                <Button
                  label={t("trade.transfer.open.receiveAll", { count })}
                  size="large"
                  onPress={receiveAllPress}
                />
              </View>
            }
          />
        </View>
      ) : short ? (
        <View style={{ alignSelf: "stretch" }}>
          <ActionBar
            hasLine
            line={t("trade.transfer.actionBar.told", { name, count: count2, part })}
            actions={
              <View style={{ alignSelf: "stretch" }}>
                <Button
                  label={t("trade.transfer.open.receiveShort", { count })}
                  size="large"
                  onPress={receiveShortPress}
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
      {setArrived && (
        <Sheet open onOpenChange={sheetOpenChange} title={title5} onClose={sheetClose}>
          {
            <>
              <View style={{ alignSelf: "stretch" }}>
                <Stepper
                  label={ofLabel}
                  value={value}
                  size="large"
                  caption={t("trade.transfer.arrived.of", { count: count2 })}
                  onChange={ofChange}
                />
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <Button
                  label={t("trade.transfer.arrived.save", { arrived, short: short2 })}
                  size="large"
                  onPress={savePress}
                />
              </View>
            </>
          }
        </Sheet>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
});
