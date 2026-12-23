import { formatDay } from "@composable-os/client";
import { t } from "@composable-os/pack-programs/messages";
import type { ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { BackHeader } from "../native-base/back-header.tsx";
import { Fact } from "../native-base/fact.tsx";
import { List } from "../native-base/list.tsx";
import { Screen } from "../native-base/screen.tsx";
import { TrendLine } from "../native-base/trend-line.tsx";

export interface ExerciseProgressViewFact {
  id: string;
  label: string;
  value: string;
  divider: boolean;
}

export interface ExerciseProgressViewProps {
  line: string;
  exerciseName: string;
  facts: ExerciseProgressViewFact[];
  progressBack: ComponentProps<typeof BackHeader>["onBack"];
  trendLineLabel: ComponentProps<typeof TrendLine>["label"];
  trendLineValues: ComponentProps<typeof TrendLine>["values"];
}

export function ExerciseProgressView({
  line,
  exerciseName,
  facts,
  progressBack,
  trendLineLabel,
  trendLineValues,
}: ExerciseProgressViewProps) {
  return (
    <View style={styles.root}>
      <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
        <Screen>
          {
            <>
              <View style={{ alignSelf: "stretch" }}>
                <BackHeader
                  back={t("gym.training.progress")}
                  onBack={progressBack}
                  title={exerciseName}
                  line={line}
                />
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <TrendLine values={trendLineValues} label={trendLineLabel} />
              </View>
              <View style={{ alignSelf: "stretch" }}>
                <List>
                  {facts.map((fact) => (
                    <View key={fact.id} style={{ alignSelf: "stretch" }}>
                      <Fact
                        label={formatDay(fact.label, { weekday: "short", year: false })}
                        value={fact.value}
                        divider={fact.divider}
                      />
                    </View>
                  ))}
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
