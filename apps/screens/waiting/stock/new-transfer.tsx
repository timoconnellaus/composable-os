import type { ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { ActionBar } from "../../../../blocks/native-base/action-bar.tsx";
import { BackHeader } from "../../../../blocks/native-base/back-header.tsx";
import { Button } from "../../../../blocks/native-base/button.tsx";
import { GroupHeading } from "../../../../blocks/native-base/group-heading.tsx";
import { ItemRow } from "../../../../blocks/native-base/item-row.tsx";
import { List } from "../../../../blocks/native-base/list.tsx";
import { NoticeBar } from "../../../../blocks/native-base/notice.tsx";
import { OptionRow } from "../../../../blocks/native-base/option-row.tsx";
import { PickRow } from "../../../../blocks/native-base/pick-row.tsx";
import { QuantityRow } from "../../../../blocks/native-base/quantity-row.tsx";
import { Screen } from "../../../../blocks/native-base/screen.tsx";
import { Sheet } from "../../../../blocks/native-base/sheet.tsx";
import { t } from "./messages/en";

export interface NewTransferViewQuantityRow
  extends Pick<
    ComponentProps<typeof QuantityRow>,
    "stepperOnChange" | "stepperCaption" | "stepperLabel" | "value"
  > {
  id: string;
  detail: string;
  title: string;
  divider: boolean;
}

export interface NewTransferViewQuantityRow2
  extends Pick<
    ComponentProps<typeof QuantityRow>,
    "stepperOnChange" | "stepperCaption" | "stepperLabel" | "value"
  > {
  id: string;
  detail?: string;
  title: string;
  mark?: string;
  divider: boolean;
  hasDetail: boolean;
  hasMark: boolean;
}

export interface NewTransferViewItemRow extends Pick<ComponentProps<typeof ItemRow>, "onPress"> {
  id: string;
  attention?: string;
  detail: string;
  status: string;
  title: string;
  divider: boolean;
  hasAttention: boolean;
}

export interface NewTransferViewOptionRow
  extends Pick<ComponentProps<typeof OptionRow>, "onPress"> {
  id: string;
  detail: string;
  title: string;
  selected: boolean;
  divider: boolean;
}

export interface NewTransferViewProps {
  more?: boolean;
  sent?: boolean;
  chooseWhere?: boolean;
  detail: string;
  value: string;
  detail2: string;
  value2: string;
  count: ComponentProps<typeof GroupHeading>["count"];
  title: string;
  title2: string;
  quantityRows: NewTransferViewQuantityRow[];
  parts: string;
  place: string;
  quantityRows2: NewTransferViewQuantityRow2[];
  status: string;
  count2: ComponentProps<typeof GroupHeading>["count"];
  status2: string;
  count3: ComponentProps<typeof GroupHeading>["count"];
  itemRows: NewTransferViewItemRow[];
  action: string;
  message: string;
  optionRows: NewTransferViewOptionRow[];
  transfersBack: ComponentProps<typeof BackHeader>["onBack"];
  fromPress: ComponentProps<typeof PickRow>["onPress"];
  toPress: ComponentProps<typeof PickRow>["onPress"];
  addPress: ComponentProps<typeof Button>["onPress"];
  nativeItemRowPress: ComponentProps<typeof ItemRow>["onPress"];
  nativeItemRowPress2: ComponentProps<typeof ItemRow>["onPress"];
  nativeNoticeBarNoticeOnAction: ComponentProps<typeof NoticeBar>["noticeOnAction"];
  sendPress: ComponentProps<typeof Button>["onPress"];
  newPress: ComponentProps<typeof Button>["onPress"];
  sendToClose: ComponentProps<typeof Sheet>["onClose"];
  sendToOpenChange: ComponentProps<typeof Sheet>["onOpenChange"];
}

export function NewTransferView({
  more = false,
  sent = false,
  chooseWhere = false,
  detail,
  value,
  detail2,
  value2,
  count,
  title,
  title2,
  quantityRows,
  parts,
  place,
  quantityRows2,
  status,
  count2,
  status2,
  count3,
  itemRows,
  action,
  message,
  optionRows,
  transfersBack,
  fromPress,
  toPress,
  addPress,
  nativeItemRowPress,
  nativeItemRowPress2,
  nativeNoticeBarNoticeOnAction,
  sendPress,
  newPress,
  sendToClose,
  sendToOpenChange,
}: NewTransferViewProps) {
  return (
    <View style={styles.root}>
      {!more && !sent && !chooseWhere ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <BackHeader
                    back={t("trade.transfer.back.transfers")}
                    onBack={transfersBack}
                    title={t("trade.transfer.header.newTransfer")}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {
                      <>
                        <View style={{ alignSelf: "stretch" }}>
                          <PickRow
                            label={t("trade.transfers.form.from")}
                            value={value}
                            hasDetail
                            detail={detail}
                            divider={false}
                            onPress={fromPress}
                          />
                        </View>
                        <View style={{ alignSelf: "stretch" }}>
                          <PickRow
                            label={t("trade.transfer.pick.to")}
                            value={value2}
                            hasDetail
                            detail={detail2}
                            divider
                            onPress={toPress}
                          />
                        </View>
                      </>
                    }
                  </List>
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
                <View style={{ alignSelf: "stretch" }}>
                  <Button label={t("trade.transfer.new.add")} quiet onPress={addPress} />
                </View>
              </>
            }
          </Screen>
        </View>
      ) : more ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <BackHeader
                    back={t("trade.transfer.back.transfers")}
                    onBack={transfersBack}
                    title={t("trade.transfer.header.newTransfer")}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {
                      <>
                        <View style={{ alignSelf: "stretch" }}>
                          <PickRow
                            label={t("trade.transfer.pick.from")}
                            value={value}
                            hasDetail
                            detail={detail}
                            divider={false}
                            onPress={fromPress}
                          />
                        </View>
                        <View style={{ alignSelf: "stretch" }}>
                          <PickRow
                            label={t("trade.transfer.pick.to")}
                            value={value2}
                            hasDetail
                            detail={detail2}
                            divider
                            onPress={toPress}
                          />
                        </View>
                      </>
                    }
                  </List>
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
                    {quantityRows2.map((quantityRow) => (
                      <View key={quantityRow.id} style={{ alignSelf: "stretch" }}>
                        <QuantityRow
                          title={quantityRow.title}
                          hasMark={quantityRow.hasMark}
                          mark={quantityRow.mark}
                          hasDetail={quantityRow.hasDetail}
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
                <View style={{ alignSelf: "stretch" }}>
                  <Button label={t("trade.transfer.new.add")} quiet onPress={addPress} />
                </View>
              </>
            }
          </Screen>
        </View>
      ) : sent ? (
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
                          title={title2}
                          hasAttention={false}
                          hasDetail
                          detail={detail2}
                          hasStatus
                          strongStatus={false}
                          status={status2}
                          divider={false}
                          onPress={nativeItemRowPress2}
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
      ) : (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <BackHeader
                    back={t("trade.transfer.back.transfers")}
                    onBack={transfersBack}
                    title={t("trade.transfer.header.newTransfer")}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {
                      <>
                        <View style={{ alignSelf: "stretch" }}>
                          <PickRow
                            label={t("trade.transfer.pick.from")}
                            value={value}
                            hasDetail
                            detail={detail}
                            divider={false}
                            onPress={fromPress}
                          />
                        </View>
                        <View style={{ alignSelf: "stretch" }}>
                          <PickRow
                            label={t("trade.transfer.pick.to")}
                            value={value2}
                            hasDetail
                            detail={detail2}
                            divider
                            onPress={toPress}
                          />
                        </View>
                      </>
                    }
                  </List>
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
                <View style={{ alignSelf: "stretch" }}>
                  <Button label={t("trade.transfer.new.add")} quiet onPress={addPress} />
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
      {(!more && !sent && !chooseWhere) || (!more && !sent && chooseWhere) ? (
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
      ) : more ? (
        <View style={{ alignSelf: "stretch" }}>
          <ActionBar
            hasLine={false}
            actions={
              <View style={{ alignSelf: "stretch" }}>
                <Button
                  label={t("trade.transfer.new.send", { parts, place })}
                  disabled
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
      {chooseWhere && (
        <Sheet
          open
          onOpenChange={sendToOpenChange}
          title={t("trade.transfer.sheet.sendTo")}
          onClose={sendToClose}
        >
          {
            <View style={{ alignSelf: "stretch" }}>
              <List>
                {optionRows.map((optionRow) => (
                  <View key={optionRow.id} style={{ alignSelf: "stretch" }}>
                    <OptionRow
                      selected={optionRow.selected}
                      title={optionRow.title}
                      hasDetail
                      detail={optionRow.detail}
                      divider={optionRow.divider}
                      onPress={optionRow.onPress}
                    />
                  </View>
                ))}
              </List>
            </View>
          }
        </Sheet>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
});
