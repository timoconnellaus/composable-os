import { formatClock, formatDay, formatMinor } from "@composable-os/client";
import { t } from "@composable-os/pack-memberships/messages";
import type { ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { ActionBar } from "../../../../blocks/native-base/action-bar.tsx";
import { BackHeader } from "../../../../blocks/native-base/back-header.tsx";
import { Button } from "../../../../blocks/native-base/button.tsx";
import { DatePickerField } from "../../../../blocks/native-base/date-picker.tsx";
import { EmptyState } from "../../../../blocks/native-base/empty-state.tsx";
import { Fact } from "../../../../blocks/native-base/fact.tsx";
import { GroupHeading } from "../../../../blocks/native-base/group-heading.tsx";
import { ItemRow } from "../../../../blocks/native-base/item-row.tsx";
import { List } from "../../../../blocks/native-base/list.tsx";
import { Banner } from "../../../../blocks/native-base/notice.tsx";
import { Screen } from "../../../../blocks/native-base/screen.tsx";

export interface MyMembershipAppViewItemRow
  extends Pick<ComponentProps<typeof ItemRow>, "onPress"> {
  id: string;
  detail: number;
  status: string;
  title: string;
  divider: boolean;
}

export interface MyMembershipAppViewItemRow2
  extends Pick<ComponentProps<typeof ItemRow>, "onPress"> {
  id: string;
  attention?: string;
  detail: number;
  title: string;
  status?: string;
  divider: boolean;
  hasAttention: boolean;
  hasStatus: boolean;
}

export interface MyMembershipAppViewProps {
  cancel?: boolean;
  none?: boolean;
  noSignal?: boolean;
  failed?: boolean;
  pause?: boolean;
  paused?: boolean;
  leaving?: boolean;
  price: number;
  currency: string;
  membershipName: string;
  value: string;
  value2: string;
  value3: string;
  value4: string;
  itemRows: MyMembershipAppViewItemRow[];
  detail4: string;
  detail5: string;
  weeks: number;
  day: string;
  day2: string;
  time: string;
  timeZone: string | null;
  day3: string;
  amount: number;
  retryOn: string;
  until: string;
  itemRows2: MyMembershipAppViewItemRow2[];
  value5: string;
  from: string;
  back: string;
  count: number;
  accountBack: ComponentProps<typeof BackHeader>["onBack"];
  pausePress: ComponentProps<typeof ItemRow>["onPress"];
  cancelMembershipPress: ComponentProps<typeof ItemRow>["onPress"];
  cancelMembershipBack: ComponentProps<typeof BackHeader>["onBack"];
  noMembershipAction: ComponentProps<typeof EmptyState>["action"];
  pauseBack: ComponentProps<typeof BackHeader>["onBack"];
  fromSave: ComponentProps<typeof DatePickerField>["onSave"];
  fromLabel: ComponentProps<typeof DatePickerField>["label"];
  backSave: ComponentProps<typeof DatePickerField>["onSave"];
  backLabel: ComponentProps<typeof DatePickerField>["label"];
  cancelMembershipPress2: ComponentProps<typeof Button>["onPress"];
  changeMyCardPress: ComponentProps<typeof Button>["onPress"];
  pauseForPress: ComponentProps<typeof Button>["onPress"];
  doNotPausePress: ComponentProps<typeof Button>["onPress"];
  keepMyMembershipPress: ComponentProps<typeof Button>["onPress"];
}

export function MyMembershipAppView({
  cancel = false,
  none = false,
  noSignal = false,
  failed = false,
  pause = false,
  paused = false,
  leaving = false,
  price,
  currency,
  membershipName,
  value,
  value2,
  value3,
  value4,
  itemRows,
  detail4,
  detail5,
  weeks,
  day,
  day2,
  time,
  timeZone,
  day3,
  amount,
  retryOn,
  until,
  itemRows2,
  value5,
  from,
  back,
  count,
  accountBack,
  pausePress,
  cancelMembershipPress,
  cancelMembershipBack,
  noMembershipAction,
  pauseBack,
  fromSave,
  fromLabel,
  backSave,
  backLabel,
  cancelMembershipPress2,
  changeMyCardPress,
  pauseForPress,
  doNotPausePress,
  keepMyMembershipPress,
}: MyMembershipAppViewProps) {
  return (
    <View style={styles.root}>
      {!cancel && !none && !noSignal && !failed && !pause && !paused && !leaving ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <BackHeader
                    back={t("gym.memberships.account")}
                    onBack={accountBack}
                    title={membershipName}
                    line={t("gym.memberships.perWeek", {
                      price: formatMinor(price, currency, { digits: 0 }),
                    })}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {
                      <>
                        <View style={{ alignSelf: "stretch" }}>
                          <Fact
                            label={t("gym.memberships.nextPayment")}
                            value={value}
                            divider={false}
                          />
                        </View>
                        <View style={{ alignSelf: "stretch" }}>
                          <Fact label={t("gym.memberships.covers")} value={value2} divider />
                        </View>
                        <View style={{ alignSelf: "stretch" }}>
                          <Fact label={t("gym.memberships.card")} value={value3} divider />
                        </View>
                        <View style={{ alignSelf: "stretch" }}>
                          <Fact
                            label={t("gym.memberships.memberSince")}
                            value={formatDay(value4, { weekday: "short", year: false })}
                            divider
                          />
                        </View>
                      </>
                    }
                  </List>
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <GroupHeading
                    tone="default"
                    label={t("gym.memberships.payments")}
                    hasCount={false}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {itemRows.map((itemRow) => (
                      <View key={itemRow.id} style={{ alignSelf: "stretch" }}>
                        <ItemRow
                          title={formatDay(itemRow.title, { weekday: "short", year: false })}
                          hasAttention={false}
                          hasDetail
                          detail={formatMinor(itemRow.detail, currency)}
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
                    label={t("gym.memberships.change")}
                    hasCount={false}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {
                      <>
                        <View style={{ alignSelf: "stretch" }}>
                          <ItemRow
                            title={t("gym.memberships.pause")}
                            hasAttention={false}
                            hasDetail
                            detail={detail4}
                            hasStatus={false}
                            strongStatus={false}
                            divider={false}
                            onPress={pausePress}
                          />
                        </View>
                        <View style={{ alignSelf: "stretch" }}>
                          <ItemRow
                            title={t("gym.memberships.cancelMembership")}
                            hasAttention={false}
                            hasDetail
                            detail={detail5}
                            hasStatus={false}
                            strongStatus={false}
                            divider
                            onPress={cancelMembershipPress}
                          />
                        </View>
                      </>
                    }
                  </List>
                </View>
              </>
            }
          </Screen>
        </View>
      ) : cancel ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <BackHeader
                    back={membershipName}
                    onBack={cancelMembershipBack}
                    title={t("gym.memberships.cancelMembership")}
                    line={t("gym.memberships.notice", { weeks })}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {
                      <>
                        <View style={{ alignSelf: "stretch" }}>
                          <Fact
                            label={t("gym.memberships.noticeStarts")}
                            value={value}
                            divider={false}
                          />
                        </View>
                        <View style={{ alignSelf: "stretch" }}>
                          <Fact
                            label={t("gym.memberships.lastDay")}
                            value={formatDay(value4, { weekday: "short", year: false })}
                            divider
                          />
                        </View>
                        <View style={{ alignSelf: "stretch" }}>
                          <Fact
                            label={t("gym.memberships.paymentsUntilThen")}
                            value={value2}
                            divider
                          />
                        </View>
                        <View style={{ alignSelf: "stretch" }}>
                          <Fact
                            label={t("gym.memberships.bookingsAfter", {
                              day: formatDay(day, { weekday: "short", year: false }),
                            })}
                            value={value3}
                            divider
                          />
                        </View>
                      </>
                    }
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
                    back={t("gym.memberships.account")}
                    onBack={accountBack}
                    title={t("gym.memberships.membership")}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <EmptyState
                    title={t("gym.memberships.noMembership")}
                    line={t("gym.memberships.finished", {
                      membershipName,
                      day: formatDay(day, { weekday: "short", year: false }),
                    })}
                    action={noMembershipAction}
                  />
                </View>
              </>
            }
          </Screen>
        </View>
      ) : noSignal ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <BackHeader
                    back={t("gym.memberships.account")}
                    onBack={accountBack}
                    title={membershipName}
                    line={t("gym.memberships.perWeek", {
                      price: formatMinor(price, currency, { digits: 0 }),
                    })}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Banner
                    tone="quiet"
                    message={t("gym.memberships.noSignalAsItWasAt", {
                      time: formatClock(time, timeZone),
                    })}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {
                      <>
                        <View style={{ alignSelf: "stretch" }}>
                          <Fact
                            label={t("gym.memberships.nextPayment")}
                            value={value}
                            divider={false}
                          />
                        </View>
                        <View style={{ alignSelf: "stretch" }}>
                          <Fact label={t("gym.memberships.covers")} value={value2} divider />
                        </View>
                        <View style={{ alignSelf: "stretch" }}>
                          <Fact label={t("gym.memberships.card")} value={value3} divider />
                        </View>
                        <View style={{ alignSelf: "stretch" }}>
                          <Fact
                            label={t("gym.memberships.memberSince")}
                            value={formatDay(value4, { weekday: "short", year: false })}
                            divider
                          />
                        </View>
                      </>
                    }
                  </List>
                </View>
              </>
            }
          </Screen>
        </View>
      ) : failed ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <BackHeader
                    back={t("gym.memberships.account")}
                    onBack={accountBack}
                    title={membershipName}
                    line={t("gym.memberships.perWeek", {
                      price: formatMinor(price, currency, { digits: 0 }),
                    })}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Banner
                    tone="attention"
                    message={t("gym.memberships.paymentDidNotGoThrough", {
                      day: day3,
                      amount: formatMinor(amount, currency),
                      retryOn: formatDay(retryOn, { weekday: "short", year: false }),
                      until: formatDay(until, { weekday: "short", year: false }),
                    })}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {
                      <View style={{ alignSelf: "stretch" }}>
                        <Fact label={t("gym.memberships.card")} value={value} divider={false} />
                      </View>
                    }
                  </List>
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <GroupHeading
                    tone="default"
                    label={t("gym.memberships.payments")}
                    hasCount={false}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {itemRows2.map((itemRow) => (
                      <View key={itemRow.id} style={{ alignSelf: "stretch" }}>
                        <ItemRow
                          title={formatDay(itemRow.title, { weekday: "short", year: false })}
                          hasAttention={itemRow.hasAttention}
                          attention={itemRow.attention}
                          hasDetail
                          detail={formatMinor(itemRow.detail, currency)}
                          hasStatus={itemRow.hasStatus}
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
      ) : pause ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <BackHeader
                    back={membershipName}
                    onBack={pauseBack}
                    title={t("gym.memberships.pause")}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <DatePickerField
                    mode="date"
                    label={fromLabel}
                    caption={t("gym.memberships.from")}
                    value={formatDay(value4, { weekday: "short", year: false })}
                    onSave={fromSave}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <DatePickerField
                    mode="date"
                    label={backLabel}
                    caption={t("gym.memberships.back")}
                    value={formatDay(value5, { weekday: "short", year: false })}
                    onSave={backSave}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {
                      <>
                        <View style={{ alignSelf: "stretch" }}>
                          <Fact
                            label={t("gym.memberships.paymentsWhilePaused")}
                            value={value}
                            divider={false}
                          />
                        </View>
                        <View style={{ alignSelf: "stretch" }}>
                          <Fact label={t("gym.memberships.nextPayment")} value={value2} divider />
                        </View>
                        <View style={{ alignSelf: "stretch" }}>
                          <Fact
                            label={t("gym.memberships.bookingsInThatTime")}
                            value={value3}
                            divider
                          />
                        </View>
                      </>
                    }
                  </List>
                </View>
              </>
            }
          </Screen>
        </View>
      ) : paused ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <BackHeader
                    back={t("gym.memberships.account")}
                    onBack={accountBack}
                    title={membershipName}
                    line={t("gym.memberships.perWeek", {
                      price: formatMinor(price, currency, { digits: 0 }),
                    })}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Banner
                    tone="quiet"
                    message={t("gym.memberships.pausedFrom", {
                      from: formatDay(from, { weekday: "short", year: false }),
                      back: formatDay(back, { weekday: "short", year: false }),
                    })}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {
                      <>
                        <View style={{ alignSelf: "stretch" }}>
                          <Fact
                            label={t("gym.memberships.nextPayment")}
                            value={value}
                            divider={false}
                          />
                        </View>
                        <View style={{ alignSelf: "stretch" }}>
                          <Fact label={t("gym.memberships.covers")} value={value2} divider />
                        </View>
                        <View style={{ alignSelf: "stretch" }}>
                          <Fact label={t("gym.memberships.card")} value={value3} divider />
                        </View>
                      </>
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
                    back={t("gym.memberships.account")}
                    onBack={accountBack}
                    title={membershipName}
                    line={t("gym.memberships.perWeek", {
                      price: formatMinor(price, currency, { digits: 0 }),
                    })}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Banner
                    tone="quiet"
                    message={t("gym.memberships.membershipEnds", {
                      day: formatDay(day, { weekday: "short", year: false }),
                      count,
                      amount: formatMinor(amount, currency),
                    })}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {
                      <>
                        <View style={{ alignSelf: "stretch" }}>
                          <Fact
                            label={t("gym.memberships.nextPayment")}
                            value={value}
                            divider={false}
                          />
                        </View>
                        <View style={{ alignSelf: "stretch" }}>
                          <Fact label={t("gym.memberships.covers")} value={value2} divider />
                        </View>
                        <View style={{ alignSelf: "stretch" }}>
                          <Fact label={t("gym.memberships.card")} value={value3} divider />
                        </View>
                      </>
                    }
                  </List>
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <GroupHeading
                    tone="default"
                    label={t("gym.memberships.payments")}
                    hasCount={false}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <List>
                    {itemRows.map((itemRow) => (
                      <View key={itemRow.id} style={{ alignSelf: "stretch" }}>
                        <ItemRow
                          title={formatDay(itemRow.title, { weekday: "short", year: false })}
                          hasAttention={false}
                          hasDetail
                          detail={formatMinor(itemRow.detail, currency)}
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
      )}
      {((cancel && !none && !noSignal && !failed && !pause && !paused && !leaving) ||
        (!cancel && !none && !noSignal && failed && !pause && !paused && !leaving) ||
        (!cancel && !none && !noSignal && !failed && pause && !paused && !leaving) ||
        (!cancel && !none && !noSignal && !failed && !pause && paused && !leaving) ||
        (!cancel && !none && !noSignal && !failed && !pause && !paused && leaving)) &&
        (cancel ? (
          <View style={{ alignSelf: "stretch" }}>
            <ActionBar
              hasLine
              line={t("gym.memberships.youCanChangeYourMindUntil", {
                day: formatDay(day2, { weekday: "short", year: false }),
              })}
              actions={
                <View style={{ alignSelf: "stretch" }}>
                  <Button
                    label={t("gym.memberships.cancelMembership")}
                    destructive
                    size="large"
                    onPress={cancelMembershipPress2}
                  />
                </View>
              }
            />
          </View>
        ) : failed ? (
          <View style={{ alignSelf: "stretch" }}>
            <ActionBar
              hasLine={false}
              actions={
                <View style={{ alignSelf: "stretch" }}>
                  <Button
                    label={t("gym.memberships.changeMyCard")}
                    size="large"
                    onPress={changeMyCardPress}
                  />
                </View>
              }
            />
          </View>
        ) : pause ? (
          <View style={{ alignSelf: "stretch" }}>
            <ActionBar
              hasLine={false}
              actions={
                <View style={{ alignSelf: "stretch" }}>
                  <Button
                    label={t("gym.memberships.pauseFor", { weeks })}
                    size="large"
                    onPress={pauseForPress}
                  />
                </View>
              }
            />
          </View>
        ) : paused ? (
          <View style={{ alignSelf: "stretch" }}>
            <ActionBar
              hasLine={false}
              actions={
                <View style={{ alignSelf: "stretch" }}>
                  <Button
                    label={t("gym.memberships.doNotPause")}
                    quiet
                    size="large"
                    onPress={doNotPausePress}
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
                    label={t("gym.memberships.keepMyMembership")}
                    size="large"
                    onPress={keepMyMembershipPress}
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
