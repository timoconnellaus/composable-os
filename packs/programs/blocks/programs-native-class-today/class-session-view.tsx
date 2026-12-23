import { t } from "@composable-os/pack-programs/messages";
import type { ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { ActionBar } from "../native-base/action-bar.tsx";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { Screen } from "../native-base/screen.tsx";
import { SessionItem } from "../native-base/session-item.tsx";
import { SetRow } from "../native-base/set-row.tsx";
import { Step, StepTrack } from "../native-base/step-track.tsx";

export interface ClassSessionViewStep {
  id: string;
  state: NonNullable<ComponentProps<typeof Step>["state"]>;
}

export interface ClassSessionViewSetRow
  extends Pick<ComponentProps<typeof SetRow>, "onTarget" | "onTick"> {
  id: string;
  set: ComponentProps<typeof SetRow>["set"];
  n: string;
  n2: string;
  unit: string;
  value: ComponentProps<typeof SetRow>["value"];
  state: NonNullable<ComponentProps<typeof SetRow>["state"]>;
}

export interface ClassSessionViewProps {
  line: string;
  className: string;
  label: string;
  facts: string;
  label2: string;
  exerciseName: string;
  label3: string;
  steps: ClassSessionViewStep[];
  levelName: string;
  setRows: ClassSessionViewSetRow[];
  facts2: string;
  label4: string;
  exerciseName2: string;
  facts3: string;
  label5: string;
  exerciseName3: string;
  label6: string;
  facts4: string;
  label7: string;
  exerciseName4: string;
  line2: string;
  trainingBack: ComponentProps<typeof BackHeader>["onBack"];
  nativeSessionItemToggle: ComponentProps<typeof SessionItem>["onToggle"];
  moveUpToPress: ComponentProps<typeof Button>["onPress"];
  progressionToggle: ComponentProps<typeof SessionItem>["onToggle"];
  nativeSessionItemToggle2: ComponentProps<typeof SessionItem>["onToggle"];
  assessmentToggle: ComponentProps<typeof SessionItem>["onToggle"];
  finishPress: ComponentProps<typeof Button>["onPress"];
}

export function ClassSessionView({
  line,
  className,
  label,
  facts,
  label2,
  exerciseName,
  label3,
  steps,
  levelName,
  setRows,
  facts2,
  label4,
  exerciseName2,
  facts3,
  label5,
  exerciseName3,
  label6,
  facts4,
  label7,
  exerciseName4,
  line2,
  trainingBack,
  nativeSessionItemToggle,
  moveUpToPress,
  progressionToggle,
  nativeSessionItemToggle2,
  assessmentToggle,
  finishPress,
}: ClassSessionViewProps) {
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
              <View style={{ alignSelf: "stretch" }}>
                <GroupHeading tone="default" label={label} hasCount={false} />
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <SessionItem
                  open={false}
                  hasLabel
                  label={label2}
                  title={exerciseName}
                  hasTag={false}
                  hasFacts
                  facts={facts}
                  done
                  divider={false}
                  onToggle={nativeSessionItemToggle}
                />
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <GroupHeading tone="default" label={label3} hasCount={false} />
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <SessionItem
                  open
                  hasLabel
                  label={label4}
                  title={exerciseName2}
                  hasTag
                  tag={t("gym.programs.progression")}
                  hasFacts
                  facts={facts2}
                  done={false}
                  divider={false}
                  content={
                    <>
                      <View style={{ alignSelf: "stretch" }}>
                        <StepTrack
                          steps={steps.map((step) => (
                            <View key={step.id} style={{ flex: 1, minWidth: 0, height: 6 }}>
                              <Step state={step.state} />
                            </View>
                          ))}
                        />
                      </View>
                      {setRows.map((setRow) => (
                        <View key={setRow.id} style={{ alignSelf: "stretch" }}>
                          <SetRow
                            state={setRow.state}
                            set={setRow.set}
                            value={setRow.value}
                            unit={setRow.unit}
                            hasEffort={false}
                            tickLabel={t("gym.class.setDone", { n: setRow.n2 })}
                            targetLabel={t("gym.class.changeSet", { n: setRow.n })}
                            onTick={setRow.onTick}
                            onTarget={setRow.onTarget}
                          />
                        </View>
                      ))}
                      <View style={{ alignSelf: "stretch" }}>
                        <Button
                          label={t("gym.programs.moveUpTo", { levelName })}
                          quiet
                          onPress={moveUpToPress}
                        />
                      </View>
                    </>
                  }
                  onToggle={progressionToggle}
                />
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <SessionItem
                  open={false}
                  hasLabel
                  label={label5}
                  title={exerciseName3}
                  hasTag={false}
                  hasFacts
                  facts={facts3}
                  done={false}
                  divider
                  onToggle={nativeSessionItemToggle2}
                />
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <GroupHeading tone="default" label={label6} hasCount={false} />
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <SessionItem
                  open={false}
                  hasLabel
                  label={label7}
                  title={exerciseName4}
                  hasTag
                  tag={t("gym.programs.assessment")}
                  hasFacts
                  facts={facts4}
                  done={false}
                  divider={false}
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
