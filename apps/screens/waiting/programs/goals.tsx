import { t } from "@composable-os/pack-programs/messages";
import type { ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { ActionBar } from "../../../../blocks/native-base/action-bar.tsx";
import { BackHeader } from "../../../../blocks/native-base/back-header.tsx";
import { Button } from "../../../../blocks/native-base/button.tsx";
import { Screen } from "../../../../blocks/native-base/screen.tsx";
import { SessionItem } from "../../../../blocks/native-base/session-item.tsx";
import { Step, StepTrack } from "../../../../blocks/native-base/step-track.tsx";

export interface GoalsViewStep {
  id: string;
  state: NonNullable<ComponentProps<typeof Step>["state"]>;
}

export interface GoalsViewProps {
  steps: GoalsViewStep[];
  facts: string;
  title: string;
  facts2: string;
  title2: string;
  facts3: string;
  exerciseName: string;
  trainingBack: ComponentProps<typeof BackHeader>["onBack"];
  nativeSessionItemToggle: ComponentProps<typeof SessionItem>["onToggle"];
  nativeSessionItemToggle2: ComponentProps<typeof SessionItem>["onToggle"];
  nativeSessionItemToggle3: ComponentProps<typeof SessionItem>["onToggle"];
  addAGoalPress: ComponentProps<typeof Button>["onPress"];
}

export function GoalsView({
  steps,
  facts,
  title,
  facts2,
  title2,
  facts3,
  exerciseName,
  trainingBack,
  nativeSessionItemToggle,
  nativeSessionItemToggle2,
  nativeSessionItemToggle3,
  addAGoalPress,
}: GoalsViewProps) {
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
                  title={t("gym.programs.goals")}
                />
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <SessionItem
                  open
                  hasLabel={false}
                  title={title}
                  hasTag={false}
                  hasFacts
                  facts={facts}
                  done={false}
                  divider={false}
                  content={
                    <View style={{ alignSelf: "stretch" }}>
                      <StepTrack
                        steps={steps.map((step) => (
                          <View key={step.id} style={{ flex: 1, minWidth: 0, height: 6 }}>
                            <Step state={step.state} />
                          </View>
                        ))}
                      />
                    </View>
                  }
                  onToggle={nativeSessionItemToggle}
                />
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <SessionItem
                  open={false}
                  hasLabel={false}
                  title={title2}
                  hasTag={false}
                  hasFacts
                  facts={facts2}
                  done={false}
                  divider
                  onToggle={nativeSessionItemToggle2}
                />
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <SessionItem
                  open={false}
                  hasLabel={false}
                  title={exerciseName}
                  hasTag={false}
                  hasFacts
                  facts={facts3}
                  done={false}
                  divider
                  onToggle={nativeSessionItemToggle3}
                />
              </View>
            </>
          }
        </Screen>
      </View>
      <View style={{ alignSelf: "stretch" }}>
        <ActionBar
          hasLine={false}
          actions={
            <View style={{ alignSelf: "stretch" }}>
              <Button label={t("gym.programs.addAGoal")} onPress={addAGoalPress} />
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
