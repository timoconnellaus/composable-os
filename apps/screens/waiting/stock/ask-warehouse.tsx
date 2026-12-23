import type { ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { ActionBar } from "../../../../blocks/native-base/action-bar.tsx";
import { BackHeader } from "../../../../blocks/native-base/back-header.tsx";
import { Button } from "../../../../blocks/native-base/button.tsx";
import { GroupHeading } from "../../../../blocks/native-base/group-heading.tsx";
import { List } from "../../../../blocks/native-base/list.tsx";
import { PickRow } from "../../../../blocks/native-base/pick-row.tsx";
import { QuantityRow } from "../../../../blocks/native-base/quantity-row.tsx";
import { Screen } from "../../../../blocks/native-base/screen.tsx";
import { t } from "./messages/en";

export interface AskWarehouseViewQuantityRow
  extends Pick<
    ComponentProps<typeof QuantityRow>,
    "stepperOnChange" | "stepperCaption" | "stepperLabel" | "value"
  > {
  id: string;
  detail: string;
  title: string;
  divider: boolean;
}

export interface AskWarehouseViewProps {
  detail: string;
  value: string;
  detail2: string;
  value2: string;
  count: ComponentProps<typeof GroupHeading>["count"];
  quantityRows: AskWarehouseViewQuantityRow[];
  place: string;
  count2: number;
  transfersBack: ComponentProps<typeof BackHeader>["onBack"];
  fromPress: ComponentProps<typeof PickRow>["onPress"];
  toPress: ComponentProps<typeof PickRow>["onPress"];
  addPress: ComponentProps<typeof Button>["onPress"];
  sendPress: ComponentProps<typeof Button>["onPress"];
}

export function AskWarehouseView({
  detail,
  value,
  detail2,
  value2,
  count,
  quantityRows,
  place,
  count2,
  transfersBack,
  fromPress,
  toPress,
  addPress,
  sendPress,
}: AskWarehouseViewProps) {
  return (
    <View style={styles.root}>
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
                  label={t("trade.transfer.group.partsToAskFor")}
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
      <View style={{ alignSelf: "stretch" }}>
        <ActionBar
          hasLine={false}
          actions={
            <View style={{ alignSelf: "stretch" }}>
              <Button
                label={t("trade.transfer.ask.send", { place, count: count2 })}
                size="large"
                onPress={sendPress}
              />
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
