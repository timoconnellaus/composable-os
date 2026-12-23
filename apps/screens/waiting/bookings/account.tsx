import { t } from "@composable-os/pack-bookings/messages";
import type { ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { GroupHeading } from "../../../../blocks/native-base/group-heading.tsx";
import { Hero } from "../../../../blocks/native-base/hero.tsx";
import { ItemRow } from "../../../../blocks/native-base/item-row.tsx";
import { List } from "../../../../blocks/native-base/list.tsx";
import { Row } from "../../../../blocks/native-base/row.tsx";
import { Screen } from "../../../../blocks/native-base/screen.tsx";

export interface AccountViewProps {
  membershipName: string;
  line: string;
  name: string;
  detail: string;
  detail2: string;
  nativeHeroPress: ComponentProps<typeof Hero>["onPress"];
  myCodePress: ComponentProps<typeof ItemRow>["onPress"];
  checkInPinPress: ComponentProps<typeof ItemRow>["onPress"];
  paymentMethodPress: ComponentProps<typeof ItemRow>["onPress"];
  paymentsPress: ComponentProps<typeof ItemRow>["onPress"];
}

export function AccountView({
  membershipName,
  line,
  name,
  detail,
  detail2,
  nativeHeroPress,
  myCodePress,
  checkInPinPress,
  paymentMethodPress,
  paymentsPress,
}: AccountViewProps) {
  return (
    <View style={styles.root}>
      <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
        <Screen title={t("gym.app.titleAccount")}>
          {
            <>
              <View style={{ alignSelf: "stretch" }}>
                <Hero
                  image="none"
                  kicker={membershipName}
                  title={name}
                  line={line}
                  onPress={nativeHeroPress}
                />
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <GroupHeading tone="default" label={t("gym.door.atTheDoor")} hasCount={false} />
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <List>
                  {
                    <>
                      <View style={{ alignSelf: "stretch" }}>
                        <ItemRow
                          title={t("gym.door.myCode")}
                          hasAttention={false}
                          hasDetail={false}
                          hasStatus={false}
                          strongStatus={false}
                          divider={false}
                          onPress={myCodePress}
                        />
                      </View>
                      <View style={{ alignSelf: "stretch" }}>
                        <ItemRow
                          title={t("gym.door.checkInPin")}
                          hasAttention={false}
                          hasDetail
                          detail={detail}
                          hasStatus={false}
                          strongStatus={false}
                          divider
                          onPress={checkInPinPress}
                        />
                      </View>
                    </>
                  }
                </List>
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <GroupHeading tone="default" label={t("gym.door.membership")} hasCount={false} />
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <List>
                  {
                    <>
                      <View style={{ alignSelf: "stretch" }}>
                        <ItemRow
                          title={t("gym.door.paymentMethod")}
                          hasAttention={false}
                          hasDetail
                          detail={detail2}
                          hasStatus={false}
                          strongStatus={false}
                          divider={false}
                          onPress={paymentMethodPress}
                        />
                      </View>
                      <View style={{ alignSelf: "stretch" }}>
                        <ItemRow
                          title={t("gym.door.payments")}
                          hasAttention={false}
                          hasDetail={false}
                          hasStatus={false}
                          strongStatus={false}
                          divider
                          onPress={paymentsPress}
                        />
                      </View>
                    </>
                  }
                </List>
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <List>
                  {
                    <View style={{ alignSelf: "stretch" }}>
                      <Row title={t("gym.door.signOut")} />
                    </View>
                  }
                </List>
              </View>
            </>
          }
        </Screen>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
});
