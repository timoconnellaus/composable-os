// Tests (stage 172): the gym's tests with this person's results, the whole workouts they have a
// result for, one of either opened to its graph and every result, and a result added or changed.
// The best, what is due and who may add are the host's answers (`x.programs.tests`).
import {
  dayWords,
  formatDay,
  howDone,
  type ProgramsHooks,
  type ResultShown,
  resultText,
  type TestShown,
  type WorkoutShown,
  whyNot,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { useState } from "react";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { EmptyState } from "../native-base/empty-state.tsx";
import { Fact } from "../native-base/fact.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { List } from "../native-base/list.tsx";
import { Notice } from "../native-base/notice.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { TrendLine } from "../native-base/trend-line.tsx";
import { ResultForm, type ResultFormOut } from "../programs-native-parts/result-form.tsx";
import { NotYet, ProgressFrame, type ProgressFrameProps } from "./progress-frame.tsx";

export type TestsHooks = Pick<ProgramsHooks, "useTests" | "useSaveResult" | "useRemoveResult">;

type At =
  | { on: "list" }
  | { on: "test"; id: string }
  | { on: "workout"; key: string }
  | { on: "add"; id: string; result: ResultShown | null };

/** What a row says under a test's name. */
function lineOf(
  results: readonly ResultShown[],
  best: ResultShown | null,
  latest: ResultShown | null,
  today: string,
): string {
  if (!latest || !best) return t("gym.results.noResult");
  if (results.length === 1) return dayWords(latest.date, today);
  if (best.id !== latest.id) {
    return t("gym.results.bestOn", { result: best.text, day: dayWords(best.date, today) });
  }
  // The one it took the place of: the last but one is what they remember.
  return t("gym.results.bestYetWas", { result: results.at(-2)?.text ?? "" });
}

const nextLine = (test: Pick<TestShown, "next">) =>
  test.next ? t("gym.results.nextTest", { day: formatDay(test.next, { year: false }) }) : "";

export function TestsTab({
  programs,
  personId,
  today,
  ...frame
}: ProgressFrameProps & { programs: TestsHooks; personId?: string | undefined; today: string }) {
  const read = programs.useTests(personId);
  const save = programs.useSaveResult();
  const remove = programs.useRemoveResult();
  const [at, setAt] = useState<At>({ on: "list" });
  const [problem, setProblem] = useState<string | null>(null);
  /** One just deleted, to bring back. */
  const [gone, setGone] = useState<{ test: string; result: ResultShown } | null>(null);
  const [said, setSaid] = useState<string | null>(null);

  if (!read.data) {
    return (
      <ProgressFrame {...frame}>
        <NotYet error={read.error} label="tests" shape="list" />
      </ProgressFrame>
    );
  }
  const { tests, workouts } = read.data;
  const open = (next: At) => {
    setProblem(null);
    setGone(null);
    setSaid(null);
    setAt(next);
  };
  const keep = async (testId: string, result: ResultFormOut) => {
    await save.mutateAsync({ testId, ...result, ...(personId ? { personId } : {}) });
    await read.refetch?.();
  };

  const test = at.on === "test" || at.on === "add" ? tests.find((x) => x.id === at.id) : undefined;
  if (at.on === "add" && test) {
    const was = at.result;
    return (
      <ResultForm
        key={was?.id ?? "new"}
        back={test.name}
        onBack={() => open({ on: "test", id: test.id })}
        title={was ? t("gym.results.resultOf") : t("gym.results.addResult")}
        measure={test.measure}
        whole={false}
        before={was}
        last={was ? null : (test.latest?.text ?? null)}
        today={today}
        busy={save.isPending || remove.isPending}
        problem={problem}
        onSave={(result) => {
          keep(test.id, was ? { ...result, date: was.date } : result).then(
            () => open({ on: "test", id: test.id }),
            (error: unknown) => setProblem(whyNot(error)),
          );
        }}
        onDelete={
          was
            ? () => {
                remove
                  .mutateAsync({ resultId: was.id })
                  .then(async (out) => {
                    await read.refetch?.();
                    open({ on: "test", id: test.id });
                    if (out.waiting) setSaid(t("gym.results.waiting"));
                    else setGone({ test: test.id, result: was });
                  })
                  .catch((error: unknown) => setProblem(whyNot(error)));
              }
            : undefined
        }
      />
    );
  }
  const back = { back: t("gym.training.progress"), onBack: () => open({ on: "list" }) };
  if (at.on === "test" && test) {
    return (
      <ResultsPage
        {...back}
        of={test}
        line={[
          t(test.better === "lower" ? "gym.results.lowerBetter" : "gym.results.higherBetter"),
          test.againEvery === 1
            ? t("gym.results.againWeek")
            : test.againEvery
              ? t("gym.results.again", { count: test.againEvery })
              : "",
        ]
          .filter(Boolean)
          .join(" · ")}
        next={nextLine(test)}
        today={today}
        add={
          test.mayAdd
            ? {
                label: t("gym.results.addResult"),
                onPress: () => open({ on: "add", id: test.id, result: null }),
              }
            : t("gym.results.coachAdds")
        }
        onOpen={test.mayAdd ? (result) => open({ on: "add", id: test.id, result }) : undefined}
        notice={
          gone
            ? {
                message: t("gym.results.deleted"),
                undo: () => {
                  const { test: of, result } = gone;
                  setGone(null);
                  keep(of, {
                    value: result.value,
                    date: result.date,
                    ...(result.note ? { note: result.note } : {}),
                  }).catch((error: unknown) => setSaid(whyNot(error)));
                },
              }
            : said
              ? { message: said }
              : null
        }
      />
    );
  }
  const workout = at.on === "workout" ? workouts.find((w) => w.key === at.key) : undefined;
  if (workout) {
    return (
      <ResultsPage
        {...back}
        of={workout}
        line={t("gym.results.wholeWorkout")}
        next=""
        today={today}
        add={null}
        notice={null}
      />
    );
  }
  return (
    <ProgressFrame {...frame}>
      {tests.length ? (
        <List>
          {tests.map((x, i) => (
            <ItemRow
              key={x.id}
              title={x.name}
              detail={lineOf(x.results, x.best, x.latest, today)}
              hasStatus={Boolean(x.next)}
              status={nextLine(x)}
              value={x.latest?.text}
              divider={i > 0}
              onPress={() => open({ on: "test", id: x.id })}
            />
          ))}
        </List>
      ) : workouts.length ? null : (
        <EmptyState
          title={t("gym.results.noTests")}
          line={personId ? t("gym.results.noTestsStaff") : null}
        />
      )}
      {workouts.length ? (
        <>
          <GroupHeading label={t("gym.results.workouts")} hasCount={false} />
          <List>
            {workouts.map((w, i) => (
              <ItemRow
                key={w.key}
                title={w.name}
                detail={lineOf(w.results, w.best, w.latest, today)}
                hasStatus={false}
                value={w.latest.text}
                divider={i > 0}
                onPress={() => open({ on: "workout", key: w.key })}
              />
            ))}
          </List>
        </>
      ) : null}
    </ProgressFrame>
  );
}

/** One test, or one workout done more than once: its graph, and every result, newest first. */
export function ResultsPage({
  back,
  onBack,
  of,
  line,
  next,
  today,
  add,
  onOpen,
  notice,
}: {
  back: string;
  onBack: () => void;
  of: TestShown | WorkoutShown;
  line: string;
  next: string;
  today: string;
  /** The button that adds one, or who does. */
  add: { label: string; onPress: () => void } | string | null;
  onOpen?: ((result: ResultShown) => void) | undefined;
  notice: { message: string; undo?: () => void } | null;
}) {
  const { results, best } = of;
  const [first, latest] = [results[0], results.at(-1)];
  return (
    <Screen>
      <BackHeader back={back} onBack={onBack} title={of.name} line={line} />
      {notice ? (
        <Notice
          tone="done"
          message={notice.message}
          hasAction={Boolean(notice.undo)}
          action={t("gym.results.undo")}
          {...(notice.undo ? { onAction: notice.undo } : {})}
        />
      ) : null}
      {results.length > 1 && first && latest ? (
        <TrendLine
          values={results.map((r) => r.value)}
          label={`${of.name}, ${first.text}, ${latest.text}`}
        />
      ) : null}
      {next ? <Text tone="muted">{next}</Text> : null}
      {typeof add === "string" ? <Text tone="muted">{add}</Text> : null}
      {add && typeof add !== "string" ? (
        <Button label={add.label} size="large" onPress={add.onPress} />
      ) : null}
      {results.length ? (
        <>
          <GroupHeading label={t("gym.results.results")} hasCount={false} />
          <List>
            {[...results].reverse().map((r, i) => {
              const how = howDone(r);
              const isBest = r.id === best?.id && results.length > 1;
              return (
                <ResultRow
                  key={r.id}
                  day={dayWords(r.date, today)}
                  how={how}
                  best={isBest}
                  value={resultText(r.measure, r.value)}
                  divider={i > 0}
                  onPress={onOpen ? () => onOpen(r) : undefined}
                />
              );
            })}
          </List>
        </>
      ) : (
        <EmptyState title={t("gym.results.noResults")} />
      )}
    </Screen>
  );
}

/** One result: pressed to change it, or to read when it is not theirs to change. */
function ResultRow({
  day,
  how,
  best,
  value,
  divider,
  onPress,
}: {
  day: string;
  how: string;
  best: boolean;
  value: string;
  divider: boolean;
  onPress?: (() => void) | undefined;
}) {
  return onPress ? (
    <ItemRow
      title={day}
      hasDetail={Boolean(how)}
      detail={how}
      hasStatus={false}
      strongStatus={best}
      status={t("gym.results.bestYet")}
      value={value}
      divider={divider}
      onPress={onPress}
    />
  ) : (
    <Fact
      label={[day, how, best ? t("gym.results.bestYet") : ""].filter(Boolean).join("\n")}
      value={value}
      divider={divider}
    />
  );
}
