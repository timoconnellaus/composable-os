// One session to do, for the mobile app (stage 41; its look stage 96 step 10): the session's
// blocks and exercises; an exercise's sets, ticked one tap each with the numbers shown (the
// suggestion), a done set changed on its own screen; the rest after a set; a timed set's clock;
// finishing, which says what was not ticked; and the session done. A member's own session, a
// class's (the level they take), or a coach logging for a client (`personId`). The views are
// written by hand from the shared phone parts, to match what the owner agreed (ADR 1770); this
// file holds their data and what each press does.
//
// Every change shows at once and goes to the host through the pack's one queue
// (`useSessionLog`): in order, retried when it fails, flushed when the app goes to the background
// and when the screen is left, and it says when something could not be saved. The app gives the
// buzz at the end of a rest (`onRestDone`, for example `expo-haptics`), so this block needs no
// device package. The rest and a timed set are kept as times of the day with the session's log
// (`Running`): they are right after the phone was locked or the app was in the background, and
// they are still there when the session is left and opened again. It holds no rules: targets, whose session it is and what may be logged are the
// host's, and a set it refuses is shown with its reason.
//
// A session whose last part is done for time, or for as many rounds as possible, has one result
// for the whole workout (stage 172): a row at the foot and on the session done, with theirs last
// time, and its form. An app built before it goes on without.

import { plural } from "@composable-os/client";
import {
  type DemoVideoProps,
  demoKindOf,
  demoVideoOf,
  describeDoneSets,
  describeSet,
  describeSets,
  exerciseKey,
  formatDay,
  holdAt,
  howDone,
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
  sessionFrom,
  setRow,
  stillRunning,
  timed,
  unsaved,
  weighed,
  whyNot,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { type ReactNode, useEffect, useState } from "react";
import { AppState, Linking } from "react-native";
import { BackHeader } from "../native-base/back-header.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { restShare } from "../native-base/rest-bar.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Stepper } from "../native-base/stepper.tsx";
import { Text } from "../native-base/text.tsx";
import { VideoStrip } from "../native-base/video-strip.tsx";
import { ResultForm } from "../programs-native-parts/result-form.tsx";
import { DoneView, type DoneViewProps } from "./done-view.tsx";
import { ExerciseView, type ExerciseViewProps } from "./exercise-view.tsx";
import { FinishView, type FinishViewProps } from "./finish-view.tsx";
import { HoldView } from "./hold-view.tsx";
import { SessionView, type SessionViewProps } from "./session-view.tsx";
import { SetView, type SetViewProps } from "./set-view.tsx";
import type { WholeRow } from "./whole-row.tsx";

type ResultHooks = Pick<ProgramsHooks, "useSaveResult" | "useWorkoutResult">;
type Programs = Pick<ProgramsHooks, "useMarkSession" | "useSessionLog"> & Partial<ResultHooks>;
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
  | { on: "finish" }
  | { on: "result" };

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
const lengthOf = (t: SetTarget | undefined) => (t && "seconds" in t ? Number(t.seconds) || 0 : 0);

/** Seconds to get ready before a timed set's clock starts. */
const GET_READY = 3;

/** The planned set a timed set under way is doing. */
function holdTarget(
  plan: Session | null,
  log: Log,
  hold: NonNullable<Running["hold"]>,
): SetTarget | undefined {
  return stepsOf(plan, log.getState()).find(
    (s) => s.item === hold.item && s.exercise === hold.exercise,
  )?.targets[hold.setNumber - 1];
}

const lastTime = (e: SessionExercise | undefined) =>
  e?.last.length ? `Last time ${describeDoneSets(e.last)}` : "";

/** The session's view: its blocks, each item's exercises (or its levels to choose from). */
export function sessionProps(
  { plan, session, state, names }: SessionData,
  {
    onOpen,
    onLevel,
    onBack,
    onFinish,
  }: {
    onOpen: (step: number) => void;
    onLevel: (item: string, level: number) => void;
    onBack?: () => void;
    onFinish: () => void;
  },
): Omit<SessionViewProps, "rest" | "problem" | "finishing" | "whole"> {
  const steps = stepsOf(plan, state);
  return {
    line: [sessionFrom(session), session.classTypeName, formatDay(session.date)]
      .filter(Boolean)
      .join(" · "),
    sessionName: session.name ?? "Session",
    note: plan?.warmup?.text ?? "",
    blocks: (plan?.blocks ?? []).map((block) => {
      const rows = block.items.flatMap((item) => {
        const chosen = levelOf(state, item.label);
        // An item with levels and none chosen: its levels, to choose the one taken.
        if (item.kind === "levels" && chosen == null)
          return item.levels.map((l) => ({
            id: `${item.label}|level ${l.level}`,
            exerciseName: levelLabel(l),
            detail: item.label,
            status: "",
            started: false,
            onPress: () => onLevel(item.label, l.level),
          }));
        return exercisesOf(item, state).map((p) => {
          const step = steps.findIndex((s) => s.item === item.label && s.exercise === p.exercise);
          const done = p.sets.filter((_, i) => setRow(state, item.label, p.exercise, i + 1).done);
          return {
            id: exerciseKey(item.label, p.exercise),
            exerciseName: names.get(p.exercise)?.name ?? "Exercise",
            // Of a level's alternatives the person does one.
            detail: [
              state.exercises[exerciseKey(item.label, p.exercise)]?.oneOf
                ? t("gym.programs.oneOfThese")
                : "",
              describeSets(p.sets),
            ]
              .filter(Boolean)
              .join(" · "),
            status: t("gym.session.setsOf", { done: done.length, total: p.sets.length }),
            started: done.length > 0,
            onPress: () => onOpen(step),
          };
        });
      });
      return {
        id: block.label,
        label: block.rounds ? `${block.label} · ${plural(block.rounds, "round")}` : block.label,
        rows,
      };
    }),
    trainingBack: onBack ?? noop,
    finishPress: onFinish,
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

/** The whole workout's result: its row, and the form a press opens. */
interface Whole {
  row: Omit<WholeRow, "onPress">;
  form: (onLeave: () => void) => ReactNode;
}

interface SessionScreenProps {
  programs: Programs;
  sessionId: string;
  personId?: string;
  /** Back to where the session was opened from (the app's navigation). */
  onBack?: () => void;
  onRestDone?: () => void;
  /** A timed set reached its length and stopped itself (the app's buzz, as `onRestDone`). */
  onHoldDone?: () => void;
  /**
   * The app's own video player (for example `expo-video`), which plays an exercise's demo video
   * in place; it calls `onError` when the video cannot be loaded, and the session carries on
   * without it. With none given, a demo video opens in the browser.
   */
  DemoVideo?: (props: DemoVideoProps) => ReactNode;
  /** Seconds of rest after a set whose plan names none. */
  defaultRest?: number;
}

export function SessionScreen(props: SessionScreenProps) {
  const { useSaveResult, useWorkoutResult } = props.programs;
  // An app's hooks are fixed for its life, so which of the two is drawn never changes.
  return useSaveResult && useWorkoutResult ? (
    <WithResult {...props} hooks={{ useSaveResult, useWorkoutResult }} />
  ) : (
    <SessionDo {...props} whole={null} />
  );
}

function WithResult({ hooks, ...props }: SessionScreenProps & { hooks: ResultHooks }) {
  const { sessionId, personId } = props;
  const who = personId ? { personId } : {};
  const read = hooks.useWorkoutResult({ sessionId, ...who });
  const save = hooks.useSaveResult();
  const [problem, setProblem] = useState<string | null>(null);
  const { measure, result, last } = read.data ?? { measure: null, result: null, last: null };
  const theirs = Boolean(personId);
  const title = t(theirs ? "gym.results.theirResult" : "gym.results.yourResult");
  const whole: Whole | null = measure
    ? {
        row: {
          title: result ? title : t(theirs ? "gym.results.addTheirs" : "gym.results.addYours"),
          detail: result
            ? howDone(result)
            : last
              ? [t("gym.results.lastTime", { result: last.text }), howDone(last)]
                  .filter(Boolean)
                  .join(" · ")
              : t(measure === "time" ? "gym.results.time" : "gym.results.rounds"),
          value: result?.text ?? null,
        },
        form: (onLeave) => (
          <ResultForm
            back={t("gym.training.session")}
            onBack={() => {
              setProblem(null);
              onLeave();
            }}
            title={title}
            measure={measure}
            whole
            theirs={theirs}
            before={result}
            last={last?.text ?? null}
            // The host gives it the session's day.
            today=""
            busy={save.isPending}
            problem={problem}
            onSave={(values) => {
              setProblem(null);
              save.mutateAsync({ sessionId, ...values, ...who }).then(
                async () => {
                  await read.refetch?.();
                  onLeave();
                },
                (error: unknown) => setProblem(whyNot(error)),
              );
            }}
          />
        ),
      }
    : null;
  return <SessionDo {...props} whole={whole} />;
}

function SessionDo({
  programs,
  sessionId,
  personId,
  onBack,
  onRestDone,
  onHoldDone,
  DemoVideo,
  defaultRest = 90,
  whole,
}: SessionScreenProps & { whole: Whole | null }) {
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
  // The longest the rest in hand has been, for its bar: a rest given more time fills from there.
  const [restLength, setRestLength] = useState(0);
  const [finished, setFinished] = useState(false);
  // A finish on its way to the host: its buttons wait, so it is not pressed twice or walked past.
  const [finishing, setFinishing] = useState(false);
  // The exercise whose demo video is playing, and those whose video could not be loaded.
  const [playing, setPlaying] = useState<string | null>(null);
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set());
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
    const plan = loaded.session.plan as unknown as Session | null;
    // A session already done has no clocks.
    if (loaded.session.state === "done") {
      log.setRunning(nothingRunning);
      return;
    }
    // A timed set that reached its length while the session was closed is logged at its length,
    // before a hold walked away from an hour ago is dropped.
    const before = log.getRunning();
    if (before.hold) {
      const length = lengthOf(holdTarget(plan, log, before.hold));
      if (holdAt(before, Date.now(), length)?.over)
        endHold(length, before.hold.from + length * 1000);
    }
    log.setRunning(stillRunning(log.getRunning(), Date.now()));
    const held = log.getRunning().hold;
    if (!held) return;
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
  // A timed set ends: it is logged with the seconds held, and the rest after it begins from
  // when it ended (`at`), so a rest that ran out while the phone was locked is over. It says
  // whether a set was logged.
  const endHold = (seconds: number, at = Date.now()): boolean => {
    const hold = log.getRunning().hold;
    if (!hold) return false;
    const target = holdTarget(loaded?.session.plan as unknown as Session | null, log, hold);
    log.dispatch({
      type: "tick",
      item: hold.item,
      exercise: hold.exercise,
      setNumber: hold.setNumber,
      values: { seconds: String(seconds) },
    });
    const length = restAfter(target, defaultRest);
    log.setRunning({ hold: null, restUntil: at + length * 1000 });
    setRestLength(length);
    setNow(Date.now());
    return true;
  };
  // It stops itself at its length, also when that passed while the phone was locked: the set is
  // logged at its length, never longer.
  const holdLength = clock
    ? lengthOf(holdTarget(loaded?.session.plan as unknown as Session | null, log, clock))
    : 0;
  const holdOver = isLoaded && Boolean(holdAt(running, now, holdLength)?.over);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when the hold reaches its length
  useEffect(() => {
    if (!holdOver || !clock) return;
    const ended = clock.from + holdLength * 1000;
    // The buzz when the person watched it end, none when it ended while the phone was locked.
    if (endHold(holdLength, ended) && Date.now() - ended < 2000) onHoldDone?.();
  }, [holdOver]);

  if (!detail.data)
    return (
      // A way back from here too: an app's tab has no other.
      <Screen {...(onBack ? {} : { title: "Session" })}>
        {onBack ? (
          <BackHeader back={t("gym.training.training")} onBack={onBack} title="Session" />
        ) : null}
        {detail.isPending ? (
          <PageSkeleton shape="cards" label="the session" />
        ) : (
          <Text tone="danger" accessibilityRole="alert">
            We could not load this session. Check the connection and try again.
          </Text>
        )}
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
  // The rest that is counting, drawn along the foot of the session and of an exercise.
  const resting = restLeft(running, now);
  const restBar =
    resting !== null && restUntil !== null
      ? {
          clock: clockText(resting),
          share: restShare(resting, Math.max(restLength, resting)),
          actions: [
            {
              label: t("gym.session.moreRest"),
              onPress: () => {
                setRestUntil(restUntil + 15_000);
                setRestLength(Math.max(restLength, resting + 15));
                setNow(Date.now());
              },
            },
            { label: t("gym.session.skipRest"), onPress: () => setRestUntil(null) },
          ],
        }
      : null;
  // Leaving an exercise stops its demo video.
  const toSession = () => {
    setPlaying(null);
    setAt({ on: "session" });
  };

  /** Why the sets could not all be saved: a set the host refused, named, else no connection. */
  const notSaved = (): string => {
    for (const step of steps)
      for (let n = 1; n <= step.targets.length; n += 1) {
        const row = setRow(log.getState(), step.item, step.exercise, n);
        if (row.error)
          return `${nameOf(step.exercise)}, set ${n} was not saved: ${row.error} Open it and log it again.`;
      }
    return "Some sets are not saved yet. They are sent when the connection is back.";
  };

  const finish = async (anyway: boolean) => {
    if (finishing) return;
    setSaid(null);
    if (notTicked(state).length && !anyway) {
      setAt({ on: "finish" });
      return;
    }
    setFinishing(true);
    try {
      if (!(await log.flush())) {
        setSaid(notSaved());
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
    } finally {
      setFinishing(false);
    }
  };

  if (at.on === "result" && whole) return whole.form(toSession);
  const wholeRow: WholeRow | null = whole
    ? { ...whole.row, onPress: () => setAt({ on: "result" }) }
    : null;

  if (finished || session.state === "done")
    return (
      <DoneView
        whole={wholeRow}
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
        problem={said}
        finishing={finishing}
      />
    );

  const step = at.on === "exercise" || at.on === "set" ? steps[at.step] : undefined;
  if (!step || at.on === "session" || at.on === "result")
    return (
      <SessionView
        whole={wholeRow}
        {...sessionProps(data, {
          onOpen: (i) => {
            setSaid(null);
            setAt({ on: "exercise", step: i });
          },
          onLevel: (item, level) => log.dispatch({ type: "level", item, level }),
          onBack,
          onFinish: () => void finish(false),
        })}
        // A rest counts on here too, while a set is still to do.
        rest={progress.done < progress.planned ? restBar : null}
        problem={said}
        finishing={finishing}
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
    setRestLength(restAfter(target, defaultRest));
    setNow(Date.now());
  };
  const following = steps[at.step + 1];
  const onNext = () => {
    setPlaying(null);
    if (following) setAt({ on: "exercise", step: at.step + 1 });
    else toSession();
  };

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

  const isTimed = step.targets.every(timed);
  const hold = clock && clock.item === step.item && clock.exercise === step.exercise ? clock : null;
  if (hold) {
    const length = lengthOf(step.targets[hold.setNumber - 1]);
    const { ready, held } = holdAt(running, now, length) ?? { ready: null, held: 0 };
    return (
      <HoldView
        ready={ready}
        held={held}
        seconds={length}
        clock={clockText(held)}
        n={hold.setNumber}
        total={rows.length}
        // Called off while getting ready, or before a second was held: nothing is logged.
        stopPress={() => (ready !== null || held < 1 ? setClock(null) : endHold(held))}
      />
    );
  }

  const waiting = unsaved(state);
  const refused = rows.find((r) => r.row.error);
  // The video plays on the exercise's own screen only: a set's screen or a hold in between ends it.
  const video = demoVideoOf(exercise, failed, (id) => {
    setFailed((before) => new Set([...before, id]));
    setPlaying(null);
  });
  // A video file plays in place in the app's player; a page, or any video when the app gave no
  // player, opens in the browser.
  const inPlace = video && DemoVideo && demoKindOf(video.uri) === "file";
  const demo = video ? (
    <VideoStrip
      label={t("gym.session.watchDemo")}
      playing={Boolean(inPlace) && playing === step.exercise}
      onPlay={() => {
        if (inPlace) setPlaying(step.exercise);
        // Nothing on the phone opens it: the strip stays, and the sets are as they were.
        else Linking.openURL(video.uri).catch(() => undefined);
      }}
    >
      {inPlace && DemoVideo ? <DemoVideo {...video} /> : null}
    </VideoStrip>
  ) : undefined;
  const count = isTimed ? "seconds" : "reps";
  const sets: ExerciseViewProps["sets"] = rows.map(({ target, setNumber, row }) => {
    const set = { item: step.item, exercise: step.exercise, setNumber };
    const edit = (field: "reps" | "seconds" | "load") => (v: number) =>
      log.dispatch({ type: "edit", ...set, field, text: String(v) });
    if (nextSet?.setNumber !== setNumber || row.error)
      return {
        kind: "row",
        setNumber,
        title: describeAmount(row.values, target, withLoad),
        detail: lastTime(exercise),
        state: row.error ? "problem" : row.done ? "checked" : "waiting",
        ...(row.error ? { problem: row.error } : {}),
        // A done set is changed on its own screen; one the host refused is logged again with
        // a press; one still to come waits its turn.
        ...(row.done
          ? {
              onPress: () => {
                setPlaying(null);
                setAt({ on: "set", step: at.step, setNumber });
              },
            }
          : row.error
            ? { onPress: () => tick(setNumber, target) }
            : {}),
      };
    return {
      kind: "card",
      setNumber,
      line: lastTime(exercise),
      fields: isTimed
        ? []
        : [
            ...(withLoad
              ? [
                  {
                    label: t("gym.session.weightKg"),
                    control: (
                      <Stepper
                        label={t("gym.session.weightKg")}
                        value={Number(row.values.load ?? 0) || 0}
                        step={2.5}
                        onChange={edit("load")}
                      />
                    ),
                  },
                ]
              : []),
            {
              label: t("gym.session.reps"),
              control: (
                <Stepper
                  label={t("gym.session.reps")}
                  value={Number(row.values[count] ?? 0) || 0}
                  onChange={edit(count)}
                />
              ),
            },
          ],
      action: isTimed
        ? {
            label: t("gym.session.startHold"),
            onPress: () => {
              // The clock starts after the seconds to get ready; a rest still counting ends.
              setPlaying(null);
              log.setRunning({
                restUntil: null,
                hold: { ...set, from: Date.now() + GET_READY * 1000 },
              });
              setNow(Date.now());
            },
          }
        : {
            label: t("gym.session.logSet", { n: setNumber }),
            onPress: () => tick(setNumber, target),
          },
    };
  });
  return (
    <ExerciseView
      exerciseName={nameOf(step.exercise)}
      sessionLine={sessionLine}
      sessionBack={toSession}
      waiting={waiting && state.failure && !refused ? waiting : 0}
      demo={demo}
      sets={sets}
      rest={nextSet && !refused ? restBar : null}
      saveAgain={
        refused
          ? {
              setNumber: refused.setNumber,
              // Logged again, as a press on its row does: a refused set is off the queue.
              onPress: () => tick(refused.setNumber, refused.target),
            }
          : null
      }
      nextName={following ? nameOf(following.exercise) : null}
      nextPress={onNext}
    />
  );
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

/** A done set, changed: its reps (or seconds), its weight when it is weighed, how hard it felt. */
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
    setNumber,
    // What was set to do, without the rest after it or its tempo.
    planned: describeSet({
      ...target,
      rest: undefined,
      ...("tempo" in target ? { tempo: undefined } : {}),
    }),
    fields: [
      {
        label: count === "reps" ? "Reps" : "Seconds",
        unit: count === "reps" ? "reps" : "s",
        value: num(row.values[count]),
        onChange: (v) => log.dispatch({ type: "edit", ...at, field: count, text: String(v) }),
      },
      ...(withLoad
        ? [
            {
              label: "Weight",
              unit: "kg",
              value: num(row.values.load),
              step: 2.5,
              onChange: (v: number) =>
                log.dispatch({ type: "edit", ...at, field: "load", text: String(v) }),
            },
          ]
        : []),
      {
        label: "Effort",
        unit: "RPE",
        value: row.rpe ?? 0,
        max: 10,
        onChange: (v) => log.dispatch({ type: "rpe", ...at, rpe: v > 0 ? v : null }),
      },
    ],
    exerciseBack: onDone,
    savePress: () => {
      void log.flush();
      onDone();
    },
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
): Omit<FinishViewProps, "problem" | "finishing"> {
  return {
    rows: notTicked(state).map((n) => ({
      id: `${n.item}|${n.exercise}`,
      exerciseName: nameOf(n.exercise),
      detail:
        n.setNumbers.length === 1 ? `Set ${n.setNumbers[0]}` : `Sets ${n.setNumbers.join(", ")}`,
    })),
    line,
    sessionBack: onBack,
    keepGoingPress: onKeepGoing,
    finishAnywayPress: onFinish,
  };
}

/** The session done: its time and sets, the heaviest set and the longest hold. */
function doneProps(
  { plan, session, state, names }: SessionData,
  setsDone: string,
  minutes: number,
  { onBack }: { onBack?: () => void },
): Omit<DoneViewProps, "whole"> {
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
  // What it beat: the best of the last time the person did the exercise, when today's is more.
  const before = (exercise: string, field: "load" | "seconds") =>
    Math.max(0, ...(names.get(exercise)?.last ?? []).map((l) => l[field] ?? 0));
  const best = (
    id: string,
    exercise: string,
    key: "gym.session.heaviestSet" | "gym.session.longestHold",
    amount: number,
    was: number,
    unit: string,
  ) => {
    const label = t(key, { exerciseName: (names.get(exercise)?.name ?? "exercise").toLowerCase() });
    return {
      id,
      label:
        was > 0 && amount > was
          ? t("gym.session.upFrom", { label, before: `${was} ${unit}` })
          : label,
      value: `${amount} ${unit}`,
    };
  };
  return {
    sessionName: session.name ?? "Session",
    minutes,
    sets: setsDone.replace(/ sets done$/, ""),
    bests: [
      ...(heaviest
        ? [
            best(
              "heaviest",
              heaviest.exercise,
              "gym.session.heaviestSet",
              heaviest.load,
              before(heaviest.exercise, "load"),
              "kg",
            ),
          ]
        : []),
      ...(longest
        ? [
            best(
              "longest",
              longest.exercise,
              "gym.session.longestHold",
              longest.seconds,
              before(longest.exercise, "seconds"),
              "s",
            ),
          ]
        : []),
    ],
    trainingBack: onBack ?? noop,
  };
}
