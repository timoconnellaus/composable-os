import { t } from "@composable-os/pack-programs/messages";
import type { ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { BackHeader } from "../../../../blocks/native-base/back-header.tsx";
import { GroupHeading } from "../../../../blocks/native-base/group-heading.tsx";
import { ItemRow } from "../../../../blocks/native-base/item-row.tsx";
import { List } from "../../../../blocks/native-base/list.tsx";
import { Screen } from "../../../../blocks/native-base/screen.tsx";

export interface AddGoalAppViewProps {
  detail: string;
  detail2: string;
  detail3: string;
  detail4: string;
  goalsBack: ComponentProps<typeof BackHeader>["onBack"];
  aStepOfAProgressionPress: ComponentProps<typeof ItemRow>["onPress"];
  anAssessmentPress: ComponentProps<typeof ItemRow>["onPress"];
  aLiftPress: ComponentProps<typeof ItemRow>["onPress"];
  somethingElsePress: ComponentProps<typeof ItemRow>["onPress"];
}

export function AddGoalAppView({
  detail,
  detail2,
  detail3,
  detail4,
  goalsBack,
  aStepOfAProgressionPress,
  anAssessmentPress,
  aLiftPress,
  somethingElsePress,
}: AddGoalAppViewProps) {
  return (
    <View style={styles.root}>
      <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
        <Screen>
          {
            <>
              <View style={{ alignSelf: "stretch" }}>
                <BackHeader
                  back={t("gym.programs.goals")}
                  onBack={goalsBack}
                  title={t("gym.programs.addAGoal")}
                />
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <GroupHeading
                  tone="default"
                  label={t("gym.programs.whatItIsMeasuredBy")}
                  hasCount={false}
                />
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <List>
                  {
                    <>
                      <View style={{ alignSelf: "stretch" }}>
                        <ItemRow
                          title={t("gym.programs.aStepOfAProgression")}
                          hasAttention={false}
                          hasDetail
                          detail={detail}
                          hasStatus={false}
                          strongStatus={false}
                          divider={false}
                          onPress={aStepOfAProgressionPress}
                        />
                      </View>
                      <View style={{ alignSelf: "stretch" }}>
                        <ItemRow
                          title={t("gym.programs.anAssessment")}
                          hasAttention={false}
                          hasDetail
                          detail={detail2}
                          hasStatus={false}
                          strongStatus={false}
                          divider
                          onPress={anAssessmentPress}
                        />
                      </View>
                      <View style={{ alignSelf: "stretch" }}>
                        <ItemRow
                          title={t("gym.programs.aLift")}
                          hasAttention={false}
                          hasDetail
                          detail={detail3}
                          hasStatus={false}
                          strongStatus={false}
                          divider
                          onPress={aLiftPress}
                        />
                      </View>
                      <View style={{ alignSelf: "stretch" }}>
                        <ItemRow
                          title={t("gym.programs.somethingElse")}
                          hasAttention={false}
                          hasDetail
                          detail={detail4}
                          hasStatus={false}
                          strongStatus={false}
                          divider
                          onPress={somethingElsePress}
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
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
});
