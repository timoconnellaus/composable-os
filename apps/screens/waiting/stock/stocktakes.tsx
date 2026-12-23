import type { ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { ActionBar } from "../../../../blocks/native-base/action-bar.tsx";
import { Button } from "../../../../blocks/native-base/button.tsx";
import { EmptyState } from "../../../../blocks/native-base/empty-state.tsx";
import { GroupHeading } from "../../../../blocks/native-base/group-heading.tsx";
import { ItemRow } from "../../../../blocks/native-base/item-row.tsx";
import { List } from "../../../../blocks/native-base/list.tsx";
import { OptionRow } from "../../../../blocks/native-base/option-row.tsx";
import { Screen } from "../../../../blocks/native-base/screen.tsx";
import { Sheet } from "../../../../blocks/native-base/sheet.tsx";
import { Text } from "../../../../blocks/native-base/text.tsx";
import { t } from "./messages/en";

export interface StocktakesViewItemRow extends Pick<ComponentProps<typeof ItemRow>, "onPress"> {
  id: string;
  detail: string;
  status: string;
  title: string;
  divider: boolean;
}

export interface StocktakesViewOptionRow extends Pick<ComponentProps<typeof OptionRow>, "onPress"> {
  id: string;
  detail: string;
  title: string;
  selected: boolean;
  divider: boolean;
}

export interface StocktakesViewProps {
  none?: boolean;
  newStocktake?: boolean;
  count: ComponentProps<typeof GroupHeading>["count"];
  detail: string;
  status: string;
  title: string;
  count2: ComponentProps<typeof GroupHeading>["count"];
  itemRows: StocktakesViewItemRow[];
  optionRows: StocktakesViewOptionRow[];
  name: string;
  nativeItemRowPress: ComponentProps<typeof ItemRow>["onPress"];
  titleAction: ComponentProps<typeof EmptyState>["action"];
  newPress: ComponentProps<typeof Button>["onPress"];
  startPress: ComponentProps<typeof Button>["onPress"];
  newStocktakeClose: ComponentProps<typeof Sheet>["onClose"];
  newStocktakeOpenChange: ComponentProps<typeof Sheet>["onOpenChange"];
}

export function StocktakesView({
  none = false,
  newStocktake = false,
  count,
  detail,
  status,
  title,
  count2,
  itemRows,
  optionRows,
  name,
  nativeItemRowPress,
  titleAction,
  newPress,
  startPress,
  newStocktakeClose,
  newStocktakeOpenChange,
}: StocktakesViewProps) {
  return (
    <View style={styles.root}>
      {!none ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen title={t("trade.app.title.stocktakes")}>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <GroupHeading
                    tone="default"
                    label={t("trade.stockTakes.group.notFinished")}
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
                    label={t("trade.stockTakes.group.finished")}
                    hasCount
                    count={count2}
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
              </>
            }
          </Screen>
        </View>
      ) : (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen title={t("trade.app.title.stocktakes")}>
            {
              <View style={{ alignSelf: "stretch" }}>
                <EmptyState title={t("trade.stockTake.empty.title")} action={titleAction} />
              </View>
            }
          </Screen>
        </View>
      )}
      {!none && (
        <View style={{ alignSelf: "stretch" }}>
          <ActionBar
            hasLine={false}
            actions={
              <View style={{ alignSelf: "stretch" }}>
                <Button label={t("trade.stockTake.new")} quiet size="large" onPress={newPress} />
              </View>
            }
          />
        </View>
      )}
      {newStocktake && (
        <Sheet
          open
          onOpenChange={newStocktakeOpenChange}
          title={t("trade.stockTake.sheet.newStocktake")}
          onClose={newStocktakeClose}
        >
          {
            <>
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
              <View style={{ alignSelf: "stretch" }}>
                <Text size="small" tone="muted" weight="regular">
                  {t("trade.stockTake.countedBy", { name })}
                </Text>
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <Button label={t("trade.stockTake.new.start")} size="large" onPress={startPress} />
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
