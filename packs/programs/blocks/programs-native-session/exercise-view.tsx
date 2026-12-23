// One exercise in a session: its demo video, its sets (the done ones ticked, the one the person
// is on opened as a card with its numbers to change and its one action, the rest waiting), the
// rest counting along the foot, and what is next. Written by hand from the shared phone parts,
// to match the mock-up the owner agreed ("Gym members' app in two themes"; ADR 1770). It holds
// no state: session-screen.tsx gives it its data and what each press does.
import { t } from "@composable-os/pack-programs/messages";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { ActionBar } from "../native-base/action-bar.tsx";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { CheckRow } from "../native-base/check-row.tsx";
import { List } from "../native-base/list.tsx";
import { Banner } from "../native-base/notice.tsx";
import { RestBar, type RestBarAction } from "../native-base/rest-bar.tsx";
import { Screen } from "../native-base/screen.tsx";
import { SetCard, type SetCardField } from "../native-base/set-card.tsx";

/** A set that is done or still waiting: a row. A done one is pressed to change it. */
export interface ExerciseSetRow {
  kind: "row";
  setNumber: number;
  /** "5 reps @ 67.5 kg". */
  title: string;
  /** "Last time 5 @ 65 kg". */
  detail: string;
  state: "waiting" | "checked" | "problem";
  /** What went wrong with a set the host refused. */
  problem?: string;
  onPress?: () => void;
}

/** The set the person is on. */
export interface ExerciseSetCard {
  kind: "card";
  setNumber: number;
  line: string;
  fields: SetCardField[];
  action: { label: string; onPress: () => void };
}

export interface ExerciseViewProps {
  exerciseName: string;
  /** What the program sets: "A1 · 4 × 5 @ 67.5 kg · rest 2:30". */
  sessionLine: string;
  sessionBack: () => void;
  /** Sets on this phone that have not reached the host, when there is no signal; else 0. */
  waiting: number;
  /** The demo video's strip, when the exercise has one the app can play. */
  demo?: ReactNode;
  sets: (ExerciseSetRow | ExerciseSetCard)[];
  /** The rest that is counting, if one is. */
  rest?: { clock: string; share: number; actions: RestBarAction[] } | null;
  /** A set the host refused: sent again from the foot. */
  saveAgain?: { setNumber: number; onPress: () => void } | null;
  /** The exercise after this one, or none at the last. */
  nextName?: string | null;
  nextPress: () => void;
}

/** The sets in order, the rows that follow one another gathered into one list. */
function groupsOf(sets: ExerciseViewProps["sets"]) {
  const groups: (ExerciseSetCard | ExerciseSetRow[])[] = [];
  for (const set of sets) {
    const last = groups[groups.length - 1];
    if (set.kind === "card") groups.push(set);
    else if (Array.isArray(last)) last.push(set);
    else groups.push([set]);
  }
  return groups;
}

export function ExerciseView({
  exerciseName,
  sessionLine,
  sessionBack,
  waiting,
  demo,
  sets,
  rest,
  saveAgain,
  nextName,
  nextPress,
}: ExerciseViewProps) {
  return (
    <View style={styles.root}>
      <View style={styles.page}>
        <Screen>
          <BackHeader
            back={t("gym.training.session")}
            onBack={sessionBack}
            title={exerciseName}
            line={sessionLine}
          />
          {waiting > 0 ? (
            <Banner tone="quiet" message={t("gym.session.noSignal", { count: waiting })} />
          ) : null}
          {demo}
          {groupsOf(sets).map((group) =>
            Array.isArray(group) ? (
              <List key={`rows-${group[0]?.setNumber}`}>
                {group.map((row, i) => (
                  <CheckRow
                    key={row.setNumber}
                    state={row.state}
                    quantity={String(row.setNumber)}
                    title={row.title}
                    hasDetail={row.state !== "problem"}
                    detail={row.detail}
                    {...(row.problem ? { mark: row.problem } : {})}
                    divider={i > 0}
                    {...(row.onPress ? { onPress: row.onPress } : {})}
                  />
                ))}
              </List>
            ) : (
              <SetCard
                key={`card-${group.setNumber}`}
                title={t("gym.session.set", { n: group.setNumber })}
                line={group.line}
                fields={group.fields}
                action={
                  <Button size="large" label={group.action.label} onPress={group.action.onPress} />
                }
              />
            ),
          )}
        </Screen>
      </View>
      {rest ? (
        <View style={styles.rest}>
          <RestBar
            label={t("gym.session.rest")}
            clock={rest.clock}
            share={rest.share}
            actions={rest.actions}
          />
        </View>
      ) : null}
      <ActionBar
        actions={
          <View style={styles.action}>
            {saveAgain ? (
              <Button
                label={t("gym.session.saveSetAgain", { n: saveAgain.setNumber })}
                size="large"
                onPress={saveAgain.onPress}
              />
            ) : (
              <Button
                label={
                  nextName
                    ? t("gym.session.next", { exerciseName: nextName })
                    : t("gym.session.backToSession")
                }
                quiet
                size="large"
                onPress={nextPress}
              />
            )}
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
  page: { flex: 1, minHeight: 0, alignSelf: "stretch" },
  rest: { paddingHorizontal: 12, paddingBottom: 10 },
  action: { alignSelf: "stretch" },
});
