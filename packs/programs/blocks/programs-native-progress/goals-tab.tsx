// Goals (stage 172): what this person is going for, in words or as a number to reach in a lift or a
// test, with how far along they are; the ones they reached stay, under "You did it". Set by them
// or their coach, seen by the two of them. How far, and the day it was reached, are the host's
// answers (`x.programs.targets`).
import {
  type GoalIn,
  type GoalShown,
  newKey,
  type ProgramsHooks,
  type ResultMeasure,
  type ResultTyped,
  resultText,
  typedOf,
  valueTyped,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Button } from "../native-base/button.tsx";
import { DatePickerField } from "../native-base/date-picker.tsx";
import { EmptyState } from "../native-base/empty-state.tsx";
import { Field } from "../native-base/field.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { List } from "../native-base/list.tsx";
import { OptionRow } from "../native-base/option-row.tsx";
import { PickRow } from "../native-base/pick-row.tsx";
import { Segments } from "../native-base/segments.tsx";
import { Sheet } from "../native-base/sheet.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";
import { FormPage, MeasureFields } from "../programs-native-parts/result-form.tsx";
import {
  dayWords,
  NotYet,
  ProgressFrame,
  type ProgressFrameProps,
  whyNot,
} from "./progress-frame.tsx";

export type GoalsHooks = Pick<ProgramsHooks, "useGoals" | "useGoalWrites">;

/** A lift or a test a goal can be a number in. */
export interface GoalAim {
  id: string;
  kind: "exercise" | "test";
  name: string;
  measure: ResultMeasure;
  /** Their best so far: "92.5 kg". */
  best: string | null;
}

type At = { on: "list" } | { on: "goal"; goal: GoalShown | null; key: string };

export function GoalsTab({
  programs,
  personId,
  today,
  aims,
  ...frame
}: ProgressFrameProps & {
  programs: GoalsHooks;
  personId?: string | undefined;
  today: string;
  /** The lifts and tests they have done, which a number goal is for. */
  aims: readonly GoalAim[];
}) {
  const read = programs.useGoals(personId);
  const writes = programs.useGoalWrites(personId);
  const [at, setAt] = useState<At>({ on: "list" });
  const [problem, setProblem] = useState<string | null>(null);
  if (!read.data) {
    return (
      <ProgressFrame {...frame}>
        <NotYet error={read.error} />
      </ProgressFrame>
    );
  }
  const open = (next: At) => {
    setProblem(null);
    setAt(next);
  };
  const after = (sent: Promise<unknown>) => {
    setProblem(null);
    sent
      .then(async () => {
        await read.refetch?.();
        open({ on: "list" });
      })
      .catch((error: unknown) => setProblem(whyNot(error)));
  };
  if (at.on === "goal") {
    const { goal, key } = at;
    return (
      <GoalForm
        key={goal?.id ?? key}
        goal={goal}
        aims={aims}
        today={today}
        theirs={Boolean(personId)}
        busy={writes.isPending}
        problem={problem}
        onBack={() => open({ on: "list" })}
        onSave={(values) =>
          after(writes.save(goal ? { ...values, goalId: goal.id } : { ...values, key }))
        }
        onDelete={goal ? () => after(writes.remove(goal.id)) : undefined}
      />
    );
  }
  const { goals } = read.data;
  const under = goals.filter((g) => !g.reachedOn);
  const reached = goals
    .filter((g) => g.reachedOn)
    .sort((a, b) => (b.reachedOn ?? "").localeCompare(a.reachedOn ?? ""));
  const edit = (goal: GoalShown) => () => open({ on: "goal", goal, key: goal.id });
  return (
    <ProgressFrame {...frame}>
      {goals.length ? null : (
        <EmptyState
          title={t("gym.results.noGoals")}
          line={t(personId ? "gym.results.noGoalsTheirs" : "gym.results.noGoalsLine")}
        />
      )}
      {under.map((goal) => (
        <GoalCard key={goal.id} goal={goal} today={today} onPress={edit(goal)} />
      ))}
      <Button
        label={t("gym.results.addGoal")}
        size="large"
        onPress={() => open({ on: "goal", goal: null, key: newKey() })}
      />
      {reached.length ? (
        <>
          <GroupHeading
            label={t(personId ? "gym.results.theyDidIt" : "gym.results.didIt")}
            hasCount={false}
          />
          <List>
            {reached.map((goal, i) => (
              <ItemRow
                key={goal.id}
                title={goal.words}
                detail={t("gym.results.goalReached", {
                  day: dayWords(goal.reachedOn ?? "", today),
                })}
                hasStatus={false}
                divider={i > 0}
                onPress={edit(goal)}
              />
            ))}
          </List>
        </>
      ) : null}
      {goals.length ? (
        <Text size="small" tone="muted">
          {t(personId ? "gym.results.onlyTheyAndCoach" : "gym.results.onlyYouAndCoach")}
        </Text>
      ) : null}
    </ProgressFrame>
  );
}

/** One goal under way: its words, a bar of how far along, where they are now and the day. */
export function GoalCard({
  goal,
  today,
  onPress,
}: {
  goal: GoalShown;
  today: string;
  onPress: () => void;
}) {
  const line = [
    goal.percent === null
      ? null
      : goal.nowText
        ? t("gym.results.nowAt", { result: goal.nowText })
        : t("gym.results.noResult"),
    goal.by ? t("gym.results.by", { day: dayWords(goal.by, today) }) : null,
    goal.setAs === "staff" && goal.setByName
      ? t("gym.results.setBy", { name: goal.setByName })
      : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[
        goal.percent === null
          ? goal.words
          : t("gym.results.goalSaid", { words: goal.words, percent: goal.percent }),
        line,
      ]
        .filter(Boolean)
        .join(". ")}
      onPress={onPress}
      style={styles.card}
    >
      <Text size="body" weight="semibold">
        {goal.words}
      </Text>
      {goal.percent === null ? null : (
        <View style={styles.bar}>
          <View style={[styles.along, { width: `${goal.percent}%` }]} />
        </View>
      )}
      {line ? (
        <Text size="small" tone="muted">
          {line}
        </Text>
      ) : null}
    </Pressable>
  );
}

export function GoalForm({
  goal,
  aims,
  today,
  theirs,
  busy,
  problem,
  onBack,
  onSave,
  onDelete,
}: {
  goal: GoalShown | null;
  aims: readonly GoalAim[];
  today: string;
  theirs: boolean;
  busy: boolean;
  problem: string | null;
  onBack: () => void;
  onSave: (values: Omit<GoalIn, "goalId" | "key">) => void;
  onDelete?: (() => void) | undefined;
}) {
  const [kind, setKind] = useState<"number" | "words">(
    goal ? goal.kind : aims.length ? "number" : "words",
  );
  const [words, setWords] = useState(goal?.kind === "words" ? goal.words : "");
  const [aim, setAim] = useState<GoalAim | null>(() =>
    goal?.measure
      ? (aims.find((a) => a.id === (goal.exerciseId ?? goal.testId)) ?? {
          id: goal.exerciseId ?? goal.testId ?? "",
          kind: goal.exerciseId ? "exercise" : "test",
          name: goal.words,
          measure: goal.measure,
          best: goal.nowText,
        })
      : null,
  );
  const [typed, setTyped] = useState<ResultTyped>(() =>
    goal?.measure && goal.target !== null
      ? typedOf(goal.measure, goal.target)
      : { main: "", reps: "" },
  );
  const [by, setBy] = useState<string | null>(goal?.by ?? null);
  const [picking, setPicking] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const submit = () => {
    if (kind === "words") return onSave({ words: words.trim(), by });
    if (!aim) return setSaid(t("gym.results.goalForMissing"));
    const { value, problem: bad } = valueTyped(aim.measure, typed);
    setWrong(bad);
    if (value === null) return;
    // The number is sent only when it changed, so moving the day of a goal is never refused for it.
    onSave({
      by,
      ...(goal
        ? value === goal.target
          ? {}
          : { target: value }
        : {
            target: value,
            ...(aim.kind === "exercise" ? { exerciseId: aim.id } : { testId: aim.id }),
          }),
    });
  };
  return (
    <FormPage
      back={t("gym.training.progress")}
      onBack={onBack}
      title={t(goal ? "gym.results.goalChange" : "gym.results.addGoal")}
      problem={said ?? problem}
      busy={busy}
      onSubmit={submit}
    >
      {!goal && aims.length ? (
        <Segments
          segments={[
            { key: "number", label: t("gym.results.goalNumber") },
            { key: "words", label: t("gym.results.goalInWords") },
          ]}
          current={kind}
          onChange={(next) => {
            setSaid(null);
            setKind(next);
          }}
        />
      ) : null}
      {kind === "words" ? (
        <Field
          key="words"
          label={t("gym.results.goalWords")}
          need="required"
          missing={t("gym.results.goalMissing")}
          value={words}
          onChangeText={setWords}
          maxLength={200}
          multiline
        />
      ) : (
        <>
          {goal ? (
            <Text>{goal.words}</Text>
          ) : (
            <List>
              <PickRow
                label={t("gym.results.goalFor")}
                value={aim?.name ?? t("gym.results.goalPick")}
                onPress={() => {
                  setSaid(null);
                  setPicking(true);
                }}
              />
            </List>
          )}
          {aim ? (
            <>
              <MeasureFields
                key={aim.id}
                measure={aim.measure}
                label={t("gym.results.toReach")}
                typed={typed}
                onType={(next) => {
                  setWrong(null);
                  setTyped(next);
                }}
                error={wrong}
                missing={t("gym.results.goalNumberMissing")}
              />
              {aim.best ? (
                <Text tone="muted">{t("gym.results.bestSoFar", { result: aim.best })}</Text>
              ) : null}
            </>
          ) : null}
        </>
      )}
      <DatePickerField
        mode="date"
        need="optional"
        label={t("gym.results.byDay")}
        value={by}
        startAt={today}
        years={{ from: Number(today.slice(0, 4)), to: Number(today.slice(0, 4)) + 5 }}
        onSave={setBy}
        onRemove={() => setBy(null)}
      />
      {goal?.kind === "words" ? (
        <Button
          label={
            goal.reachedOn
              ? t("gym.results.goalUnmark")
              : t(theirs ? "gym.results.goalMarkTheirs" : "gym.results.goalMark")
          }
          quiet
          disabled={busy}
          onPress={() => onSave({ done: !goal.reachedOn })}
        />
      ) : null}
      {onDelete ? (
        <Button
          label={t("gym.results.deleteGoal")}
          destructive
          disabled={busy}
          onPress={onDelete}
        />
      ) : null}
      <Sheet open={picking} title={t("gym.results.goalPick")} onClose={() => setPicking(false)}>
        {(["exercise", "test"] as const).map((of) => {
          const list = aims.filter((a) => a.kind === of);
          return list.length ? (
            <View key={of} style={styles.group}>
              <GroupHeading
                label={t(of === "exercise" ? "gym.results.pickLift" : "gym.results.pickTest")}
                hasCount={false}
              />
              <List>
                {list.map((a, i) => (
                  <OptionRow
                    key={a.id}
                    title={a.name}
                    hasDetail={Boolean(a.best)}
                    detail={a.best ?? ""}
                    selected={a.id === aim?.id}
                    divider={i > 0}
                    onPress={() => {
                      if (a.id !== aim?.id) setTyped({ main: "", reps: "" });
                      setAim(a);
                      setWrong(null);
                      setPicking(false);
                    }}
                  />
                ))}
              </List>
            </View>
          ) : null;
        })}
      </Sheet>
    </FormPage>
  );
}

/** What a goal can be a number in: the lifts they have logged, best known, and the tests. */
export function aimsOf(
  exercises: readonly {
    id: string;
    name: string | null;
    counts?: ResultMeasure | undefined;
    best: {
      load: number | null;
      reps: number | null;
      seconds: number | null;
      metres?: number | null | undefined;
    };
  }[],
  tests: readonly {
    id: string;
    name: string;
    measure: ResultMeasure;
    best: { value: number } | null;
  }[],
): GoalAim[] {
  return [
    ...exercises.flatMap((e): GoalAim[] => {
      if (!e.counts || !e.name) return [];
      const best =
        e.counts === "weight"
          ? e.best.load
          : e.counts === "time"
            ? e.best.seconds
            : e.counts === "distance"
              ? (e.best.metres ?? null)
              : e.best.reps;
      return [
        {
          id: e.id,
          kind: "exercise",
          name: e.name,
          measure: e.counts,
          best: best === null ? null : resultText(e.counts, best),
        },
      ];
    }),
    ...tests.map(
      (x): GoalAim => ({
        id: x.id,
        kind: "test",
        name: x.name,
        measure: x.measure,
        best: x.best ? resultText(x.measure, x.best.value) : null,
      }),
    ),
  ];
}

const styles = StyleSheet.create({
  card: {
    gap: theme.space.sm,
    padding: theme.space.md,
    borderRadius: theme.radius * 1.5,
    backgroundColor: theme.color.surface,
  },
  bar: {
    height: 10,
    borderRadius: 5,
    overflow: "hidden",
    backgroundColor: theme.color.border,
  },
  along: { height: 10, borderRadius: 5, backgroundColor: theme.color.primary },
  group: { gap: theme.space.sm },
});
