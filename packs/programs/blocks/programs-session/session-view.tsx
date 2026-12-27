// One session to do (stage 41): the workout logger, built on the web base layer. Its plan with
// every target and last time's numbers; a row per set with its numbers and a tick. One tap on a
// tick logs the set with the numbers shown (a suggestion, greyed, until the person types; a number
// still being typed counts); a tick of a done set takes it back, and typing over a done set's
// numbers changes it. Effort (RPE) is an optional tap. A tick starts the rest timer (the set's rest,
// else `defaultRest`); a timed set has a start/stop timer that fills its seconds and ticks it; an
// exercise folds away when its last set is ticked; the sets done show at the top; finishing says
// what was not ticked. For a member (their own, or a class's: they choose the level they take) and
// for a coach logging for a client (`personId`).
//
// It is the mobile session's logic (`useSessionLog`, the pack's one queue): every change shows at
// once and is saved in order, retried when it fails, and flushed when the page is hidden. It holds
// no rules: the targets, the last numbers and whose session it is come from the host; a set is
// logged by the host, which takes its target from the plan, refuses a session the caller may not
// log on and says why it refused a set; effort's bounds are the host's too.
//
// A session whose last part is done for time, or for as many rounds as possible, has one result for
// the whole workout, with theirs last time beside it (stage 172).

import {
  describeSet,
  describeSets,
  EFFORTS,
  exerciseDone,
  exerciseKey,
  howDone,
  type Item,
  isOneOf,
  type LogState,
  levelExercises,
  levelLabel,
  levelOf,
  notTickedText,
  type Prescription,
  type ProgramsHooks,
  progressOf,
  restAfter,
  type Session,
  type SessionExercise,
  type SetField,
  type SetTarget,
  secondsBetween,
  sessionFrom,
  setKey,
  setRow,
  timed,
  unsaved,
  weighed,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { useEffect, useState } from "react";
import { ResultDialog } from "../programs-progress/result-dialog.tsx";
import { Alert, AlertDescription } from "../ui-alert/alert.tsx";
import { Button } from "../ui-button/button.tsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui-card/card.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { ItemButton } from "../ui-item/item.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { Toggle } from "../ui-toggle/toggle.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";

type ResultHooks = Pick<ProgramsHooks, "useSaveResult" | "useWorkoutResult">;
export type SessionHooks = Pick<ProgramsHooks, "useMarkSession" | "useSessionLog"> &
  Partial<ResultHooks>;
type Log = ReturnType<SessionHooks["useSessionLog"]>["log"];
type Clock = { key: string; from: number } | null;

/** What every row of the session is given. */
interface Shared {
  log: Log;
  state: LogState;
  now: number;
  clock: Clock;
  onClock: (next: Clock) => void;
  onTicked: (target: SetTarget | undefined) => void;
}

export function SessionView({
  programs,
  sessionId,
  personId,
  onRestDone,
  defaultRest = 90,
}: {
  programs: SessionHooks;
  sessionId: string;
  /** A coach logging for a client names them. */
  personId?: string;
  /** Called when a rest ends (a sound, a buzz): the app's. */
  onRestDone?: () => void;
  /** Seconds of rest after a set whose plan names none. */
  defaultRest?: number;
}) {
  const { detail, log, state } = programs.useSessionLog({
    sessionId,
    ...(personId ? { personId } : {}),
  });
  const mark = programs.useMarkSession();
  const [now, setNow] = useState(Date.now());
  const [restUntil, setRestUntil] = useState<number | null>(null);
  const [clock, setClock] = useState<Clock>(null);
  const [finishing, setFinishing] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);

  // Nothing waits when the page is hidden or the view closed: what is queued is sent now.
  useEffect(() => {
    const target = globalThis as unknown as {
      addEventListener?: (name: string, fn: () => void) => void;
      removeEventListener?: (name: string, fn: () => void) => void;
    };
    const send = () => void log.flush();
    target.addEventListener?.("pagehide", send);
    target.addEventListener?.("visibilitychange", send);
    return () => {
      target.removeEventListener?.("pagehide", send);
      target.removeEventListener?.("visibilitychange", send);
      send();
    };
  }, [log]);
  const ticking = restUntil !== null || clock !== null;
  useEffect(() => {
    if (!ticking) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [ticking]);
  useEffect(() => {
    if (restUntil !== null && now >= restUntil) {
      setRestUntil(null);
      onRestDone?.();
    }
  }, [now, restUntil, onRestDone]);

  if (detail.isPending) return <PageSkeleton inPage shape="list" label="the session" />;
  if (detail.error || !detail.data) return <FieldError>We could not load this session.</FieldError>;
  const { session, exercises } = detail.data;
  const plan = session.plan as unknown as Session | null;
  const byId = new Map(exercises.map((e) => [e.id, e]));
  const progress = progressOf(state);
  const waiting = unsaved(state);
  const restFor = restUntil === null ? null : secondsBetween(now, restUntil);
  const shared: Shared = {
    log,
    state,
    now,
    clock,
    onClock: (next) => {
      setClock(next);
      setNow(Date.now());
    },
    onTicked: (target) => {
      setRestUntil(Date.now() + restAfter(target, defaultRest) * 1000);
      setNow(Date.now());
    },
  };
  const finish = async (anyway: boolean) => {
    setSaid(null);
    const missing = notTickedText(state, (id) => byId.get(id)?.name);
    if (missing && !anyway) {
      setFinishing(missing);
      return;
    }
    setFinishing(null);
    if (!(await log.flush())) {
      setSaid(
        "Some sets are not saved yet. They stay here and are sent when the connection is back: try finishing again then.",
      );
      return;
    }
    if (session.kind !== "personal") {
      setSaid("All your sets are saved.");
      return;
    }
    try {
      await mark.mutateAsync({ sessionId, state: "done" });
      detail.refetch?.();
    } catch (e) {
      setSaid((e as { message?: string }).message ?? "We could not mark the session done.");
    }
  };

  return (
    <Card data-testid="session-view">
      <CardHeader>
        <CardTitle>{session.name}</CardTitle>
        <CardDescription>
          {[sessionFrom(session), session.classTypeName, session.date, session.focus]
            .filter(Boolean)
            .join(" · ")}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5">
        <div className="grid gap-1" data-testid="progress">
          <span className="text-sm font-medium">
            {progress.done} of {progress.planned} sets
          </span>
          <progress className="h-1.5 w-full" max={progress.planned || 1} value={progress.done} />
        </div>
        {waiting && state.failure ? (
          <Alert variant="destructive">
            <AlertDescription className="flex items-center gap-3">
              <span>
                {waiting === 1 ? "1 set is" : `${waiting} sets are`} not saved yet. {state.failure}
              </span>
              <Button size="sm" variant="outline" onClick={() => void log.flush()}>
                Try now
              </Button>
            </AlertDescription>
          </Alert>
        ) : null}
        {restFor !== null ? (
          <div
            role="timer"
            aria-live="polite"
            className="flex items-center gap-3 rounded-md bg-muted p-3"
          >
            <strong className="text-2xl tabular-nums">{restFor}s</strong> rest
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setRestUntil((t) => (t ?? Date.now()) + 30_000)}
            >
              +30 s
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setRestUntil(null)}>
              Skip
            </Button>
          </div>
        ) : null}
        {plan?.warmup?.text || plan?.warmup?.exercises?.length ? (
          <section aria-label="Warm-up" className="grid gap-1 text-sm">
            <h3 className="font-semibold">Warm-up</h3>
            {plan.warmup.text ? <p className="whitespace-pre-wrap">{plan.warmup.text}</p> : null}
            <ul>
              {(plan.warmup.exercises ?? []).map((p, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: warm-up lines are positions.
                <li key={i}>
                  {byId.get(p.exercise)?.name ?? "Exercise"}: {describeSets(p.sets)}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {(plan?.notes ?? []).map((n) => (
          <p key={n.text} className="text-sm italic">
            {n.text}
          </p>
        ))}
        {(plan?.blocks ?? []).map((block) => (
          <section key={block.label} aria-label={`Block ${block.label}`} className="grid gap-3">
            <h3 className="font-semibold">
              Block {block.label}
              {block.roundsText
                ? ` · ${block.roundsText}`
                : block.rounds
                  ? ` · ${block.rounds} rounds`
                  : ""}
            </h3>
            {(block.notes ?? []).map((n) => (
              <p key={n.text} className="text-sm italic">
                {n.text}
              </p>
            ))}
            {block.items.map((item) => (
              <ItemToDo key={item.label} item={item} exercises={byId} shared={shared} />
            ))}
          </section>
        ))}
        {programs.useWorkoutResult && programs.useSaveResult ? (
          <WholeWorkout
            hooks={{
              useWorkoutResult: programs.useWorkoutResult,
              useSaveResult: programs.useSaveResult,
            }}
            sessionId={sessionId}
            personId={personId}
          />
        ) : null}
        {finishing ? (
          <Alert>
            <AlertDescription className="gap-2 text-foreground">
              <p>Not ticked: {finishing}.</p>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => void finish(true)}>
                  Finish anyway
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setFinishing(null)}>
                  Keep going
                </Button>
              </div>
            </AlertDescription>
          </Alert>
        ) : null}
        {said ? <p aria-live="polite">{said}</p> : null}
        <div className="flex gap-2">
          {session.state === "done" ? (
            <Button disabled>Done</Button>
          ) : (
            <Button disabled={mark.isPending} onClick={() => void finish(false)}>
              Finish session
            </Button>
          )}
          {session.kind === "personal" && session.state !== "done" ? (
            <Button
              variant="ghost"
              disabled={mark.isPending}
              onClick={async () => {
                await mark.mutateAsync({ sessionId, state: "skipped" });
                detail.refetch?.();
              }}
            >
              Skip this session
            </Button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}

/** The whole workout's result, for a session that has one: a time, or rounds and reps. */
function WholeWorkout({
  hooks,
  sessionId,
  personId,
}: {
  hooks: ResultHooks;
  sessionId: string;
  personId?: string | undefined;
}) {
  const who = personId ? { personId } : {};
  const read = hooks.useWorkoutResult({ sessionId, ...who });
  const save = hooks.useSaveResult();
  const [open, setOpen] = useState(false);
  if (!read.data?.measure) return null;
  const { measure, result, last } = read.data;
  const title = t(personId ? "gym.results.theirResult" : "gym.results.yourResult");
  const add = t(personId ? "gym.results.addTheirs" : "gym.results.addYours");
  return (
    <section
      aria-label={t("gym.results.wholeWorkout")}
      className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3 text-sm"
    >
      <span className="grid gap-0.5">
        <span className="font-semibold">{t("gym.results.wholeWorkout")}</span>
        {result ? <span>{[result.text, howDone(result)].filter(Boolean).join(" · ")}</span> : null}
        {last ? (
          <span className="text-muted-foreground">
            {[t("gym.results.lastTime", { result: last.text }), howDone(last)]
              .filter(Boolean)
              .join(" · ")}
          </span>
        ) : null}
      </span>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        {result ? t("gym.results.resultOf") : add}
      </Button>
      {open ? (
        <ResultDialog
          title={result ? title : add}
          measure={measure}
          whole
          theirs={Boolean(personId)}
          before={result}
          last={last?.text ?? null}
          // The host gives it the session's day.
          today=""
          save={async (values) => {
            await save.mutateAsync({ sessionId, ...values, ...who });
            await read.refetch?.();
          }}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </section>
  );
}

function ItemToDo({
  item,
  exercises,
  shared,
}: {
  item: Item;
  exercises: Map<string, SessionExercise>;
  shared: Shared;
}) {
  const levels = item.kind === "levels" ? item.levels : [];
  const chosen = levelOf(shared.state, item.label);
  const level = levels.find((l) => l.level === chosen);
  // Everyone's exercises (beside the levels, if any), then the level's.
  // A plan read for a person has each progression made their own level (an item for everyone).
  const prescriptions =
    item.kind === "progression"
      ? []
      : item.kind === "all"
        ? item.exercises
        : [...(item.exercises ?? []), ...(level ? levelExercises(level) : [])];
  return (
    <div
      className="grid gap-2 rounded-md border p-3"
      data-testid="item-to-do"
      data-item={item.label}
    >
      <div className="font-medium">{item.label}</div>
      {(item.notes ?? []).map((n) => (
        <p key={n.text} className="text-sm italic">
          {n.text}
        </p>
      ))}
      {levels.length > 1 ? (
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          spacing={1}
          className="flex-wrap"
          aria-label="The level you take"
          value={level ? String(level.level) : ""}
          onValueChange={(value) => {
            // Pressing the level already taken leaves it taken.
            if (value)
              shared.log.dispatch({ type: "level", item: item.label, level: Number(value) });
          }}
        >
          {levels.map((l) => (
            <ToggleGroupItem key={l.level} value={String(l.level)}>
              {levelLabel(l)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      ) : null}
      {level?.mode === "alternatives" || isOneOf(item) ? (
        <p className="text-xs text-muted-foreground">Do one of these.</p>
      ) : null}
      {prescriptions.map((p) => (
        <ExerciseToDo
          key={p.exercise}
          itemLabel={item.label}
          prescription={p}
          exercise={exercises.get(p.exercise)}
          shared={shared}
        />
      ))}
      {item.kind === "levels" && !level ? (
        <p className="text-sm">Choose the level you take to log it.</p>
      ) : null}
    </div>
  );
}

function ExerciseToDo({
  itemLabel,
  prescription,
  exercise,
  shared,
}: {
  itemLabel: string;
  prescription: Prescription;
  exercise: SessionExercise | undefined;
  shared: Shared;
}) {
  const [open, setOpen] = useState(false);
  const folded = exerciseDone(shared.state, itemLabel, prescription.exercise);
  const last = exercise?.last ?? [];
  const name = exercise?.name ?? "Exercise";
  const withLoad = weighed(
    shared.state.exercises[exerciseKey(itemLabel, prescription.exercise)],
    exercise?.measure ?? null,
  );
  if (folded && !open) {
    return (
      <ItemButton
        variant="default"
        className="items-baseline justify-between p-0"
        data-testid="exercise-folded"
        onClick={() => setOpen(true)}
      >
        <strong>✓ {name}</strong>
        <span className="text-muted-foreground">{prescription.sets.length} sets done</span>
      </ItemButton>
    );
  }
  return (
    <div className="grid gap-2" data-testid="exercise-to-do">
      <div className="flex flex-wrap items-baseline gap-2">
        <strong>{name}</strong>
        <span className="text-sm text-muted-foreground">{describeSets(prescription.sets)}</span>
        {exercise?.video ? (
          <a href={exercise.video} target="_blank" rel="noreferrer" className="text-sm underline">
            Demo
          </a>
        ) : null}
        {folded ? (
          <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
            Fold
          </Button>
        ) : null}
      </div>
      {prescription.note ? <p className="text-sm">{prescription.note}</p> : null}
      {exercise?.cues ? <p className="text-xs text-muted-foreground">{exercise.cues}</p> : null}
      {last.length ? (
        <p className="text-xs text-muted-foreground" data-testid="last-time">
          Last time ({last[0]?.date}):{" "}
          {last
            .map((s) =>
              [
                s.reps !== null ? `${s.reps} reps` : null,
                s.seconds !== null ? `${s.seconds} s` : null,
                s.load !== null ? `${s.load} kg` : null,
              ]
                .filter(Boolean)
                .join(" "),
            )
            .join(", ")}
        </p>
      ) : null}
      <ol className="grid gap-1">
        {prescription.sets.map((set, i) => (
          <SetRow
            // biome-ignore lint/suspicious/noArrayIndexKey: sets are positions.
            key={i}
            itemLabel={itemLabel}
            exerciseId={prescription.exercise}
            setNumber={i + 1}
            target={set}
            withLoad={withLoad}
            shared={shared}
          />
        ))}
      </ol>
    </div>
  );
}

function SetRow({
  itemLabel,
  exerciseId,
  setNumber,
  target,
  withLoad,
  shared,
}: {
  itemLabel: string;
  exerciseId: string;
  setNumber: number;
  target: SetTarget;
  withLoad: boolean;
  shared: Shared;
}) {
  const { log, state, now, clock, onClock, onTicked } = shared;
  const at = { item: itemLabel, exercise: exerciseId, setNumber };
  const row = setRow(state, itemLabel, exerciseId, setNumber);
  const [effortOpen, setEffortOpen] = useState(false);
  const count: SetField = timed(target) ? "seconds" : "reps";
  const key = setKey(itemLabel, exerciseId, setNumber);
  const running = clock?.key === key;
  const field = (name: SetField, label: string, mode: "numeric" | "decimal") => (
    <Input
      aria-label={`Set ${setNumber} ${name === "load" ? "load" : `${name} done`}`}
      className={`h-9 w-16 text-center ${row.suggested ? "placeholder:text-muted-foreground" : ""}`}
      inputMode={mode}
      // A suggestion is greyed (the placeholder); what the person typed or ticked is the value.
      placeholder={row.suggested ? (row.values[name] ?? label) : label}
      value={row.suggested ? "" : (row.values[name] ?? "")}
      onChange={(e) => log.dispatch({ type: "edit", ...at, field: name, text: e.target.value })}
    />
  );
  return (
    <li className="grid gap-1 text-sm" data-testid="set-row" data-done={row.done}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="w-6 font-medium text-muted-foreground">{setNumber}</span>
        {field(count, count === "reps" ? "reps" : "s", "numeric")}
        {withLoad ? field("load", "kg", "decimal") : null}
        <Button
          size="sm"
          variant="ghost"
          aria-label={`Set ${setNumber} effort`}
          aria-expanded={effortOpen}
          onClick={() => setEffortOpen((o) => !o)}
        >
          {row.rpe !== null ? `@${row.rpe}` : "RPE"}
        </Button>
        {timed(target) && !row.done ? (
          <Button
            size="sm"
            variant={running ? "default" : "outline"}
            onClick={() => {
              if (!running) {
                onClock({ key, from: Date.now() });
                return;
              }
              onClock(null);
              const seconds = String(secondsBetween(clock?.from ?? Date.now(), Date.now()));
              log.dispatch({ type: "tick", ...at, values: { seconds } });
              onTicked(target);
            }}
          >
            {running ? `Stop ${secondsBetween(clock?.from ?? now, now)} s` : "Start"}
          </Button>
        ) : null}
        <Toggle
          variant="outline"
          pressed={row.done}
          aria-label={`Set ${setNumber} done`}
          className="border-2 text-muted-foreground data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
          // Before the field loses focus: the tick takes the number as typed.
          onPointerDown={(e) => e.preventDefault()}
          onPressedChange={() => {
            if (!row.done) onTicked(target);
            log.dispatch({ type: "toggle", ...at });
          }}
        >
          ✓
        </Toggle>
        <span className="text-muted-foreground">{describeSet(target)}</span>
      </div>
      {effortOpen ? (
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          spacing={1}
          className="flex-wrap"
          aria-label={`Set ${setNumber} effort`}
          value={row.rpe === null || row.rpe === undefined ? "" : String(row.rpe)}
          onValueChange={(value) => {
            // Pressing the effort already given takes it off.
            log.dispatch({ type: "rpe", ...at, rpe: value ? Number(value) : null });
            setEffortOpen(false);
          }}
        >
          {EFFORTS.map((e) => (
            <ToggleGroupItem key={e} value={String(e)}>
              {e}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      ) : null}
      {row.error ? <FieldError>{row.error}</FieldError> : null}
    </li>
  );
}
