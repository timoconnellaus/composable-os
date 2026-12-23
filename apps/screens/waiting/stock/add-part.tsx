import { type ComponentProps, Fragment } from "react";
import { StyleSheet, View } from "react-native";
import { BackHeader } from "../../../../blocks/native-base/back-header.tsx";
import { Button } from "../../../../blocks/native-base/button.tsx";
import { GroupHeading } from "../../../../blocks/native-base/group-heading.tsx";
import { List } from "../../../../blocks/native-base/list.tsx";
import { Screen } from "../../../../blocks/native-base/screen.tsx";
import { SearchField } from "../../../../blocks/native-base/search-field.tsx";
import { Sheet } from "../../../../blocks/native-base/sheet.tsx";
import { Stepper } from "../../../../blocks/native-base/stepper.tsx";
import { StockRow } from "../../../../blocks/native-base/stock-row.tsx";
import { t } from "./messages/en";

export interface AddPartViewStockRow {
  id: string;
  quantity: ComponentProps<typeof StockRow>["quantity"];
  title: string;
  detail?: string;
  mark?: string;
  divider: boolean;
  hasDetail: boolean;
  hasMark: boolean;
}

export interface AddPartViewStockRow2 {
  id: string;
  quantity: ComponentProps<typeof StockRow>["quantity"];
  title: string;
  detail?: string;
  divider: boolean;
  hasDetail: boolean;
}

export interface AddPartViewGroupHeading {
  id: string;
  label: string;
  stockRows: AddPartViewStockRow[];
}

export interface AddPartViewStockRow3 {
  id: string;
  quantity: ComponentProps<typeof StockRow>["quantity"];
  title: string;
}

export interface AddPartViewProps {
  search?: boolean;
  setNumber?: boolean;
  more?: boolean;
  part: string;
  place: string;
  groupHeadings: AddPartViewGroupHeading[];
  query: string;
  count: ComponentProps<typeof GroupHeading>["count"];
  place2: string;
  stockRows3: AddPartViewStockRow3[];
  count2: number;
  van: string;
  value: ComponentProps<typeof Stepper>["value"];
  count3: number;
  title17: string;
  partsUsedBack: ComponentProps<typeof BackHeader>["onBack"];
  placeholderChangeText: ComponentProps<typeof SearchField>["onChangeText"];
  nativeSearchFieldChangeText: ComponentProps<typeof SearchField>["onChangeText"];
  inVanChange: ComponentProps<typeof Stepper>["onChange"];
  inVanLabel: ComponentProps<typeof Stepper>["label"];
  usePress: ComponentProps<typeof Button>["onPress"];
  sheetClose: ComponentProps<typeof Sheet>["onClose"];
  sheetOpenChange: ComponentProps<typeof Sheet>["onOpenChange"];
  noneLeftChange: ComponentProps<typeof Stepper>["onChange"];
  noneLeftLabel: ComponentProps<typeof Stepper>["label"];
}

export function AddPartView({
  search = false,
  setNumber = false,
  more = false,
  part,
  place,
  groupHeadings,
  query,
  count,
  place2,
  stockRows3,
  count2,
  van,
  value,
  count3,
  title17,
  partsUsedBack,
  placeholderChangeText,
  nativeSearchFieldChangeText,
  inVanChange,
  inVanLabel,
  usePress,
  sheetClose,
  sheetOpenChange,
  noneLeftChange,
  noneLeftLabel,
}: AddPartViewProps) {
  return (
    <View style={styles.root}>
      {!search ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <BackHeader
                    back={t("trade.usePart.back.partsUsed")}
                    onBack={partsUsedBack}
                    title={t("trade.usePart.header.addAPart")}
                    line={t("trade.usePart.back.fromPlace", { part, place })}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <SearchField
                    label={t("trade.usePart.search.placeholder")}
                    onChangeText={placeholderChangeText}
                  />
                </View>
                {groupHeadings.map((groupHeading) => (
                  <Fragment key={groupHeading.id}>
                    <View style={{ alignSelf: "stretch" }}>
                      <GroupHeading tone="default" label={groupHeading.label} hasCount={false} />
                    </View>
                    <View style={{ alignSelf: "stretch" }}>
                      <List>
                        {groupHeading.stockRows.map((stockRow) => (
                          <View key={stockRow.id} style={{ alignSelf: "stretch" }}>
                            <StockRow
                              level="none"
                              title={stockRow.title}
                              hasMark={stockRow.hasMark}
                              mark={stockRow.mark}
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
                  </Fragment>
                ))}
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
                    back={t("trade.usePart.back.partsUsed")}
                    onBack={partsUsedBack}
                    title={t("trade.usePart.header.addAPart")}
                    line={t("trade.usePart.back.fromPlace", { part, place })}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <SearchField value={query} onChangeText={nativeSearchFieldChangeText} />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <GroupHeading
                    tone="default"
                    label={t("trade.usePart.group.inPlace", { place: place2 })}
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
                          divider={false}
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
      {((!search && setNumber && !more) || (!search && !setNumber && more)) &&
        (setNumber ? (
          <Sheet open onOpenChange={sheetOpenChange} title={title17} onClose={sheetClose}>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <Stepper
                    label={inVanLabel}
                    value={value}
                    size="large"
                    caption={t("trade.usePart.number.inVan", { count: count2, van })}
                    onChange={inVanChange}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Button
                    label={t("trade.usePart.number.use", { count: count3 })}
                    size="large"
                    onPress={usePress}
                  />
                </View>
              </>
            }
          </Sheet>
        ) : (
          <Sheet open onOpenChange={sheetOpenChange} title={title17} onClose={sheetClose}>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <Stepper
                    label={noneLeftLabel}
                    value={value}
                    size="large"
                    caption={t("trade.usePart.number.noneLeft", { van })}
                    onChange={noneLeftChange}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Button
                    label={t("trade.usePart.number.use", { count: count2 })}
                    size="large"
                    onPress={usePress}
                  />
                </View>
              </>
            }
          </Sheet>
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
});
