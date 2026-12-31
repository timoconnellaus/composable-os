// The session done: a mark, its name, how long it took and how many sets, the heaviest set and
// the longest hold, and the way back to training. Written by hand from the shared phone parts,
// to match the mock-up the owner agreed ("Gym members' app in two themes"; ADR 1770). It holds
// no state: session-screen.tsx gives it its data.
import { t } from "@composable-os/pack-programs/messages";
import { StyleSheet, View } from "react-native";
import { ActionBar } from "../native-base/action-bar.tsx";
import { Button } from "../native-base/button.tsx";
import { DoneMark } from "../native-base/done-mark.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { NumberTile, NumberTiles } from "../native-base/number-tile.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";
import { type WholeRow, WholeWorkout } from "./whole-row.tsx";

/** One of the session's bests: the heaviest set, the longest hold. */
export interface DoneViewBest {
  id: string;
  /** What it is, and what it beat: "Heaviest set, back squat, up from 65 kg". */
  label: string;
  /** "67.5 kg". */
  value: string;
}

export interface DoneViewProps {
  sessionName: string;
  minutes: number;
  /** "22 of 22". */
  sets: string;
  bests: DoneViewBest[];
  trainingBack: () => void;
  /** The whole workout's result, for a session that has one. */
  whole?: WholeRow | null;
}

export function DoneView({
  sessionName,
  minutes,
  sets,
  bests,
  trainingBack,
  whole,
}: DoneViewProps) {
  return (
    <View style={styles.root}>
      <View style={styles.page}>
        <Screen>
          <DoneMark />
          <View>
            <Text size="title" weight="semibold" accessibilityRole="header" style={styles.title}>
              {t("gym.session.done")}
            </Text>
            <Text tone="muted" size="small">
              {sessionName}
            </Text>
          </View>
          <NumberTiles>
            <NumberTile
              value={t("gym.session.minutes", { minutes })}
              line={t("gym.session.time")}
            />
            <NumberTile value={sets} line={t("gym.session.sets")} />
          </NumberTiles>
          {bests.length ? (
            <>
              <GroupHeading
                tone="default"
                label={t("gym.training.heaviestAndLongest")}
                hasCount={false}
              />
              <NumberTiles>
                {bests.map((best) => (
                  <NumberTile key={best.id} value={best.value} line={best.label} />
                ))}
              </NumberTiles>
            </>
          ) : null}
          {whole ? <WholeWorkout {...whole} /> : null}
        </Screen>
      </View>
      <ActionBar
        actions={
          <View style={styles.action}>
            <Button label={t("gym.session.backToTraining")} size="large" onPress={trainingBack} />
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
  page: { flex: 1, minHeight: 0, alignSelf: "stretch" },
  // The brand's heading face, weight and case, as a screen's title has.
  title: {
    fontFamily: theme.font.headingFamily,
    fontWeight: theme.font.headingWeight,
    textTransform: theme.font.headingCase,
  },
  action: { alignSelf: "stretch" },
});
