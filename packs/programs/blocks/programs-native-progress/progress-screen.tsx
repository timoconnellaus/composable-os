// A person's progress, for the mobile app (stage 41; its look stage 96 step 10): sessions done of
// those planned, this week's, and per exercise the best the host worked out; pressing an exercise
// shows its trend and each day's heaviest set. The views draw it; this file holds their data: the
// host's reads (x.programs.progress, x.programs.history, the person's sessions this week), nothing
// worked out here that the host decides.
import { addDays, formatDay, plural, weekOf } from "@composable-os/client";
import {
  type HistoryOut,
  type PastSession,
  type PastSessionsHooks,
  type ProgramsHooks,
  type ProgressOut,
  pastSessionsHook,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { useState } from "react";
import { BackHeader } from "../native-base/back-header.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { ExerciseProgressView, type ExerciseProgressViewProps } from "./exercise-progress-view.tsx";
import { ProgressView, type ProgressViewProps } from "./progress-view.tsx";

type Hooks = PastSessionsHooks & Pick<ProgramsHooks, "useHistory" | "useProgress" | "useGymToday">;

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

export function ProgressScreen({
  programs,
  personId,
  today,
  onBack,
}: {
  programs: Hooks;
  personId?: string;
  /** The day shown. Default today, the gym's day. */
  today?: string;
  /** Back to where progress was opened from (Training). */
  onBack: () => void;
}) {
  const gymToday = programs.useGymToday();
  const day = today ?? gymToday;
  // Not drawn until the gym's day is read: the week's sessions are counted on it.
  if (!day) return <Loading onBack={onBack} />;
  return <ProgressFor programs={programs} personId={personId} day={day} onBack={onBack} />;
}

function Loading({ onBack }: { onBack: () => void }) {
  return (
    <Screen>
      <BackHeader back={t("gym.training.training")} onBack={onBack} title="Progress" />
      <Text tone="muted" accessibilityRole="progressbar">
        Loading…
      </Text>
    </Screen>
  );
}

function ProgressFor({
  programs,
  personId,
  day,
  onBack,
}: {
  programs: Hooks;
  personId?: string | undefined;
  day: string;
  onBack: () => void;
}) {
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
  if (!progress.data || (exercise && history.error))
    return (
      <Screen>
        <BackHeader
          back={exercise ? "Progress" : t("gym.training.training")}
          onBack={exercise ? () => setExercise(null) : onBack}
          title={exercise ? "Exercise" : "Progress"}
        />
        {progress.error || history.error ? (
          <Text tone="danger" accessibilityRole="alert">
            We could not load your progress. Check the connection and try again.
          </Text>
        ) : (
          <Text tone="muted" accessibilityRole="progressbar">
            Loading…
          </Text>
        )}
      </Screen>
    );
  return (
    <ProgressView
      {...progressProps(
        { progress: progress.data, week: week.data?.sessions, today: day },
        { onOpen: setExercise, onBack },
      )}
    />
  );
}
