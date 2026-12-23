import type { ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { ActionBar } from "../../../../blocks/native-base/action-bar.tsx";
import { BackHeader } from "../../../../blocks/native-base/back-header.tsx";
import { Button } from "../../../../blocks/native-base/button.tsx";
import { List } from "../../../../blocks/native-base/list.tsx";
import { Screen } from "../../../../blocks/native-base/screen.tsx";
import { StockRow } from "../../../../blocks/native-base/stock-row.tsx";
import { t } from "./messages/en";

export interface SentTransferViewStockRow {
  id: string;
  detail: string;
  quantity: ComponentProps<typeof StockRow>["quantity"];
  title: string;
  divider: boolean;
}

export interface SentTransferViewProps {
  when: string;
  person: string;
  title: string;
  stockRows: SentTransferViewStockRow[];
  transfersBack: ComponentProps<typeof BackHeader>["onBack"];
  cancelPress: ComponentProps<typeof Button>["onPress"];
}

export function SentTransferView({
  when,
  person,
  title,
  stockRows,
  transfersBack,
  cancelPress,
}: SentTransferViewProps) {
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
                  title={title}
                  line={t("trade.transfer.back.sentToReceive", { when, person })}
                />
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <List>
                  {stockRows.map((stockRow) => (
                    <View key={stockRow.id} style={{ alignSelf: "stretch" }}>
                      <StockRow
                        level="none"
                        title={stockRow.title}
                        hasMark={false}
                        hasDetail
                        detail={stockRow.detail}
                        quantity={stockRow.quantity}
                        hasUnit={false}
                        divider={stockRow.divider}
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
          hasLine={false}
          actions={
            <View style={{ alignSelf: "stretch" }}>
              <Button
                label={t("trade.transfer.sent.cancel")}
                quiet
                size="large"
                onPress={cancelPress}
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
