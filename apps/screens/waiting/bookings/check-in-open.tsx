import { t } from "@composable-os/pack-bookings/messages";
import type { ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { ActionBar } from "../../../../blocks/native-base/action-bar.tsx";
import { Button } from "../../../../blocks/native-base/button.tsx";
import { GroupHeading } from "../../../../blocks/native-base/group-heading.tsx";
import { Hero } from "../../../../blocks/native-base/hero.tsx";
import { ItemRow } from "../../../../blocks/native-base/item-row.tsx";
import { List } from "../../../../blocks/native-base/list.tsx";
import { NoticeBar } from "../../../../blocks/native-base/notice.tsx";
import { Screen } from "../../../../blocks/native-base/screen.tsx";

export interface CheckInOpenViewItemRow extends Pick<ComponentProps<typeof ItemRow>, "onPress"> {
  id: string;
  detail: string;
  status: string;
  title: string;
  divider: boolean;
}

export interface CheckInOpenViewProps {
  checkedIn?: boolean;
  kicker: string;
  line: string;
  className: string;
  count: ComponentProps<typeof GroupHeading>["count"];
  itemRows: CheckInOpenViewItemRow[];
  action: string;
  message: string;
  nativeHeroPress: ComponentProps<typeof Hero>["onPress"];
  nativeNoticeBarNoticeOnAction: ComponentProps<typeof NoticeBar>["noticeOnAction"];
  showMyCodePress: ComponentProps<typeof Button>["onPress"];
}

export function CheckInOpenView({
  checkedIn = false,
  kicker,
  line,
  className,
  count,
  itemRows,
  action,
  message,
  nativeHeroPress,
  nativeNoticeBarNoticeOnAction,
  showMyCodePress,
}: CheckInOpenViewProps) {
  return (
    <View style={styles.root}>
      <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
        <Screen title={t("gym.app.titleBookings")}>
          {
            <>
              <View style={{ alignSelf: "stretch" }}>
                <Hero
                  image="none"
                  kicker={kicker}
                  title={className}
                  line={line}
                  onPress={nativeHeroPress}
                />
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <GroupHeading
                  tone="default"
                  label={t("gym.door.comingUp")}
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
                        hasStatus={false}
                        strongStatus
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
      {checkedIn && (
        <View style={{ alignSelf: "stretch" }}>
          <NoticeBar
            message={message}
            action={action}
            noticeOnAction={nativeNoticeBarNoticeOnAction}
          />
        </View>
      )}
      {!checkedIn && (
        <View style={{ alignSelf: "stretch" }}>
          <ActionBar
            hasLine={false}
            actions={
              <View style={{ alignSelf: "stretch" }}>
                <Button label={t("gym.door.showMyCode")} size="large" onPress={showMyCodePress} />
              </View>
            }
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
});
