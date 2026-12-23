import type { ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { ActionBar } from "../../../../blocks/native-base/action-bar.tsx";
import { BackHeader } from "../../../../blocks/native-base/back-header.tsx";
import { Button } from "../../../../blocks/native-base/button.tsx";
import { EmptyState } from "../../../../blocks/native-base/empty-state.tsx";
import { Field } from "../../../../blocks/native-base/field.tsx";
import { GroupHeading } from "../../../../blocks/native-base/group-heading.tsx";
import { ItemRow } from "../../../../blocks/native-base/item-row.tsx";
import { List } from "../../../../blocks/native-base/list.tsx";
import { PickRow } from "../../../../blocks/native-base/pick-row.tsx";
import { QuantityRow } from "../../../../blocks/native-base/quantity-row.tsx";
import { Screen } from "../../../../blocks/native-base/screen.tsx";
import { t } from "./messages/en";

export interface DeliveriesViewItemRow extends Pick<ComponentProps<typeof ItemRow>, "onPress"> {
  id: string;
  detail: string;
  status: string;
  title: string;
  divider: boolean;
}

export interface DeliveriesViewQuantityRow
  extends Pick<
    ComponentProps<typeof QuantityRow>,
    "stepperOnChange" | "stepperCaption" | "stepperLabel" | "value"
  > {
  id: string;
  title: string;
  divider: boolean;
}

export interface DeliveriesViewProps {
  none?: boolean;
  notListed?: boolean;
  count: ComponentProps<typeof GroupHeading>["count"];
  detail: string;
  itemRows: DeliveriesViewItemRow[];
  count2: ComponentProps<typeof GroupHeading>["count"];
  itemRows2: DeliveriesViewItemRow[];
  value: string;
  docketNumber: string;
  quantityRows: DeliveriesViewQuantityRow[];
  count3: number;
  place: string;
  titleAction: ComponentProps<typeof EmptyState>["action"];
  deliveriesBack: ComponentProps<typeof BackHeader>["onBack"];
  fromPress: ComponentProps<typeof PickRow>["onPress"];
  addPress: ComponentProps<typeof Button>["onPress"];
  unlistedPress: ComponentProps<typeof Button>["onPress"];
  receivePress: ComponentProps<typeof Button>["onPress"];
}

export function DeliveriesView({
  none = false,
  notListed = false,
  count,
  detail,
  itemRows,
  count2,
  itemRows2,
  value,
  docketNumber,
  quantityRows,
  count3,
  place,
  titleAction,
  deliveriesBack,
  fromPress,
  addPress,
  unlistedPress,
  receivePress,
}: DeliveriesViewProps) {
  return (
    <View style={styles.root}>
      {!none && !notListed ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen title={t("trade.app.title.deliveries")}>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <GroupHeading
                    tone="default"
                    label={t("trade.delivery.group.deliveriesDue")}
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
                    label={t("trade.delivery.group.deliveriesReceived")}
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
      ) : none ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen title={t("trade.app.title.deliveries")}>
            {
              <View style={{ alignSelf: "stretch" }}>
                <EmptyState title={t("trade.delivery.empty.title")} action={titleAction} />
              </View>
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
                    title={t("trade.delivery.header.newDelivery")}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {
                      <View style={{ alignSelf: "stretch" }}>
                        <PickRow
                          label={t("trade.delivery.pick.from")}
                          value={value}
                          hasDetail
                          detail={detail}
                          divider={false}
                          onPress={fromPress}
                        />
                      </View>
                    }
                  </List>
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Field
                    label={t("trade.delivery.field.suppliersDocketNumber")}
                    value={docketNumber}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <GroupHeading
                    tone="default"
                    label={t("trade.delivery.group.partsReceived")}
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
                          hasDetail={false}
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
                  <Button label={t("trade.delivery.new.add")} quiet onPress={addPress} />
                </View>
              </>
            }
          </Screen>
        </View>
      )}
      {!none &&
        (!notListed ? (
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
              hasLine={false}
              actions={
                <View style={{ alignSelf: "stretch" }}>
                  <Button
                    label={t("trade.delivery.new.receive", { count: count3, place })}
                    size="large"
                    onPress={receivePress}
                  />
                </View>
              }
            />
          </View>
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
});
