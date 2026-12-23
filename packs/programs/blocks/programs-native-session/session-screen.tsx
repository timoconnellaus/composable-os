// One session to do, for the mobile app (stage 41; its look stage 96 step 10): the session's
// blocks and exercises; an exercise's sets, ticked one tap each with the numbers shown (the
// suggestion), a done set changed on its own screen; the rest after a set; a timed set's clock;
// finishing, which says what was not ticked; and the session done. A member's own session, a
// class's (the level they take), or a coach logging for a client (`personId`). The views are
// generated from the design (session-view.tsx and the rest, design/apps/gym.figcraft#105366 to
// #105374); this file holds their data and what each press does.
//
// Every change shows at once and goes to the host through the pack's one queue
// (`useSessionLog`): in order, retried when it fails, flushed when the app goes to the background
// and when the screen is left, and it says when something could not be saved. The app gives the
// buzz at the end of a rest (`onRestDone`, for example `expo-haptics`), so this block needs no
// device package. The rest and a timed set are kept as times of the day with the session's log
// (`Running`): they are right after the phone was locked or the app was in the background, and
// they are still there when the session is left and opened again. It holds no rules: targets, whose session it is and what may be logged are the
// host's, and a set it refuses is shown with its reason.
import { plural } from "@composable-os/client";
import {
  describeDoneSets,
  describeSet,
  describeSets,
  exerciseKey,
  formatDay,
  holdSeconds,
  type Item,
  type LogState,
  levelExercises,
  levelLabel,
  levelOf,
  nothingRunning,
  notTicked,
  type ProgramsHooks,
  progressOf,
  type Running,
  restAfter,
  restAt,
  restLeft,
  type Session,
  type SessionExercise,
  type SetTarget,
  secondsBetween,
  setRow,
  stillRunning,
  timed,
  unsaved,
  weighed,
} from "@composable-os/pack-programs/client";
import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { DoneView, type DoneViewProps } from "./done-view.tsx";
import { ExerciseView, type ExerciseViewProps } from "./exercise-view.tsx";
import { FinishView, type FinishViewProps } from "./finish-view.tsx";
import { SessionView, type SessionViewProps } from "./session-view.tsx";
import { SetView, type SetViewProps } from "./set-view.tsx";
import { TimedRunningView } from "./timed-running-view.tsx";
import { TimedView, type TimedViewProps } from "./timed-view.tsx";

type Programs = Pick<ProgramsHooks, "useMarkSession" | "useSessionLog">;
type Log = ReturnType<Programs["useSessionLog"]>["log"];

/** One exercise of the session as it is done: its item, the exercise and its planned sets. */
export interface Step {
  item: string;
  exercise: string;
  targets: SetTarget[];
  note?: string;
}

/** Where the person is: the session, an exercise, one of its sets, finishing. */
type At =
  | { on: "session" }
  | { on: "exercise"; step: number }
  | { on: "set"; step: number; setNumber: number }
  | { on: "finish" };

/** Seconds as a clock: 90 is "1:30". */
export function clockText(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** The exercises an item has the person do: everyone's, then the chosen level's. */
function exercisesOf(item: Item, state: LogState) {
  // A plan read for a person has each progression made their own level (an item for everyone).
  if (item.kind === "progression") return [];
  if (item.kind === "all") return item.exercises;
  const level = item.levels.find((l) => l.level === levelOf(state, item.label));
  return [...(item.exercises ?? []), ...(level ? levelExercises(level) : [])];
}

/** The session's exercises in order, as the person does them. */
export function stepsOf(plan: Session | null, state: LogState): Step[] {
  return (plan?.blocks ?? []).flatMap((block) =>
    block.items.flatMap((item) =>
      exercisesOf(item, state).map((p) => ({
        item: item.label,
        exercise: p.exercise,
        targets: p.sets,
        ...(p.note ? { note: p.note } : {}),
      })),
    ),
  );
}

const noop = () => {};

/** A timed set's length in seconds, or 0. */
const lengthOf = (t: SetTarget) => ("seconds" in t ? Number(t.seconds) || 0 : 0);

const lastTime = (e: SessionExercise | undefined) =>
  e?.last.length ? `Last time ${describeDoneSets(e.last)}` : "";

/** The session's view: its blocks, each item's exercises (or its levels to choose from). */
export function sessionProps(
  { plan, session, state, names }: SessionData,
  {
    onOpen,
    onLevel,
    onBack,
    onStart,
  }: {
    onOpen: (step: number) => void;
    onLevel: (item: string, level: number) => void;
    onBack?: () => void;
    onStart: () => void;
  },
): SessionViewProps {
  const steps = stepsOf(plan, state);
  return {
    line: [session.programTitle, session.classTypeName, formatDay(session.date)]
      .filter(Boolean)
      .join(" · "),
    sessionName: session.name ?? "Session",
    note: plan?.warmup?.text ?? "",
    groupHeadings: (plan?.blocks ?? []).map((block) => {
      const rows = block.items.flatMap((item) => {
        const chosen = levelOf(state, item.label);
        // An item with levels and none chosen: its levels, to choose the one taken.
        if (item.kind === "levels" && chosen === undefined)
          return item.levels.map((l) => ({
            id: `${item.label}|level ${l.level}`,
            exerciseName: levelLabel(l),
            detail: item.label,
            status: "",
            onPress: () => onLevel(item.label, l.level),
          }));
        return exercisesOf(item, state).map((p) => {
          const step = steps.findIndex((s) => s.item === item.label && s.exercise === p.exercise);
          const done = p.sets.filter((_, i) => setRow(state, item.label, p.exercise, i + 1).done);
          return {
            id: exerciseKey(item.label, p.exercise),
            exerciseName: names.get(p.exercise)?.name ?? "Exercise",
            detail: describeSets(p.sets),
            status: done.length
              ? `${done.length} of ${p.sets.length} done`
              : lastTime(names.get(p.exercise)),
            onPress: () => onOpen(step),
          };
        });
      });
      return {
        id: block.label,
        label: block.rounds ? `${block.label} · ${plural(block.rounds, "round")}` : block.label,
        itemRows: rows.map((r, i) => ({ ...r, divider: i > 0 })),
      };
    }),
    trainingBack: onBack ?? noop,
    startPress: onStart,
  };
}

interface SessionData {
  plan: Session | null;
  session: {
    name: string | null;
    programTitle: string | null;
    classTypeName: string | null;
    date: string | null;
  };
  state: LogState;
  names: Map<string, SessionExercise>;
}

export function SessionScreen({
  programs,
  sessionId,
  personId,
  onBack,
  onRestDone,
  defaultRest = 90,
}: {
  programs: Programs;
  sessionId: string;
  personId?: string;
  /** Back to where the session was opened from (the app's navigation). */
  onBack?: () => void;
  onRestDone?: () => void;
  /** Seconds of rest after a set whose plan names none. */
  defaultRest?: number;
}) {
  const { detail, log, state } = programs.useSessionLog({
    sessionId,
    ...(personId ? { personId } : {}),
  });
  const mark = programs.useMarkSession();
  const [at, setAt] = useState<At>({ on: "session" });
  const [now, setNow] = useState(Date.now());
  const running = log.getRunning();
  const { restUntil, hold: clock } = running;
  const setRestUntil = (until: number | null) =>
    log.setRunning({ ...log.getRunning(), restUntil: until });
  const setClock = (hold: Running["hold"]) => log.setRunning({ ...log.getRunning(), hold });
  const [finished, setFinished] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [startedAt] = useState(Date.now());

  // Nothing waits when the app goes to the background or the screen is left: what is queued is
  // sent now (and, if it cannot be, it stays queued and the screen says so when it is back).
  useEffect(() => {
    const sub = AppState.addEventListener("change", (next) => {
      if (next !== "active") void log.flush();
      // Back in front: the clocks are read again at once, not at the next tick.
      else setNow(Date.now());
    });
    return () => {
      sub.remove();
      void log.flush();
    };
  }, [log]);
  // A timed set under way when the session is opened again: straight to its exercise.
  const loaded = detail.data;
  const isLoaded = Boolean(loaded);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when the session arrives
  useEffect(() => {
    if (!loaded) return;
    // A session already done has no clocks; a hold walked away from an hour ago is dropped.
    log.setRunning(
      loaded.session.state === "done" ? nothingRunning : stillRunning(log.getRunning(), Date.now()),
    );
    const held = log.getRunning().hold;
    if (!held) return;
    const plan = loaded.session.plan as unknown as Session | null;
    const step = stepsOf(plan, log.getState()).findIndex(
      (s) => s.item === held.item && s.exercise === held.exercise,
    );
    if (step >= 0) setAt({ on: "exercise", step });
  }, [isLoaded, log]);
  // One clock for the rest and a timed set, from times of the day, so the phone locking or the
  // app going to the background does not stop or slow them.
  const ticking = restUntil !== null || clock !== null;
  useEffect(() => {
    if (!ticking) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [ticking]);
  // The rest is over: the buzz when the person watched it end, none when it ended while the
  // phone was locked or the session was left.
  const rest = restAt(running, now);
  useEffect(() => {
    if (rest !== "ended" && rest !== "missed") return;
    log.setRunning({ ...log.getRunning(), restUntil: null });
    if (rest === "ended") onRestDone?.();
  }, [rest, log, onRestDone]);

  if (detail.isPending)
    return (
      <Screen title="Session">
        <Text tone="muted" accessibilityRole="progressbar">
          Loading…
        </Text>
      </Screen>
    );
  if (!detail.data)
    return (
      <Screen title="Session">
        <Text tone="danger" accessibilityRole="alert">
          We could not load this session. Check the connection and try again.
        </Text>
      </Screen>
    );
  const { session, exercises } = detail.data;
  const plan = session.plan as unknown as Session | null;
  const names = new Map(exercises.map((e) => [e.id, e]));
  const data: SessionData = { plan, session, state, names };
  const steps = stepsOf(plan, state);
  const progress = progressOf(state);
  const setsDone = `${progress.done} of ${progress.planned} sets done`;
  const nameOf = (id: string) => names.get(id)?.name ?? "Exercise";
  const toSession = () => setAt({ on: "session" });

  const finish = async (anyway: boolean) => {
    setSaid(null);
    if (notTicked(state).length && !anyway) {
      setAt({ on: "finish" });
      return;
    }
    if (!(await log.flush())) {
      setSaid("Some sets are not saved yet. They are sent when the connection is back.");
      return;
    }
    if (session.kind === "personal") {
      try {
        await mark.mutateAsync({ sessionId, state: "done" });
        detail.refetch?.();
      } catch (e) {
        setSaid((e as { message?: string }).message ?? "We could not mark the session done.");
        return;
      }
    }
    // Finished: nothing counts any more (a hold left running on another exercise).
    log.setRunning(nothingRunning);
    setFinished(true);
  };

  if (finished || session.state === "done")
    return (
      <DoneView
        {...doneProps(data, setsDone, Math.round((Date.now() - startedAt) / 60000), { onBack })}
      />
    );

  if (at.on === "finish")
    return (
      <FinishView
        {...finishProps(
          state,
          nameOf,
          `${setsDone} · ${plural(Math.round((Date.now() - startedAt) / 60000), "min")}`,
          {
            onBack: toSession,
            onKeepGoing: toSession,
            onFinish: () => void finish(true),
          },
        )}
      />
    );

  const step = at.on === "session" ? undefined : steps[at.step];
  if (!step || at.on === "session")
    return (
      <SessionView
        {...sessionProps(data, {
          onOpen: (i) => setAt({ on: "exercise", step: i }),
          onLevel: (item, level) => log.dispatch({ type: "level", item, level }),
          onBack,
          onStart: () => {
            // The first exercise with a set still to do.
            const next = steps.findIndex((s) =>
              s.targets.some((_, i) => !setRow(state, s.item, s.exercise, i + 1).done),
            );
            setAt({ on: "exercise", step: Math.max(0, next) });
          },
        })}
      />
    );

  const exercise = names.get(step.exercise);
  const withLoad = weighed(
    state.exercises[exerciseKey(step.item, step.exercise)],
    exercise?.measure ?? null,
  );
  // The line under the exercise's name: what the program sets for it ("4 × 5 reps @ 67.5 kg").
  const sessionLine = describeSets(step.targets);
  const rows = step.targets.map((target, i) => ({
    target,
    setNumber: i + 1,
    row: setRow(state, step.item, step.exercise, i + 1),
  }));
  const nextSet = rows.find((r) => !r.row.done);
  const tick = (setNumber: number, target: SetTarget, values?: { seconds: string }) => {
    log.dispatch({
      type: "tick",
      item: step.item,
      exercise: step.exercise,
      setNumber,
      ...(values ? { values } : {}),
    });
    setRestUntil(Date.now() + restAfter(target, defaultRest) * 1000);
    setNow(Date.now());
  };
  const following = steps[at.step + 1];
  const onNext = () =>
    following ? setAt({ on: "exercise", step: at.step + 1 }) : void finish(false);

  if (at.on === "set") {
    const r = rows[at.setNumber - 1];
    if (r)
      return (
        <SetView
          {...setProps(step, r, nameOf(step.exercise), withLoad, log, () =>
            setAt({ on: "exercise", step: at.step }),
          )}
        />
      );
  }

  if (step.targets.every(timed)) {
    const held = clock !== null && clock.item === step.item && clock.exercise === step.exercise;
    const doing = nextSet ?? rows[rows.length - 1];
    if (held && clock && doing)
      return (
        <TimedRunningView
          exerciseName={nameOf(step.exercise)}
          text={clockText(holdSeconds(running, now) ?? 0)}
          n={clock.setNumber}
          total={rows.length}
          seconds={lengthOf(doing.target)}
          sessionLine={sessionLine}
          sessionBack={toSession}
          stopPress={() => {
            setClock(null);
            tick(clock.setNumber, doing.target, {
              seconds: String(secondsBetween(clock.from, Date.now())),
            });
          }}
        />
      );
    return (
      <TimedView
        {...timedProps(rows, nameOf(step.exercise), exercise, restLeft(running, now), {
          onBack: toSession,
          onStart:
            doing && !doing.row.done
              ? () => {
                  setRestUntil(null);
                  // A hold left running on another exercise was walked away from: this one
                  // takes its place.
                  setClock({
                    item: step.item,
                    exercise: step.exercise,
                    setNumber: doing.setNumber,
                    from: Date.now(),
                  });
                  setNow(Date.now());
                }
              : onNext,
          onCancel: () => setRestUntil(null),
        })}
        sessionLine={sessionLine}
      />
    );
  }

  const waiting = unsaved(state);
  const refused = rows.find((r) => r.row.error);
  const resting = restUntil !== null && Boolean(nextSet);
  const props: ExerciseViewProps = {
    rest: resting && !refused,
    noSignal: Boolean(waiting && state.failure) && !refused,
    notSaved: Boolean(refused),
    exerciseName: nameOf(step.exercise),
    exerciseName2: following ? nameOf(following.exercise) : "",
    line: said ?? setsDone,
    text: restUntil === null ? "" : clockText(restLeft(running, now) ?? 0),
    n: (refused ?? nextSet)?.setNumber ?? rows.length,
    total: rows.length,
    count: waiting,
    checkRows: [],
    checkRows2: [],
    sessionLine,
    sessionBack: toSession,
    nextPress: onNext,
    skipTheRestPress: () => setRestUntil(null),
    saveSetAgainPress: () => void log.flush(),
  };
  const checkRows = rows.map(({ target, setNumber, row }, i) => {
    const shown = describeAmount(row.values, target, withLoad);
    return {
      id: String(setNumber),
      quantity: String(setNumber),
      title: shown,
      detail: lastTime(exercise),
      hasDetail: !row.error,
      ...(row.error ? { mark: row.error } : {}),
      state: (row.error ? "problem" : row.done ? "checked" : "waiting") as
        | "problem"
        | "checked"
        | "waiting",
      divider: i > 0,
      // A set not done is ticked with the numbers shown; a done one is changed on its own screen.
      onPress: () =>
        row.done ? setAt({ on: "set", step: at.step, setNumber }) : tick(setNumber, target),
    };
  });
  props.checkRows = checkRows.map(({ mark: _m, hasDetail: _h, ...r }) => r);
  props.checkRows2 = checkRows;
  return <ExerciseView {...props} />;
}

/** A set's numbers as the row says them: "5 reps @ 67.5 kg". */
function describeAmount(
  values: { reps?: string | null; seconds?: string | null; load?: string | null },
  target: SetTarget,
  withLoad: boolean,
): string {
  if (!values.reps && !values.seconds) return describeSet(target);
  const amount = values.seconds ? `${values.seconds} s` : `${values.reps} reps`;
  return withLoad && values.load ? `${amount} @ ${values.load} kg` : amount;
}

/** A done set, changed: its reps (or seconds), its weight and how hard it felt. */
export function setProps(
  step: Step,
  {
    setNumber,
    row,
    target,
  }: { setNumber: number; row: ReturnType<typeof setRow>; target: SetTarget },
  exerciseName: string,
  withLoad: boolean,
  log: Log,
  onDone: () => void,
): SetViewProps {
  const at = { item: step.item, exercise: step.exercise, setNumber };
  const count = timed(target) ? "seconds" : "reps";
  const num = (s: string | null | undefined) => Number(s ?? 0) || 0;
  return {
    exerciseName,
    setTitle: `Set ${setNumber}`,
    n: setNumber,
    reps: "reps" in target ? Number(target.reps) || 0 : lengthOf(target),
    load: target.load !== undefined ? String(target.load) : "",
    reps2: num(row.values[count]),
    weight: withLoad ? num(row.values.load) : 0,
    effort: row.rpe ?? 0,
    nativeStepperLabel: count === "reps" ? "Reps" : "Seconds",
    unit: count === "reps" ? "reps" : "s",
    unit2: "kg",
    unit3: "RPE",
    nativeStepperChange: (v: number) =>
      log.dispatch({ type: "edit", ...at, field: count, text: String(v) }),
    nativeStepperLabel2: "Weight",
    nativeStepperChange2: (v: number) =>
      log.dispatch({ type: "edit", ...at, field: "load", text: String(v) }),
    nativeStepperLabel3: "Effort",
    nativeStepperChange3: (v: number) =>
      log.dispatch({ type: "rpe", ...at, rpe: v > 0 ? v : null }),
    plannedBack: onDone,
    saveSetPress: () => {
      void log.flush();
      onDone();
    },
  };
}

/** A timed exercise: its sets, the next one's length, and the rest before it. */
function timedProps(
  rows: { target: SetTarget; setNumber: number; row: ReturnType<typeof setRow> }[],
  exerciseName: string,
  exercise: SessionExercise | undefined,
  restFor: number | null,
  { onBack, onStart, onCancel }: { onBack: () => void; onStart: () => void; onCancel: () => void },
): Omit<TimedViewProps, "sessionLine"> {
  const next = rows.find((r) => !r.row.done);
  return {
    getReady: restFor !== null && Boolean(next),
    exerciseName,
    text: clockText(restFor ?? (next ? lengthOf(next.target) : 0)),
    // Getting ready: the seconds left before the hold starts.
    text2: String(restFor ?? 0),
    n: next?.setNumber ?? rows.length,
    total: rows.length,
    countRows: rows.map(({ setNumber, row }, i) => ({
      id: String(setNumber),
      title: `Set ${setNumber}`,
      detail: lastTime(exercise),
      state: row.done ? "counted" : "waiting",
      ...(row.done && row.values.seconds ? { count: `${row.values.seconds} s` } : {}),
      divider: i > 0,
    })),
    sessionBack: onBack,
    startPress: onStart,
    cancelPress: onCancel,
  };
}

/** What is not ticked yet, before finishing. */
function finishProps(
  state: LogState,
  nameOf: (id: string) => string,
  line: string,
  {
    onBack,
    onKeepGoing,
    onFinish,
  }: { onBack: () => void; onKeepGoing: () => void; onFinish: () => void },
): FinishViewProps {
  return {
    rows: notTicked(state).map((n, i) => ({
      id: `${n.item}|${n.exercise}`,
      exerciseName: nameOf(n.exercise),
      detail:
        n.setNumbers.length === 1 ? `Set ${n.setNumbers[0]}` : `Sets ${n.setNumbers.join(", ")}`,
      divider: i > 0,
    })),
    count: String(notTicked(state).length),
    line,
    sessionBack: onBack,
    keepGoingPress: onKeepGoing,
    finishAnywayPress: onFinish,
  };
}

/** The session done: its sets, the heaviest set and the longest hold. */
function doneProps(
  { plan, session, state, names }: SessionData,
  setsDone: string,
  minutes: number,
  { onBack }: { onBack?: () => void },
): DoneViewProps {
  let heaviest: { load: number; exercise: string } | null = null;
  let longest: { seconds: number; exercise: string } | null = null;
  for (const step of stepsOf(plan, state))
    for (let n = 1; n <= step.targets.length; n += 1) {
      const row = setRow(state, step.item, step.exercise, n);
      if (!row.done) continue;
      const load = Number(row.values.load ?? 0);
      const seconds = Number(row.values.seconds ?? 0);
      if (load && (!heaviest || load > heaviest.load)) heaviest = { load, exercise: step.exercise };
      if (seconds && (!longest || seconds > longest.seconds))
        longest = { seconds, exercise: step.exercise };
    }
  const nameOf = (id: string) => (names.get(id)?.name ?? "exercise").toLowerCase();
  return {
    sessionName: session.name ?? "Session",
    value: setsDone.replace(/ sets done$/, ""),
    label: heaviest ? `Heaviest set, ${nameOf(heaviest.exercise)}` : "",
    value2: heaviest ? `${heaviest.load} kg` : "",
    label2: longest ? `Longest hold, ${nameOf(longest.exercise)}` : "",
    value3: longest ? `${longest.seconds} s` : "",
    itemRows: [],
    minutes,
    trainingBack: onBack ?? noop,
  };
}
