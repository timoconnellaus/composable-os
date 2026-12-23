import { t } from "@composable-os/pack-programs/messages";
import { type ComponentProps, Fragment } from "react";
import { StyleSheet, View } from "react-native";
import { ActionBar } from "../../../../blocks/native-base/action-bar.tsx";
import { BackHeader } from "../../../../blocks/native-base/back-header.tsx";
import { Button } from "../../../../blocks/native-base/button.tsx";
import { GroupHeading } from "../../../../blocks/native-base/group-heading.tsx";
import { Screen } from "../../../../blocks/native-base/screen.tsx";
import { SessionItem } from "../../../../blocks/native-base/session-item.tsx";
import { SetRow } from "../../../../blocks/native-base/set-row.tsx";

export interface AssessmentInClassViewGroupHeading
  extends Pick<ComponentProps<typeof SessionItem>, "onToggle"> {
  id: string;
  label: string;
  facts: string;
  label2: string;
  exerciseName: string;
  hasTag: boolean;
}

export interface AssessmentInClassViewProps {
  line: string;
  className: string;
  facts3: string;
  label5: string;
  exerciseName3: string;
  label6: string;
  set: ComponentProps<typeof SetRow>["set"];
  n: string;
  n2: string;
  unit: string;
  value: ComponentProps<typeof SetRow>["value"];
  set2: ComponentProps<typeof SetRow>["set"];
  n3: string;
  n4: string;
  unit2: string;
  value2: ComponentProps<typeof SetRow>["value"];
  set3: ComponentProps<typeof SetRow>["set"];
  n5: string;
  n6: string;
  unit3: string;
  facts4: string;
  label7: string;
  exerciseName4: string;
  groupHeadings: AssessmentInClassViewGroupHeading[];
  line2: string;
  trainingBack: ComponentProps<typeof BackHeader>["onBack"];
  nativeSessionItemToggle: ComponentProps<typeof SessionItem>["onToggle"];
  nativeSetRowTarget: ComponentProps<typeof SetRow>["onTarget"];
  nativeSetRowTick: ComponentProps<typeof SetRow>["onTick"];
  nativeSetRowTarget2: ComponentProps<typeof SetRow>["onTarget"];
  nativeSetRowTick2: ComponentProps<typeof SetRow>["onTick"];
  nativeSetRowTarget3: ComponentProps<typeof SetRow>["onTarget"];
  nativeSetRowTick3: ComponentProps<typeof SetRow>["onTick"];
  assessmentToggle: ComponentProps<typeof SessionItem>["onToggle"];
  finishPress: ComponentProps<typeof Button>["onPress"];
}

export function AssessmentInClassView({
  line,
  className,
  facts3,
  label5,
  exerciseName3,
  label6,
  set,
  n,
  n2,
  unit,
  value,
  set2,
  n3,
  n4,
  unit2,
  value2,
  set3,
  n5,
  n6,
  unit3,
  facts4,
  label7,
  exerciseName4,
  groupHeadings,
  line2,
  trainingBack,
  nativeSessionItemToggle,
  nativeSetRowTarget,
  nativeSetRowTick,
  nativeSetRowTarget2,
  nativeSetRowTick2,
  nativeSetRowTarget3,
  nativeSetRowTick3,
  assessmentToggle,
  finishPress,
}: AssessmentInClassViewProps) {
  return (
    <View style={styles.root}>
      <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
        <Screen>
          {
            <>
              <View style={{ alignSelf: "stretch" }}>
                <BackHeader
                  back={t("gym.programs.training")}
                  onBack={trainingBack}
                  title={className}
                  line={line}
                />
              </View>
              {groupHeadings.map((groupHeading) => (
                <Fragment key={groupHeading.id}>
                  <View style={{ alignSelf: "stretch" }}>
                    <GroupHeading tone="default" label={groupHeading.label} hasCount={false} />
                  </View>
                  <View style={{ alignSelf: "stretch" }}>
                    <SessionItem
                      open={false}
                      hasLabel
                      label={groupHeading.label2}
                      title={groupHeading.exerciseName}
                      hasTag={groupHeading.hasTag}
                      tag={t("gym.programs.progression")}
                      hasFacts
                      facts={groupHeading.facts}
                      done
                      divider={false}
                      onToggle={groupHeading.onToggle}
                    />
                  </View>
                </Fragment>
              ))}
              <View style={{ alignSelf: "stretch" }}>
                <SessionItem
                  open={false}
                  hasLabel
                  label={label5}
                  title={exerciseName3}
                  hasTag={false}
                  hasFacts
                  facts={facts3}
                  done
                  divider
                  onToggle={nativeSessionItemToggle}
                />
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <GroupHeading tone="default" label={label6} hasCount={false} />
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <SessionItem
                  open
                  hasLabel
                  label={label7}
                  title={exerciseName4}
                  hasTag
                  tag={t("gym.programs.assessment")}
                  hasFacts
                  facts={facts4}
                  done={false}
                  divider={false}
                  content={
                    <>
                      <View style={{ alignSelf: "stretch" }}>
                        <SetRow
                          state="done"
                          set={set}
                          value={value}
                          unit={unit}
                          hasEffort={false}
                          tickLabel={t("gym.class.setDone", { n: n2 })}
                          targetLabel={t("gym.class.changeSet", { n })}
                          onTick={nativeSetRowTick}
                          onTarget={nativeSetRowTarget}
                        />
                      </View>
                      <View style={{ alignSelf: "stretch" }}>
                        <SetRow
                          state="done"
                          set={set2}
                          value={value2}
                          unit={unit2}
                          hasEffort={false}
                          tickLabel={t("gym.class.setDone", { n: n4 })}
                          targetLabel={t("gym.class.changeSet", { n: n3 })}
                          onTick={nativeSetRowTick2}
                          onTarget={nativeSetRowTarget2}
                        />
                      </View>
                      <View style={{ alignSelf: "stretch" }}>
                        <SetRow
                          state="next"
                          set={set3}
                          value="–"
                          unit={unit3}
                          hasEffort={false}
                          tickLabel={t("gym.class.setDone", { n: n6 })}
                          targetLabel={t("gym.class.changeSet", { n: n5 })}
                          onTick={nativeSetRowTick3}
                          onTarget={nativeSetRowTarget3}
                        />
                      </View>
                    </>
                  }
                  onToggle={assessmentToggle}
                />
              </View>
            </>
          }
        </Screen>
      </View>
      <View style={{ alignSelf: "stretch" }}>
        <ActionBar
          hasLine
          line={line2}
          actions={
            <View style={{ alignSelf: "stretch" }}>
              <Button label={t("gym.programs.finish")} onPress={finishPress} />
            </View>
          }
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
});
