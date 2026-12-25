import type { ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { Button } from "../../../../blocks/native-base/button.tsx";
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

export interface VanStockViewStockRow {
  id: string;
  quantity: ComponentProps<typeof StockRow>["quantity"];
  title: string;
  detail?: string;
  divider: boolean;
  hasDetail: boolean;
}

export interface VanStockViewStockRow2 {
  id: string;
  quantity: ComponentProps<typeof StockRow>["quantity"];
  title: string;
  divider: boolean;
}

export interface VanStockViewFact {
  id: string;
  label: string;
  value: string;
  divider: boolean;
}

export interface VanStockViewProps {
  nothingBelow?: boolean;
  searchVan?: boolean;
  searchElsewhere?: boolean;
  noSignal?: boolean;
  empty?: boolean;
  partOpen?: boolean;
  count: ComponentProps<typeof GroupHeading>["count"];
  detail: string;
  mark: string;
  quantity: ComponentProps<typeof StockRow>["quantity"];
  title: string;
  count2: ComponentProps<typeof GroupHeading>["count"];
  stockRows: VanStockViewStockRow[];
  count3: number;
  place: string;
  query: string;
  stockRows2: VanStockViewStockRow2[];
  search: string;
  when: string;
  minimum: string;
  facts: VanStockViewFact[];
  detail7: string;
  title18: string;
  placeholderChangeText: ComponentProps<typeof SearchField>["onChangeText"];
  nativeSearchFieldChangeText: ComponentProps<typeof SearchField>["onChangeText"];
  titleAction: ComponentProps<typeof EmptyState>["action"];
  receivePress: ComponentProps<typeof Button>["onPress"];
  sheetClose: ComponentProps<typeof Sheet>["onClose"];
  sheetOpenChange: ComponentProps<typeof Sheet>["onOpenChange"];
}

export function VanStockView({
  nothingBelow = false,
  searchVan = false,
  searchElsewhere = false,
  noSignal = false,
  empty = false,
  partOpen = false,
  count,
  detail,
  mark,
  quantity,
  title,
  count2,
  stockRows,
  count3,
  place,
  query,
  stockRows2,
  search,
  when,
  minimum,
  facts,
  detail7,
  title18,
  placeholderChangeText,
  nativeSearchFieldChangeText,
  titleAction,
  receivePress,
  sheetClose,
  sheetOpenChange,
}: VanStockViewProps) {
  return (
    <View style={styles.root}>
      {(!nothingBelow && !searchVan && !searchElsewhere && !noSignal && !empty && !partOpen) ||
      (!nothingBelow && !searchVan && !searchElsewhere && !noSignal && !empty && partOpen) ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen title={t("trade.app.title.vanStock")}>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <GroupHeading
                    tone="default"
                    label={t("trade.vanStock.group.belowMinimum")}
                    hasCount
                    count={count}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {
                      <View style={{ alignSelf: "stretch" }}>
                        <StockRow
                          level="none"
                          title={title}
                          hasMark
                          mark={mark}
                          hasDetail
                          detail={detail}
                          quantity={quantity}
                          hasUnit={false}
                          divider={false}
                        />
                      </View>
                    }
                  </List>
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <SearchField
                    label={t("trade.vanStock.search.placeholder")}
                    onChangeText={placeholderChangeText}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <GroupHeading
                    tone="default"
                    label={t("trade.vanStock.group.allParts")}
                    hasCount
                    count={count2}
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
          <Screen title={t("trade.app.title.vanStock")}>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <Text size="body" tone="default" weight="regular">
                    {t("trade.vanStock.noneBelowMinimum", { count: count3, place })}
                  </Text>
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <SearchField
                    label={t("trade.vanStock.search.placeholder")}
                    onChangeText={placeholderChangeText}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <GroupHeading
                    tone="default"
                    label={t("trade.vanStock.group.allParts")}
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
      ) : searchVan ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen title={t("trade.app.title.vanStock")}>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <SearchField value={query} onChangeText={nativeSearchFieldChangeText} />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <GroupHeading
                    tone="default"
                    label={t("trade.vanStock.group.inPlace", { place })}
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
      ) : searchElsewhere ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen title={t("trade.app.title.vanStock")}>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <SearchField value={query} onChangeText={nativeSearchFieldChangeText} />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Text size="body" tone="default" weight="regular">
                    {t("trade.vanStock.noMatch", { place, search })}
                  </Text>
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <GroupHeading
                    tone="default"
                    label={t("trade.vanStock.group.inOtherPlaces")}
                    hasCount
                    count={count}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {
                      <View style={{ alignSelf: "stretch" }}>
                        <StockRow
                          level="none"
                          title={title}
                          hasMark={false}
                          hasDetail
                          detail={detail}
                          quantity={quantity}
                          hasUnit={false}
                          divider={false}
                        />
                      </View>
                    }
                  </List>
                </View>
              </>
            }
          </Screen>
        </View>
      ) : noSignal ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen title={t("trade.app.title.vanStock")}>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <Banner
                    tone="quiet"
                    message={t("trade.vanStock.banner.noSignalStock", { when })}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <GroupHeading
                    tone="default"
                    label={t("trade.vanStock.group.belowMinimum")}
                    hasCount
                    count={count}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {
                      <View style={{ alignSelf: "stretch" }}>
                        <StockRow
                          level="none"
                          title={title}
                          hasMark
                          mark={mark}
                          hasDetail
                          detail={detail}
                          quantity={quantity}
                          hasUnit={false}
                          divider={false}
                        />
                      </View>
                    }
                  </List>
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <SearchField
                    label={t("trade.vanStock.search.placeholder")}
                    onChangeText={placeholderChangeText}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <GroupHeading
                    tone="default"
                    label={t("trade.vanStock.group.allParts")}
                    hasCount
                    count={count2}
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
          <Screen title={t("trade.app.title.vanStock")}>
            {
              <View style={{ alignSelf: "stretch" }}>
                <EmptyState
                  title={t("trade.vanStock.empty.title", { place })}
                  action={titleAction}
                />
              </View>
            }
          </Screen>
        </View>
      )}
      {partOpen && (
        <Sheet open onOpenChange={sheetOpenChange} title={title18} onClose={sheetClose}>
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
                  {detail7}
                </Text>
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <Button
                  label={t("trade.vanStock.part.receive", { count: count3, place })}
                  size="large"
                  onPress={receivePress}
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
