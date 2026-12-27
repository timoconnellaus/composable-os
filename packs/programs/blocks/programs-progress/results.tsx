// Tests, goals and body scans on the web (stage 172), under a person's lifts: for a member, and for
// the coach they are with (`personId`). The best, what is due, how far along a goal is, whether
// scans are on and who may read or add one are the host's answers; this lays them out. Nothing
// here says a body number is good or bad.

import {
  dayWords,
  formatDay,
  howDone,
  type ProgramsHooks,
  type ProgressOut,
  type ResultShown,
  type TestShown,
  type TestsOut,
  type WorkoutShown,
  whyNot,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "../ui-card/card.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { LineChart } from "../ui-line-chart/line-chart.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui-table/table.tsx";
import { GoalsCard } from "./goals-card.tsx";
import { ResultDialog } from "./result-dialog.tsx";
import { ScansCard } from "./scans-card.tsx";

export type ResultsHooks = Pick<
  ProgramsHooks,
  | "useGoals"
  | "useGoalWrites"
  | "useGymToday"
  | "useRemoveResult"
  | "useSaveResult"
  | "useScanFile"
  | "useScans"
  | "useScanWrites"
  | "useSendScanFile"
  | "useTests"
>;

/** Whether an app's hooks have them all: one built before tests, scans and goals has none. */
export const hasResults = (hooks: Partial<ResultsHooks>): hooks is ResultsHooks =>
  Boolean(
    hooks.useTests && hooks.useScans && hooks.useGoals && hooks.useScanFile && hooks.useGymToday,
  );

/** The most points a graph shows with their numbers over them: the latest ones. */
export const GRAPH_POINTS = 10;

export function Results({
  programs,
  personId,
  progress,
}: {
  programs: ResultsHooks;
  personId?: string | undefined;
  /** Their lifts, which a goal can be a number in. */
  progress: ProgressOut | undefined;
}) {
  const today = programs.useGymToday();
  const tests = programs.useTests(personId);
  const goals = programs.useGoals(personId);
  if (!today) return <PageSkeleton inPage shape="list" label="goals and tests" />;
  // A result moves the goal it counts to.
  const reread = async () => {
    await Promise.all([tests.refetch?.(), goals.refetch?.()]);
  };
  const shared = { programs, personId, today };
  return (
    <>
      <GoalsCard
        {...shared}
        read={goals}
        reread={reread}
        progress={progress}
        tests={tests.data?.tests ?? []}
      />
      {tests.error ? (
        <FieldError>{t("gym.results.notLoaded")}</FieldError>
      ) : tests.data ? (
        <TestsCard {...shared} read={tests.data} reread={reread} />
      ) : (
        <PageSkeleton inPage shape="list" label="tests" />
      )}
      <ScansCard {...shared} />
    </>
  );
}

function TestsCard({
  programs,
  personId,
  today,
  read,
  reread,
}: {
  programs: ResultsHooks;
  personId?: string | undefined;
  today: string;
  read: TestsOut;
  reread: () => Promise<void>;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ test: TestShown; result: ResultShown | null } | null>(
    null,
  );
  /** One just deleted, to bring back. */
  const [gone, setGone] = useState<{ testId: string; result: ResultShown } | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const save = programs.useSaveResult();
  const remove = programs.useRemoveResult();
  const who = personId ? { personId } : {};
  // A member has nothing to read where the gym has no tests.
  if (!read.tests.length && !read.workouts.length) {
    return personId ? (
      <Card>
        <CardHeader>
          <CardTitle>{t("gym.results.tests")}</CardTitle>
        </CardHeader>
        <CardContent>
          <EmptyState
            title={t("gym.results.noTests")}
            description={t("gym.results.noTestsStaff")}
          />
        </CardContent>
      </Card>
    ) : null;
  }
  const undo = async () => {
    if (!gone) return;
    const { testId, result } = gone;
    setGone(null);
    try {
      await save.mutateAsync({
        testId,
        value: result.value,
        date: result.date,
        ...(result.note ? { note: result.note } : {}),
        ...who,
      });
      await reread();
    } catch (error) {
      setSaid(whyNot(error));
    }
  };
  const rows: { key: string; of: TestShown | WorkoutShown; test: TestShown | null }[] = [
    ...read.tests.map((test) => ({ key: test.id, of: test, test })),
    ...read.workouts.map((w) => ({ key: w.key, of: w, test: null })),
  ];
  return (
    <Card data-cos="part:programs.tests">
      <CardHeader>
        <CardTitle>{t("gym.results.tests")}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        {gone || said ? (
          <p role="status" className="flex items-center gap-3 text-sm">
            {said ?? t("gym.results.deleted")}
            {gone ? (
              <Button size="xs" variant="outline" onClick={() => void undo()}>
                {t("gym.results.undo")}
              </Button>
            ) : null}
          </p>
        ) : null}
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("gym.results.test")}</TableHead>
              <TableHead>{t("gym.results.latest")}</TableHead>
              <TableHead className="max-sm:hidden">{t("gym.results.best")}</TableHead>
              <TableHead className="max-md:hidden">{t("gym.results.next")}</TableHead>
              <TableHead>
                <span className="sr-only">{t("gym.results.results")}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(({ key, of, test }) => (
              <TableRow key={key}>
                <TableCell className="whitespace-normal">
                  {of.name}
                  {test ? null : (
                    <span className="block text-muted-foreground">
                      {t("gym.results.wholeWorkout")}
                    </span>
                  )}
                </TableCell>
                <TableCell>
                  {of.latest ? (
                    <>
                      <span className="font-medium">{of.latest.text}</span>
                      <span className="block text-muted-foreground">
                        {dayWords(of.latest.date, today)}
                      </span>
                    </>
                  ) : (
                    <span className="text-muted-foreground">{t("gym.results.noResult")}</span>
                  )}
                </TableCell>
                <TableCell className="max-sm:hidden">{of.best?.text ?? ""}</TableCell>
                <TableCell className="max-md:hidden">
                  {test?.next
                    ? t("gym.results.weekOf", { day: formatDay(test.next, { year: false }) })
                    : ""}
                </TableCell>
                <TableCell>
                  <span className="flex flex-wrap justify-end gap-2">
                    {of.results.length ? (
                      <Button
                        size="xs"
                        variant="ghost"
                        aria-expanded={open === key}
                        aria-label={`${t("gym.results.results")}, ${of.name}`}
                        onClick={() => setOpen(open === key ? null : key)}
                      >
                        {t("gym.results.results")}
                      </Button>
                    ) : null}
                    {test?.mayAdd ? (
                      <Button
                        size="xs"
                        variant="outline"
                        aria-label={`${t("gym.results.addResult")}, ${of.name}`}
                        onClick={() => {
                          setGone(null);
                          setSaid(null);
                          setEditing({ test, result: null });
                        }}
                      >
                        {t("gym.results.add")}
                      </Button>
                    ) : null}
                  </span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {rows
          .filter((r) => r.key === open)
          .map(({ key, of, test }) => (
            <ResultsOf
              key={key}
              of={of}
              today={today}
              onOpen={test?.mayAdd ? (result) => setEditing({ test, result }) : undefined}
            />
          ))}
      </CardContent>
      {editing ? (
        <ResultDialog
          title={editing.result ? t("gym.results.resultOf") : `${editing.test.name}`}
          measure={editing.test.measure}
          whole={false}
          theirs={Boolean(personId)}
          before={editing.result}
          last={editing.result ? null : (editing.test.latest?.text ?? null)}
          today={today}
          save={async (result) => {
            await save.mutateAsync({
              testId: editing.test.id,
              ...result,
              ...(editing.result ? { date: editing.result.date } : {}),
              ...who,
            });
            await reread();
          }}
          onDelete={
            editing.result
              ? async () => {
                  const { test, result } = editing;
                  if (!result) return;
                  const out = await remove.mutateAsync({ resultId: result.id });
                  await reread();
                  if (out.waiting) setSaid(t("gym.results.waiting"));
                  else setGone({ testId: test.id, result });
                }
              : undefined
          }
          onClose={() => setEditing(null)}
        />
      ) : null}
    </Card>
  );
}

/** One test's, or one workout's, graph and every result, newest first. */
function ResultsOf({
  of,
  today,
  onOpen,
}: {
  of: TestShown | WorkoutShown;
  today: string;
  onOpen?: ((result: ResultShown) => void) | undefined;
}) {
  return (
    <section aria-label={of.name} className="grid gap-3 rounded-md border p-3">
      <h3 className="text-sm font-semibold">{of.name}</h3>
      {of.results.length > 1 ? (
        <LineChart
          label={of.name}
          points={of.results.slice(-GRAPH_POINTS).map((r) => ({
            // The graph's own room is short: 9 rounds and 12 reps are "9 + 12" over a point.
            label: r.text.replace(/ rounds?/, "").replace(/ reps?$/, ""),
            value: r.value,
          }))}
        />
      ) : null}
      <ul className="grid divide-y text-sm">
        {[...of.results].reverse().map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-4 py-2">
            <span className="min-w-0">
              {dayWords(r.date, today)}
              {howDone(r) ? (
                <span className="block text-muted-foreground">{howDone(r)}</span>
              ) : null}
              {r.id === of.best?.id && of.results.length > 1 ? (
                <span className="block font-medium">{t("gym.results.bestYet")}</span>
              ) : null}
            </span>
            <span className="flex shrink-0 items-center gap-3">
              <span className="font-medium">{r.text}</span>
              {onOpen ? (
                <Button
                  size="xs"
                  variant="ghost"
                  aria-label={`${t("gym.results.resultOf")}, ${dayWords(r.date, today)}`}
                  onClick={() => onOpen(r)}
                >
                  {t("gym.results.change")}
                </Button>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
