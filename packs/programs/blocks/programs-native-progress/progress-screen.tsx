// A person's progress, for the mobile app (stage 41; its look stage 96 step 10): sessions done of
// those planned, this week's, and per exercise the best the host worked out; pressing an exercise
// shows its trend and each day's heaviest set. The views draw it; this file holds their data: the
// host's reads (x.programs.progress, x.programs.history, the person's sessions this week), nothing
// worked out here that the host decides.
//
// Stage 172 puts tests, body scans and goals beside the lifts, with a switch between them
// (drawing: .kim/mockups/gym/tests-scans-goals, "See your progress"). Tests and Scans are there
// only where the gym uses them; an app built before them shows the lifts alone.
import { addDays, formatDay, plural, weekOf } from "@composable-os/client";
import {
  aimsOf,
  type HistoryOut,
  type PastSession,
  type PastSessionsHooks,
  type ProgramsHooks,
  type ProgressOut,
  pastSessionsHook,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { type ReactNode, useState } from "react";
import { BackHeader } from "../native-base/back-header.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Segments } from "../native-base/segments.tsx";
import { ExerciseProgressView, type ExerciseProgressViewProps } from "./exercise-progress-view.tsx";
import { type GoalsHooks, GoalsTab } from "./goals-tab.tsx";
import { NotYet, ProgressFrame } from "./progress-frame.tsx";
import { ProgressView, type ProgressViewProps } from "./progress-view.tsx";
import { type ScanFiles, type ScansHooks, ScansTab } from "./scans-tab.tsx";
import { type TestsHooks, TestsTab } from "./tests-tab.tsx";

type LiftHooks = PastSessionsHooks &
  Pick<ProgramsHooks, "useHistory" | "useProgress" | "useGymToday">;
type ResultHooks = TestsHooks & ScansHooks & GoalsHooks;

/** An app built before tests, scans and goals has the lifts' hooks alone. */
export type ProgressHooks = LiftHooks & Partial<ResultHooks>;

const hasResults = (hooks: ProgressHooks): hooks is LiftHooks & ResultHooks =>
  Boolean(hooks.useTests && hooks.useScans && hooks.useGoals);

/** A day near today, as a row says it: "Tue 8 Dec". */
const shortDay = (date: string | null) => formatDay(date, { weekday: "short", year: false });

/** A best, as one number: the heaviest load, else the longest time, else the most reps. */
const bestText = (b: {
  load: number | null;
  reps: number | null;
  seconds: number | null;
  metres?: number | null | undefined;
}) =>
  b.load !== null
    ? `${b.load} kg`
    : b.seconds !== null
      ? `${b.seconds} s`
      : b.reps !== null
        ? plural(b.reps, "rep")
        : typeof b.metres === "number"
          ? `${b.metres} m`
          : "";

/** Progress's props from the host's answers. */
export function progressProps(
  {
    progress,
    week,
    today,
  }: { progress: ProgressOut; week: readonly PastSession[] | undefined; today: string },
  { onOpen, onBack }: { onOpen: (exerciseId: string) => void; onBack: () => void },
): ProgressViewProps {
  const sum = (pick: (a: ProgressOut["assignments"][number]) => number) =>
    progress.assignments.reduce((n, a) => n + pick(a), 0);
  const own = progress.own ?? 0;
  const ofAll = (done: number, set: number, all: number) => (set ? `${done} of ${all}` : `${done}`);
  const monday = weekOf(today);
  const thisWeek = (week ?? []).filter((s) => s.date !== null && s.date >= monday);
  return {
    // Their own workouts count with the program's. With no program nothing is set them, so it is
    // how many they did and not how many of how many.
    value: ofAll(
      sum((a) => a.done) + own,
      sum((a) => a.sessions),
      sum((a) => a.sessions) + own,
    ),
    value2: ofAll(
      thisWeek.filter((s) => s.state === "done").length,
      thisWeek.filter((s) => !s.own).length,
      thisWeek.length,
    ),
    // The first session the member has: progress counts from there.
    since: since(
      (week ?? []).reduce<string | null>(
        (first, s) => (s.date !== null && (first === null || s.date < first) ? s.date : first),
        null,
      ),
    ),
    trainingBack: onBack,
    itemRows: progress.exercises.map((e, i) => ({
      id: e.id,
      exerciseName: e.name ?? "Exercise",
      detail: [bestText(e.best), shortDay(e.last)].filter(Boolean).join(" · "),
      status: plural(e.sets, "set"),
      divider: i > 0,
      onPress: () => onOpen(e.id),
    })),
  };
}

/** The heaviest (else longest, else most) set of each day an exercise was done, oldest first. */
function bestPerDay(sets: HistoryOut["sets"]) {
  const days = new Map<string, HistoryOut["sets"][number]>();
  const measure = (s: HistoryOut["sets"][number]) =>
    s.actual.load ?? s.actual.metres ?? s.actual.seconds ?? s.actual.reps ?? 0;
  for (const s of sets) {
    if (!s.date) continue;
    const best = days.get(s.date);
    if (!best || measure(s) > measure(best)) days.set(s.date, s);
  }
  return [...days.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, set]) => ({ date, set, value: measure(set) }));
}

/** What a set did, short: "5 @ 67.5 kg", "32 s", "8 reps". */
const setText = (a: HistoryOut["sets"][number]["actual"]) =>
  typeof a.metres === "number" && a.load === null
    ? `${a.metres} m`
    : a.load !== null
      ? `${a.reps ?? a.seconds ?? ""}${a.seconds !== null && a.reps === null ? " s" : ""} @ ${a.load} kg`
      : a.seconds !== null
        ? `${a.seconds} s`
        : plural(a.reps ?? 0, "rep");

/** One exercise's props: its trend over the days it was done and each day's best set. */
export function exerciseProgressProps(
  history: HistoryOut,
  { onBack }: { onBack: () => void },
): ExerciseProgressViewProps {
  const days = bestPerDay(history.sets);
  const first = days[0];
  const last = days.at(-1);
  const unit = (v: number, at: (typeof days)[number]) =>
    at.set.actual.load !== null
      ? `${v} kg`
      : typeof at.set.actual.metres === "number"
        ? `${v} m`
        : at.set.actual.seconds !== null
          ? `${v} s`
          : `${v}`;
  return {
    exerciseName: history.exercise.name ?? "Exercise",
    line: plural(history.sets.length, "set") + " logged",
    progressBack: onBack,
    trendLineValues: days.map((d) => d.value),
    trendLineLabel:
      first && last
        ? `Best set each day, from ${unit(first.value, first)} to ${unit(last.value, last)}`
        : "Nothing logged yet",
    facts: [...days].reverse().map((d, i) => ({
      id: d.date,
      label: d.date,
      value: setText(d.set.actual),
      divider: i > 0,
    })),
  };
}

/** The line under Progress: since the member's first session ("Since Mon 3 Aug"). */
const since = (date: string | null) => (date ? `Since ${shortDay(date)}` /* TODO-words */ : "");

interface ScreenProps<H> {
  programs: H;
  /** The client whose progress a coach reads. Default the signed-in person's own. */
  personId?: string | undefined;
  /** Where back goes: the client's name, for a coach. Default Training. */
  back?: string | undefined;
  /** Back to where progress was opened from (Training). */
  onBack: () => void;
  /** The phone's camera and files, for the picture or PDF kept with a body scan. */
  files?: ScanFiles | undefined;
}

export function ProgressScreen({
  today,
  ...props
}: ScreenProps<ProgressHooks> & {
  /** The day shown. Default today, the gym's day. */
  today?: string;
}) {
  const { programs } = props;
  const gymToday = programs.useGymToday();
  const day = today ?? gymToday;
  // Not drawn until the gym's day is read: the week's sessions are counted on it.
  if (!day)
    return (
      <ProgressFrame
        back={props.back ?? t("gym.training.training")}
        onBack={props.onBack}
        tabs={null}
      >
        <NotYet error={null} label="progress" />
      </ProgressFrame>
    );
  // An app's hooks are fixed for its life, so which of the two is drawn never changes.
  return hasResults(programs) ? (
    <WithResults {...props} programs={programs} day={day} />
  ) : (
    <Lifts {...props} day={day} tabs={null} />
  );
}

type Tab = "lifts" | "tests" | "scans" | "goals";

function WithResults({
  programs,
  personId,
  back = t("gym.training.training"),
  onBack,
  files,
  day,
}: ScreenProps<LiftHooks & ResultHooks> & { day: string }) {
  const [tab, setTab] = useState<Tab>("lifts");
  const progress = programs.useProgress(personId ? { personId } : {});
  const tests = programs.useTests(personId);
  const scans = programs.useScans(personId);
  // Which parts there are is known before any is drawn, so the switch never changes under a thumb.
  // One that could not be read keeps its place and says so when it is opened.
  const read = (q: { data?: unknown; error: unknown }) => Boolean(q.data || q.error);
  if (!read(progress) || !read(tests) || !read(scans))
    return (
      <ProgressFrame back={back} onBack={onBack} tabs={null}>
        <NotYet error={null} label="progress" />
      </ProgressFrame>
    );
  const hasTests = !tests.data || tests.data.tests.length + tests.data.workouts.length > 0;
  const hasScans = !scans.data || scans.data.state === "on" || scans.data.scans.length > 0;
  const frame = {
    back,
    onBack,
    tabs: (
      <Segments
        segments={[
          { key: "lifts" as Tab, label: t("gym.results.lifts") },
          ...(hasTests ? [{ key: "tests" as Tab, label: t("gym.results.tests") }] : []),
          ...(hasScans ? [{ key: "scans" as Tab, label: t("gym.results.scans") }] : []),
          { key: "goals" as Tab, label: t("gym.results.goals") },
        ]}
        current={tab}
        onChange={setTab}
      />
    ),
  };
  const shared = { ...frame, programs, personId, today: day };
  if (tab === "tests" && hasTests) return <TestsTab {...shared} />;
  if (tab === "scans" && hasScans) return <ScansTab {...shared} files={files} />;
  if (tab === "goals")
    return (
      <GoalsTab
        {...shared}
        aims={aimsOf(progress.data?.exercises ?? [], tests.data?.tests ?? [])}
      />
    );
  return <Lifts {...shared} day={day} />;
}

function Lifts({
  programs,
  personId,
  day,
  back = t("gym.training.training"),
  onBack,
  tabs,
}: ScreenProps<LiftHooks> & { day: string; tabs: ReactNode }) {
  const progress = programs.useProgress(personId ? { personId } : {});
  const usePastPage = pastSessionsHook(programs, personId);
  const week = usePastPage({ until: addDays(weekOf(day), 6) });
  const [exercise, setExercise] = useState<string | null>(null);
  const history = programs.useHistory({
    exerciseId: exercise ?? "none",
    ...(personId ? { personId } : {}),
  });
  if (exercise && history.data)
    return (
      <ExerciseProgressView
        {...exerciseProgressProps(history.data, { onBack: () => setExercise(null) })}
      />
    );
  if (exercise)
    return (
      <Screen>
        <BackHeader
          back={t("gym.training.progress")}
          onBack={() => setExercise(null)}
          title={progress.data?.exercises.find((e) => e.id === exercise)?.name ?? "Exercise"}
        />
        <NotYet error={history.error} label="this exercise" />
      </Screen>
    );
  if (!progress.data)
    return (
      <ProgressFrame back={back} onBack={onBack} tabs={tabs}>
        <NotYet error={progress.error} label="lifts" />
      </ProgressFrame>
    );
  return (
    <ProgressView
      {...progressProps(
        { progress: progress.data, week: week.data?.sessions, today: day },
        { onOpen: setExercise, onBack },
      )}
      back={back}
      tabs={tabs}
    />
  );
}
