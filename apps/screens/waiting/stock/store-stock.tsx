import type { ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { EmptyState } from "../../../../blocks/native-base/empty-state.tsx";
import { Fact } from "../../../../blocks/native-base/fact.tsx";
import { GroupHeading } from "../../../../blocks/native-base/group-heading.tsx";
import { List } from "../../../../blocks/native-base/list.tsx";
import { Banner } from "../../../../blocks/native-base/notice.tsx";
import { Screen } from "../../../../blocks/native-base/screen.tsx";
import { SearchField } from "../../../../blocks/native-base/search-field.tsx";
import { Sheet } from "../../../../blocks/native-base/sheet.tsx";
import { StockRow } from "../../../../blocks/native-base/stock-row.tsx";
import { Text } from "../../../../blocks/native-base/text.tsx";
import { t } from "./messages/en";

export interface StoreStockViewStockRow {
  id: string;
  detail: string;
  quantity: ComponentProps<typeof StockRow>["quantity"];
  title: string;
  divider: boolean;
}

export interface StoreStockViewStockRow2 {
  id: string;
  quantity: ComponentProps<typeof StockRow>["quantity"];
  title: string;
  detail?: string;
  divider: boolean;
  hasDetail: boolean;
}

export interface StoreStockViewStockRow3 {
  id: string;
  quantity: ComponentProps<typeof StockRow>["quantity"];
  title: string;
  divider: boolean;
}

export interface StoreStockViewFact {
  id: string;
  label: string;
  value: ComponentProps<typeof Fact>["value"];
  divider: boolean;
}

export interface StoreStockViewProps {
  nothingBelow?: boolean;
  search?: boolean;
  noMatch?: boolean;
  noSignal?: boolean;
  empty?: boolean;
  partOpen?: boolean;
  count: ComponentProps<typeof GroupHeading>["count"];
  stockRows: StoreStockViewStockRow[];
  count2: ComponentProps<typeof GroupHeading>["count"];
  stockRows2: StoreStockViewStockRow2[];
  count3: number;
  place: string;
  query: string;
  stockRows3: StoreStockViewStockRow3[];
  when: string;
  minimum: string;
  facts: StoreStockViewFact[];
  lastDelivery: string;
  title20: string;
  placeholderChangeText: ComponentProps<typeof SearchField>["onChangeText"];
  nativeSearchFieldChangeText: ComponentProps<typeof SearchField>["onChangeText"];
  titleAction: ComponentProps<typeof EmptyState>["action"];
  sheetClose: ComponentProps<typeof Sheet>["onClose"];
  sheetOpenChange: ComponentProps<typeof Sheet>["onOpenChange"];
}

export function StoreStockView({
  nothingBelow = false,
  search = false,
  noMatch = false,
  noSignal = false,
  empty = false,
  partOpen = false,
  count,
  stockRows,
  count2,
  stockRows2,
  count3,
  place,
  query,
  stockRows3,
  when,
  minimum,
  facts,
  lastDelivery,
  title20,
  placeholderChangeText,
  nativeSearchFieldChangeText,
  titleAction,
  sheetClose,
  sheetOpenChange,
}: StoreStockViewProps) {
  return (
    <View style={styles.root}>
      {(!nothingBelow && !search && !noMatch && !noSignal && !empty && !partOpen) ||
      (!nothingBelow && !search && !noMatch && !noSignal && !empty && partOpen) ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen title={t("trade.app.title.stock")}>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <GroupHeading
                    tone="default"
                    label={t("trade.warehouseStock.group.belowMinimum")}
                    hasCount
                    count={count}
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
                <View style={{ alignSelf: "stretch" }}>
                  <SearchField
                    label={t("trade.warehouseStock.search.placeholder")}
                    onChangeText={placeholderChangeText}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <GroupHeading
                    tone="default"
                    label={t("trade.warehouseStock.group.allParts")}
                    hasCount
                    count={count2}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {stockRows2.map((stockRow) => (
                      <View key={stockRow.id} style={{ alignSelf: "stretch" }}>
                        <StockRow
                          level="none"
                          title={stockRow.title}
                          hasMark={false}
                          hasDetail={stockRow.hasDetail}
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
      ) : nothingBelow ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen title={t("trade.app.title.stock")}>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <Text size="body" tone="default" weight="regular">
                    {t("trade.warehouseStock.noneBelowMinimum", { count: count3, place })}
                  </Text>
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <SearchField
                    label={t("trade.warehouseStock.search.placeholder")}
                    onChangeText={placeholderChangeText}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <GroupHeading
                    tone="default"
                    label={t("trade.warehouseStock.group.allParts")}
                    hasCount
                    count={count}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {stockRows2.map((stockRow) => (
                      <View key={stockRow.id} style={{ alignSelf: "stretch" }}>
                        <StockRow
                          level="none"
                          title={stockRow.title}
                          hasMark={false}
                          hasDetail={stockRow.hasDetail}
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
      ) : search ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen title={t("trade.app.title.stock")}>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <SearchField value={query} onChangeText={nativeSearchFieldChangeText} />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <GroupHeading
                    tone="default"
                    label={t("trade.warehouseStock.group.partsFound")}
                    hasCount
                    count={count}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {stockRows3.map((stockRow) => (
                      <View key={stockRow.id} style={{ alignSelf: "stretch" }}>
                        <StockRow
                          level="none"
                          title={stockRow.title}
                          hasMark={false}
                          hasDetail={false}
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
      ) : noMatch ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen title={t("trade.app.title.stock")}>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <SearchField value={query} onChangeText={nativeSearchFieldChangeText} />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Text size="body" tone="default" weight="regular">
                    {t("trade.warehouseStock.noMatch")}
                  </Text>
                </View>
              </>
            }
          </Screen>
        </View>
      ) : noSignal ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen title={t("trade.app.title.stock")}>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <Banner
                    tone="quiet"
                    message={t("trade.warehouseStock.banner.noSignalStock", { when })}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <GroupHeading
                    tone="default"
                    label={t("trade.warehouseStock.group.belowMinimum")}
                    hasCount
                    count={count}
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
                <View style={{ alignSelf: "stretch" }}>
                  <SearchField
                    label={t("trade.warehouseStock.search.placeholder")}
                    onChangeText={placeholderChangeText}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <GroupHeading
                    tone="default"
                    label={t("trade.warehouseStock.group.allParts")}
                    hasCount
                    count={count2}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {stockRows2.map((stockRow) => (
                      <View key={stockRow.id} style={{ alignSelf: "stretch" }}>
                        <StockRow
                          level="none"
                          title={stockRow.title}
                          hasMark={false}
                          hasDetail={stockRow.hasDetail}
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
      ) : (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen title={t("trade.app.title.stock")}>
            {
              <View style={{ alignSelf: "stretch" }}>
                <EmptyState title={t("trade.warehouseStock.empty.title")} action={titleAction} />
              </View>
            }
          </Screen>
        </View>
      )}
      {partOpen && (
        <Sheet open onOpenChange={sheetOpenChange} title={title20} onClose={sheetClose}>
          {
            <>
              <View style={{ alignSelf: "stretch" }}>
                <Text size="body" tone="muted" weight="regular">
                  {minimum}
                </Text>
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <List>
                  {facts.map((fact) => (
                    <View key={fact.id} style={{ alignSelf: "stretch" }}>
                      <Fact label={fact.label} value={fact.value} divider={fact.divider} />
                    </View>
                  ))}
                </List>
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <Text size="body" tone="default" weight="regular">
                  {lastDelivery}
                </Text>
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
