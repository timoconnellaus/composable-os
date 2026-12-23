import type { ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { ActionBar } from "../../../../blocks/native-base/action-bar.tsx";
import { BackHeader } from "../../../../blocks/native-base/back-header.tsx";
import { Button } from "../../../../blocks/native-base/button.tsx";
import { CheckRow } from "../../../../blocks/native-base/check-row.tsx";
import { GroupHeading } from "../../../../blocks/native-base/group-heading.tsx";
import { ItemRow } from "../../../../blocks/native-base/item-row.tsx";
import { List } from "../../../../blocks/native-base/list.tsx";
import { Banner, NoticeBar } from "../../../../blocks/native-base/notice.tsx";
import { QuantityRow } from "../../../../blocks/native-base/quantity-row.tsx";
import { Screen } from "../../../../blocks/native-base/screen.tsx";
import { Sheet } from "../../../../blocks/native-base/sheet.tsx";
import { Stepper } from "../../../../blocks/native-base/stepper.tsx";
import { Text } from "../../../../blocks/native-base/text.tsx";
import { t } from "./messages/en";

export interface DeliveryViewCheckRow extends Pick<ComponentProps<typeof CheckRow>, "onPress"> {
  id: string;
  quantity: ComponentProps<typeof CheckRow>["quantity"];
  title: string;
  mark?: string;
  detail?: string;
  state: NonNullable<ComponentProps<typeof CheckRow>["state"]>;
  divider: boolean;
  hasDetail: boolean;
}

export interface DeliveryViewItemRow extends Pick<ComponentProps<typeof ItemRow>, "onPress"> {
  id: string;
  attention?: string;
  detail: string;
  status: string;
  title: string;
  divider: boolean;
  hasAttention: boolean;
}

export interface DeliveryViewProps {
  received?: boolean;
  line?: boolean;
  checked?: boolean;
  noSignal?: boolean;
  number: number;
  day: string;
  title: string;
  checked2: number;
  total: number;
  detail: string;
  checkRows: DeliveryViewCheckRow[];
  count: number;
  count2: ComponentProps<typeof GroupHeading>["count"];
  status: string;
  count3: ComponentProps<typeof GroupHeading>["count"];
  detail3: string;
  itemRows: DeliveryViewItemRow[];
  action: string;
  message: string;
  count4: number;
  value: ComponentProps<typeof Stepper>["value"];
  value2: number;
  arrived: number;
  damaged: number;
  title11: string;
  place: string;
  name: string;
  part: string;
  deliveriesBack: ComponentProps<typeof BackHeader>["onBack"];
  addPartPress: ComponentProps<typeof Button>["onPress"];
  nativeItemRowPress: ComponentProps<typeof ItemRow>["onPress"];
  nativeNoticeBarNoticeOnAction: ComponentProps<typeof NoticeBar>["noticeOnAction"];
  checkMorePress: ComponentProps<typeof Button>["onPress"];
  unlistedPress: ComponentProps<typeof Button>["onPress"];
  receivePress: ComponentProps<typeof Button>["onPress"];
  ofChange: ComponentProps<typeof Stepper>["onChange"];
  ofLabel: ComponentProps<typeof Stepper>["label"];
  damagedStepperOnChange: ComponentProps<typeof QuantityRow>["stepperOnChange"];
  damagedStepperCaption: ComponentProps<typeof QuantityRow>["stepperCaption"];
  damagedStepperLabel: ComponentProps<typeof QuantityRow>["stepperLabel"];
  damagedValue: ComponentProps<typeof QuantityRow>["value"];
  savePress: ComponentProps<typeof Button>["onPress"];
  sheetClose: ComponentProps<typeof Sheet>["onClose"];
  sheetOpenChange: ComponentProps<typeof Sheet>["onOpenChange"];
}

export function DeliveryView({
  received = false,
  line = false,
  checked = false,
  noSignal = false,
  number,
  day,
  title,
  checked2,
  total,
  detail,
  checkRows,
  count,
  count2,
  status,
  count3,
  detail3,
  itemRows,
  action,
  message,
  count4,
  value,
  value2,
  arrived,
  damaged,
  title11,
  place,
  name,
  part,
  deliveriesBack,
  addPartPress,
  nativeItemRowPress,
  nativeNoticeBarNoticeOnAction,
  checkMorePress,
  unlistedPress,
  receivePress,
  ofChange,
  ofLabel,
  damagedStepperOnChange,
  damagedStepperCaption,
  damagedStepperLabel,
  damagedValue,
  savePress,
  sheetClose,
  sheetOpenChange,
}: DeliveryViewProps) {
  return (
    <View style={styles.root}>
      {(!received && !line && !checked && !noSignal) ||
      (!received && line && !checked && !noSignal) ||
      (!received && !line && checked && !noSignal) ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <BackHeader
                    back={t("trade.delivery.back.deliveries")}
                    onBack={deliveriesBack}
                    title={title}
                    line={t("trade.delivery.back.orderDue", { number, day })}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Text size="body" tone="default" weight="regular">
                    {t("trade.delivery.partsChecked", { checked: checked2, total })}
                  </Text>
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {checkRows.map((checkRow) => (
                      <View key={checkRow.id} style={{ alignSelf: "stretch" }}>
                        <CheckRow
                          state={checkRow.state}
                          quantity={checkRow.quantity}
                          title={checkRow.title}
                          hasDetail={checkRow.hasDetail}
                          detail={checkRow.detail}
                          mark={checkRow.mark}
                          divider={checkRow.divider}
                          onPress={checkRow.onPress}
                        />
                      </View>
                    ))}
                  </List>
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Button label={t("trade.delivery.open.addPart")} quiet onPress={addPartPress} />
                </View>
              </>
            }
          </Screen>
        </View>
      ) : received ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen title={t("trade.app.title.deliveries")}>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <GroupHeading
                    tone="default"
                    label={t("trade.delivery.group.deliveriesDue")}
                    hasCount
                    count={count2}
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
                    label={t("trade.delivery.group.deliveriesReceived")}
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
                    back={t("trade.delivery.back.deliveries")}
                    onBack={deliveriesBack}
                    title={title}
                    line={t("trade.delivery.back.orderDue", { number, day })}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Banner tone="attention" message={t("trade.delivery.banner.notReceived")} />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Text size="body" tone="default" weight="regular">
                    {t("trade.delivery.partsChecked", { checked: checked2, total })}
                  </Text>
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {checkRows.map((checkRow) => (
                      <View key={checkRow.id} style={{ alignSelf: "stretch" }}>
                        <CheckRow
                          state={checkRow.state}
                          quantity={checkRow.quantity}
                          title={checkRow.title}
                          hasDetail={checkRow.hasDetail}
                          detail={checkRow.detail}
                          mark={checkRow.mark}
                          divider={checkRow.divider}
                          onPress={checkRow.onPress}
                        />
                      </View>
                    ))}
                  </List>
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Button label={t("trade.delivery.open.addPart")} quiet onPress={addPartPress} />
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
      {(!received && !line && !checked && !noSignal) ||
      (!received && line && !checked && !noSignal) ? (
        <View style={{ alignSelf: "stretch" }}>
          <ActionBar
            hasLine={false}
            actions={
              <View style={{ alignSelf: "stretch" }}>
                <Button
                  label={t("trade.delivery.open.checkMore", { count })}
                  disabled
                  size="large"
                  onPress={checkMorePress}
                />
              </View>
            }
          />
        </View>
      ) : received ? (
        <View style={{ alignSelf: "stretch" }}>
          <ActionBar
            hasLine={false}
            actions={
              <View style={{ alignSelf: "stretch" }}>
                <Button
                  label={t("trade.delivery.unlisted")}
                  quiet
                  size="large"
                  onPress={unlistedPress}
                />
              </View>
            }
          />
        </View>
      ) : (
        <View style={{ alignSelf: "stretch" }}>
          <ActionBar
            hasLine
            line={t("trade.delivery.actionBar.toldDamaged", { name, count: count4, part, damaged })}
            actions={
              <View style={{ alignSelf: "stretch" }}>
                <Button
                  label={t("trade.delivery.open.receive", { count, place })}
                  size="large"
                  onPress={receivePress}
                />
              </View>
            }
          />
        </View>
      )}
      {line && (
        <Sheet open onOpenChange={sheetOpenChange} title={title11} onClose={sheetClose}>
          {
            <>
              <View style={{ alignSelf: "stretch" }}>
                <Stepper
                  label={ofLabel}
                  value={value}
                  size="large"
                  caption={t("trade.delivery.line.of", { count: count4 })}
                  onChange={ofChange}
                />
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <List>
                  {
                    <View style={{ alignSelf: "stretch" }}>
                      <QuantityRow
                        title={t("trade.delivery.damaged")}
                        hasMark={false}
                        hasDetail
                        detail={detail3}
                        divider={false}
                        value={damagedValue}
                        stepperLabel={damagedStepperLabel}
                        stepperCaption={damagedStepperCaption}
                        stepperOnChange={damagedStepperOnChange}
                      />
                    </View>
                  }
                </List>
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <Button
                  label={t("trade.delivery.line.save", { arrived, damaged })}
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
