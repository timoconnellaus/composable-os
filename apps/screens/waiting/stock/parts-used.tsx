import type { ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { ActionBar } from "../../../../blocks/native-base/action-bar.tsx";
import { BackHeader } from "../../../../blocks/native-base/back-header.tsx";
import { Button } from "../../../../blocks/native-base/button.tsx";
import { EmptyState } from "../../../../blocks/native-base/empty-state.tsx";
import { List } from "../../../../blocks/native-base/list.tsx";
import { Banner, NoticeBar } from "../../../../blocks/native-base/notice.tsx";
import { Screen } from "../../../../blocks/native-base/screen.tsx";
import { Sheet } from "../../../../blocks/native-base/sheet.tsx";
import { Stepper } from "../../../../blocks/native-base/stepper.tsx";
import { StockRow } from "../../../../blocks/native-base/stock-row.tsx";
import { t } from "./messages/en";

export interface PartsUsedViewStockRow {
  id: string;
  detail: string;
  quantity: ComponentProps<typeof StockRow>["quantity"];
  title: string;
  divider: boolean;
}

export interface PartsUsedViewProps {
  none?: boolean;
  used?: boolean;
  noSignal?: boolean;
  change?: boolean;
  backLabel: string;
  line: string;
  stockRows: PartsUsedViewStockRow[];
  action: string;
  message: string;
  unit: string;
  left: number;
  place: string;
  value: ComponentProps<typeof Stepper>["value"];
  count: number;
  title3: string;
  partsUsedBack: ComponentProps<typeof BackHeader>["onBack"];
  titleAction: ComponentProps<typeof EmptyState>["action"];
  nativeNoticeBarNoticeOnAction: ComponentProps<typeof NoticeBar>["noticeOnAction"];
  addPress: ComponentProps<typeof Button>["onPress"];
  onJobChange: ComponentProps<typeof Stepper>["onChange"];
  onJobLabel: ComponentProps<typeof Stepper>["label"];
  savePress: ComponentProps<typeof Button>["onPress"];
  removePress: ComponentProps<typeof Button>["onPress"];
  sheetClose: ComponentProps<typeof Sheet>["onClose"];
  sheetOpenChange: ComponentProps<typeof Sheet>["onOpenChange"];
}

export function PartsUsedView({
  none = false,
  used = false,
  noSignal = false,
  change = false,
  backLabel,
  line,
  stockRows,
  action,
  message,
  unit,
  left,
  place,
  value,
  count,
  title3,
  partsUsedBack,
  titleAction,
  nativeNoticeBarNoticeOnAction,
  addPress,
  onJobChange,
  onJobLabel,
  savePress,
  removePress,
  sheetClose,
  sheetOpenChange,
}: PartsUsedViewProps) {
  return (
    <View style={styles.root}>
      {(!none && !used && !noSignal && !change) ||
      (!none && used && !noSignal && !change) ||
      (!none && !used && !noSignal && change) ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <BackHeader
                    back={backLabel}
                    onBack={partsUsedBack}
                    title={t("trade.usePart.header.partsUsed")}
                    line={line}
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
      ) : none ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <BackHeader
                    back={backLabel}
                    onBack={partsUsedBack}
                    title={t("trade.usePart.header.partsUsed")}
                    line={line}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <EmptyState title={t("trade.usePart.empty.title")} action={titleAction} />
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
                    back={backLabel}
                    onBack={partsUsedBack}
                    title={t("trade.usePart.header.partsUsed")}
                    line={line}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Banner tone="quiet" message={t("trade.usePart.banner.noSignalPartsUsed")} />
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
      )}
      {((!none && used && !noSignal && !change) || (!none && !used && noSignal && !change)) && (
        <View style={{ alignSelf: "stretch" }}>
          <NoticeBar
            message={message}
            action={action}
            noticeOnAction={nativeNoticeBarNoticeOnAction}
          />
        </View>
      )}
      {!none && (
        <View style={{ alignSelf: "stretch" }}>
          <ActionBar
            hasLine={false}
            actions={
              <View style={{ alignSelf: "stretch" }}>
                <Button label={t("trade.usePart.add")} size="large" onPress={addPress} />
              </View>
            }
          />
        </View>
      )}
      {change && (
        <Sheet open onOpenChange={sheetOpenChange} title={title3} onClose={sheetClose}>
          {
            <>
              <View style={{ alignSelf: "stretch" }}>
                <Stepper
                  label={onJobLabel}
                  value={value}
                  size="large"
                  caption={t("trade.usePart.change.onJob", { unit, left, place })}
                  onChange={onJobChange}
                />
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <Button
                  label={t("trade.usePart.change.save", { count })}
                  size="large"
                  onPress={savePress}
                />
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <Button
                  label={t("trade.usePart.change.remove")}
                  quiet
                  size="large"
                  onPress={removePress}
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
