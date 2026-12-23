import { formatDay, formatDayTime } from "@composable-os/client";
import type { ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { ActionBar } from "../../../../blocks/native-base/action-bar.tsx";
import { BackHeader } from "../../../../blocks/native-base/back-header.tsx";
import { Button } from "../../../../blocks/native-base/button.tsx";
import { CountRow } from "../../../../blocks/native-base/count-row.tsx";
import { GroupHeading } from "../../../../blocks/native-base/group-heading.tsx";
import { Keypad } from "../../../../blocks/native-base/keypad.tsx";
import { List } from "../../../../blocks/native-base/list.tsx";
import { Banner, NoticeBar } from "../../../../blocks/native-base/notice.tsx";
import { Screen } from "../../../../blocks/native-base/screen.tsx";
import { Sheet } from "../../../../blocks/native-base/sheet.tsx";
import { Stepper } from "../../../../blocks/native-base/stepper.tsx";
import { StockRow } from "../../../../blocks/native-base/stock-row.tsx";
import { Text } from "../../../../blocks/native-base/text.tsx";
import { t } from "./messages/en";

export interface CountingViewCountRow extends Pick<ComponentProps<typeof CountRow>, "onPress"> {
  id: string;
  count?: ComponentProps<typeof CountRow>["count"];
  title: string;
  detail?: string;
  state: NonNullable<ComponentProps<typeof CountRow>["state"]>;
  divider: boolean;
  hasDetail: boolean;
}

export interface CountingViewCountRow2 extends Pick<ComponentProps<typeof CountRow>, "onPress"> {
  id: string;
  count: ComponentProps<typeof CountRow>["count"];
  title: string;
  detail?: string;
  divider: boolean;
  hasDetail: boolean;
}

export interface CountingViewProps {
  differences?: boolean;
  usedAfter?: boolean;
  finished?: boolean;
  enterCount?: boolean;
  allCounted?: boolean;
  when: string;
  timeZone: string | null;
  person: string;
  title: string;
  counted: number;
  total: number;
  title2: string;
  title3: string;
  detail: string;
  detail2: string;
  countRows: CountingViewCountRow[];
  count14: number;
  backLabel: string;
  days: string;
  count15: ComponentProps<typeof GroupHeading>["count"];
  mark: string;
  quantity: ComponentProps<typeof StockRow>["quantity"];
  count16: ComponentProps<typeof GroupHeading>["count"];
  mark2: string;
  quantity2: ComponentProps<typeof StockRow>["quantity"];
  place: string;
  name: string;
  count17: number;
  person2: string;
  part: string;
  when2: string;
  day: string;
  now: number;
  count18: number;
  action: string;
  message: string;
  value: ComponentProps<typeof Stepper>["value"];
  title18: string;
  countRows2: CountingViewCountRow2[];
  stocktakesBack: ComponentProps<typeof BackHeader>["onBack"];
  differencesBack: ComponentProps<typeof BackHeader>["onBack"];
  nativeNoticeBarNoticeOnAction: ComponentProps<typeof NoticeBar>["noticeOnAction"];
  countMorePress: ComponentProps<typeof Button>["onPress"];
  finishPress: ComponentProps<typeof Button>["onPress"];
  reviewPress: ComponentProps<typeof Button>["onPress"];
  countedChange: ComponentProps<typeof Stepper>["onChange"];
  countedLabel: ComponentProps<typeof Stepper>["label"];
  nativeKeypadDeleteLabel: ComponentProps<typeof Keypad>["deleteLabel"];
  nativeKeypadKey: ComponentProps<typeof Keypad>["onKey"];
  savePress: ComponentProps<typeof Button>["onPress"];
  sheetClose: ComponentProps<typeof Sheet>["onClose"];
  sheetOpenChange: ComponentProps<typeof Sheet>["onOpenChange"];
}

export function CountingView({
  differences = false,
  usedAfter = false,
  finished = false,
  enterCount = false,
  allCounted = false,
  when,
  timeZone,
  person,
  title,
  counted,
  total,
  title2,
  title3,
  detail,
  detail2,
  countRows,
  count14,
  backLabel,
  days,
  count15,
  mark,
  quantity,
  count16,
  mark2,
  quantity2,
  place,
  name,
  count17,
  person2,
  part,
  when2,
  day,
  now,
  count18,
  action,
  message,
  value,
  title18,
  countRows2,
  stocktakesBack,
  differencesBack,
  nativeNoticeBarNoticeOnAction,
  countMorePress,
  finishPress,
  reviewPress,
  countedChange,
  countedLabel,
  nativeKeypadDeleteLabel,
  nativeKeypadKey,
  savePress,
  sheetClose,
  sheetOpenChange,
}: CountingViewProps) {
  return (
    <View style={styles.root}>
      {(!differences && !usedAfter && !finished && !enterCount && !allCounted) ||
      (!differences && !usedAfter && !finished && enterCount && !allCounted) ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <BackHeader
                    back={t("trade.stockTake.back.stocktakes")}
                    onBack={stocktakesBack}
                    title={title}
                    line={t("trade.stockTake.back.started", {
                      when: formatDayTime(when, { weekday: "short", year: false, zone: timeZone }),
                      person,
                    })}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Text size="body" tone="default" weight="regular">
                    {t("trade.stockTake.partsCounted", { counted, total })}
                  </Text>
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {countRows.map((countRow) => (
                      <View key={countRow.id} style={{ alignSelf: "stretch" }}>
                        <CountRow
                          state={countRow.state}
                          title={countRow.title}
                          hasDetail={countRow.hasDetail}
                          detail={countRow.detail}
                          count={countRow.count}
                          divider={countRow.divider}
                          onPress={countRow.onPress}
                        />
                      </View>
                    ))}
                  </List>
                </View>
              </>
            }
          </Screen>
        </View>
      ) : differences ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <BackHeader
                    back={backLabel}
                    onBack={differencesBack}
                    title={t("trade.stockTake.header.differences")}
                    line={t("trade.stockTake.back.countedOn", { person, days })}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <GroupHeading
                    tone="default"
                    label={t("trade.stockTake.group.partsShort")}
                    hasCount
                    count={count15}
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
                  <GroupHeading
                    tone="default"
                    label={t("trade.stockTake.group.partsOver")}
                    hasCount
                    count={count16}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {
                      <View style={{ alignSelf: "stretch" }}>
                        <StockRow
                          level="none"
                          title={title2}
                          hasMark
                          mark={mark2}
                          hasDetail
                          detail={detail2}
                          quantity={quantity2}
                          hasUnit={false}
                          divider={false}
                        />
                      </View>
                    }
                  </List>
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Text size="body" tone="muted" weight="regular">
                    {t("trade.stockTake.othersAsRecorded", { count: count14 })}
                  </Text>
                </View>
              </>
            }
          </Screen>
        </View>
      ) : usedAfter ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <BackHeader
                    back={backLabel}
                    onBack={differencesBack}
                    title={t("trade.stockTake.header.differences")}
                    line={t("trade.stockTake.back.countedOn", { person, days })}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Banner
                    tone="attention"
                    message={t("trade.stockTake.banner.usedSince", {
                      person: person2,
                      count: count14,
                      part,
                      when: when2,
                      day: formatDay(day, { weekday: "short", year: false }),
                      now,
                    })}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <GroupHeading
                    tone="default"
                    label={t("trade.stockTake.group.partsShort")}
                    hasCount
                    count={count15}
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
                  <GroupHeading
                    tone="default"
                    label={t("trade.stockTake.group.partsOver")}
                    hasCount
                    count={count16}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {
                      <View style={{ alignSelf: "stretch" }}>
                        <StockRow
                          level="none"
                          title={title2}
                          hasMark
                          mark={mark2}
                          hasDetail
                          detail={detail2}
                          quantity={quantity2}
                          hasUnit={false}
                          divider={false}
                        />
                      </View>
                    }
                  </List>
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Text size="body" tone="muted" weight="regular">
                    {t("trade.stockTake.othersAsRecorded", { count: count17 })}
                  </Text>
                </View>
              </>
            }
          </Screen>
        </View>
      ) : finished ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <BackHeader
                    back={t("trade.stockTake.back.stocktakes")}
                    onBack={stocktakesBack}
                    title={title}
                    line={t("trade.stockTake.back.finished", { when: when2, person })}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <GroupHeading
                    tone="default"
                    label={t("trade.stockTake.group.partsShort")}
                    hasCount
                    count={count15}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {
                      <View style={{ alignSelf: "stretch" }}>
                        <StockRow
                          level="none"
                          title={title2}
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
                  <GroupHeading
                    tone="default"
                    label={t("trade.stockTake.group.partsOver")}
                    hasCount
                    count={count16}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {
                      <View style={{ alignSelf: "stretch" }}>
                        <StockRow
                          level="none"
                          title={title3}
                          hasMark
                          mark={mark2}
                          hasDetail
                          detail={detail2}
                          quantity={quantity2}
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
      ) : (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <BackHeader
                    back={t("trade.stockTake.back.stocktakes")}
                    onBack={stocktakesBack}
                    title={title}
                    line={t("trade.stockTake.back.started", {
                      when: formatDayTime(when, { weekday: "short", year: false, zone: timeZone }),
                      person,
                    })}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Text size="body" tone="default" weight="regular">
                    {t("trade.stockTake.partsCounted", { counted, total })}
                  </Text>
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {countRows2.map((countRow) => (
                      <View key={countRow.id} style={{ alignSelf: "stretch" }}>
                        <CountRow
                          state="counted"
                          title={countRow.title}
                          hasDetail={countRow.hasDetail}
                          detail={countRow.detail}
                          count={countRow.count}
                          divider={countRow.divider}
                          onPress={countRow.onPress}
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
      {finished && (
        <View style={{ alignSelf: "stretch" }}>
          <NoticeBar
            message={message}
            action={action}
            noticeOnAction={nativeNoticeBarNoticeOnAction}
          />
        </View>
      )}
      {!finished &&
        ((!differences && !usedAfter && !finished && !enterCount && !allCounted) ||
        (!differences && !usedAfter && !finished && enterCount && !allCounted) ? (
          <View style={{ alignSelf: "stretch" }}>
            <ActionBar
              hasLine={false}
              actions={
                <View style={{ alignSelf: "stretch" }}>
                  <Button
                    label={t("trade.stockTake.count.countMore", { count: count14 })}
                    disabled
                    size="large"
                    onPress={countMorePress}
                  />
                </View>
              }
            />
          </View>
        ) : differences ? (
          <View style={{ alignSelf: "stretch" }}>
            <ActionBar
              hasLine
              line={t("trade.stockTake.actionBar.stockSet", { place, name, count: count17 })}
              actions={
                <View style={{ alignSelf: "stretch" }}>
                  <Button
                    label={t("trade.stockTake.diff.finish")}
                    size="large"
                    onPress={finishPress}
                  />
                </View>
              }
            />
          </View>
        ) : usedAfter ? (
          <View style={{ alignSelf: "stretch" }}>
            <ActionBar
              hasLine
              line={t("trade.stockTake.actionBar.stockSet", { place, name, count: count18 })}
              actions={
                <View style={{ alignSelf: "stretch" }}>
                  <Button
                    label={t("trade.stockTake.diff.finish")}
                    size="large"
                    onPress={finishPress}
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
                    label={t("trade.stockTake.count.review")}
                    size="large"
                    onPress={reviewPress}
                  />
                </View>
              }
            />
          </View>
        ))}
      {enterCount && (
        <Sheet open onOpenChange={sheetOpenChange} title={title18} onClose={sheetClose}>
          {
            <>
              <View style={{ alignSelf: "stretch" }}>
                <Stepper
                  label={countedLabel}
                  value={value}
                  size="large"
                  caption={t("trade.stockTake.stepper.counted", { place })}
                  onChange={countedChange}
                />
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <Keypad onKey={nativeKeypadKey} deleteLabel={nativeKeypadDeleteLabel} />
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <Button
                  label={t("trade.stockTake.enter.save", { count: count17 })}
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
