// One thing in the library on its own page: its name at the top, whether its changes are published,
// and the same builder a program has.
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import { Input } from "@composable-os/ui/components/input";
import { cn } from "@composable-os/ui/lib/utils";
import { ChevronLeftIcon } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { ChangeWeek, Week, Workout } from "./blocks.ts";
import { type CardAction, CardMenu } from "./exercise-card.tsx";
import { ExerciseForm } from "./exercise-form.tsx";
import { AddNote, NoteIcon } from "./notes.tsx";
import type { ChangePhases, PhaseLabel } from "./phases.ts";
import { followKeyboard } from "./phone.ts";
import { Program } from "./program.tsx";
import { PublishDialog } from "./publish-dialog.tsx";
import { type Content, contentOf, type Thing } from "./shelf.ts";
import { WeekList } from "./week-list.tsx";

export function ThingPage({
  thing,
  taken,
  actions,
  labels,
  onLabel,
  onBack,
  onChange,
  onPublish,
}: {
  thing: Thing;
  /** The names of the others like it. */
  taken: string[];
  actions: CardAction[];
  labels: PhaseLabel[];
  onLabel: (label: PhaseLabel) => void;
  onBack: () => void;
  onChange: (change: (now: Content) => Content) => void;
  /** With the programs to update too. */
  onPublish: (programs: string[]) => void;
}) {
  const { kind, given, draft, uses } = thing;
  const content = contentOf(thing);
  const [asking, setAsking] = useState(false);
  const [missing, setMissing] = useState(false);
  const name = useRef<HTMLInputElement>(null);
  useEffect(followKeyboard, []);
  const clash = taken.some((t) => t.toLowerCase() === content.name.trim().toLowerCase());
  const problem = clash
    ? `There’s already ${kind === "exercise" ? "an" : "a"} ${kind} with this name`
    : missing && !content.name.trim()
      ? "Add a name"
      : undefined;
  const publish = () => {
    if (!content.name.trim() || clash) {
      setMissing(true);
      name.current?.focus();
    } else if (given && uses.length > 0) setAsking(true);
    else onPublish([]);
  };
  const behind = uses.filter((u) => u.has).length;
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <Button
          variant="ghost"
          size="sm"
          className="-ml-3 self-start text-muted-foreground"
          onClick={onBack}
        >
          <ChevronLeftIcon aria-hidden />
          Library
        </Button>
        <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
          <div className="min-w-0 phone:w-full">
            <h1 className="sr-only">{content.name || `New ${kind}`}</h1>
            <Input
              ref={name}
              aria-label="Name"
              placeholder={`Name this ${kind}`}
              autoComplete="off"
              autoFocus={!given && !content.name}
              value={content.name}
              aria-invalid={!!problem}
              aria-describedby={problem ? "name-problem" : undefined}
              onChange={(e) => onChange((now) => named(now, e.target.value))}
              onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
              className={cn(
                "field-sizing-content h-10 w-auto min-w-80 max-w-full px-2 text-2xl font-semibold shadow-none md:text-2xl phone:w-full",
                "-ml-2 border-transparent bg-transparent hover:border-border phone:ml-0 phone:border-border phone:bg-card",
                "placeholder:font-normal aria-invalid:border-destructive",
              )}
            />
            {problem ? (
              <p id="name-problem" className="mt-1 text-sm text-destructive">
                {problem}
              </p>
            ) : null}
          </div>
          <div className="ml-auto flex min-h-10 flex-wrap items-center gap-3 phone:ml-0 phone:w-full">
            <span aria-live="polite">
              <Published thing={thing} />
            </span>
            {behind > 0 && !draft ? (
              <Button variant="outline" onClick={() => setAsking(true)}>
                Update programs
              </Button>
            ) : null}
            <Button className="phone:ml-auto" disabled={!draft} onClick={publish}>
              Publish
            </Button>
            <CardMenu actions={actions} className="mr-0 phone:mr-0" />
          </div>
        </div>
      </header>
      <Inside {...{ thing, content, labels, onLabel, onChange }} />
      {asking && given ? (
        <PublishDialog
          given={given}
          next={content}
          uses={uses}
          onClose={() => setAsking(false)}
          onPublish={(programs) => {
            setAsking(false);
            onPublish(programs);
          }}
        />
      ) : null}
    </div>
  );
}

/** Said only when it isn't what the library gives out. */
export function Published({ thing: { given, draft } }: { thing: Thing }): ReactNode {
  if (!draft) return null;
  return <Badge variant="secondary">{given ? "Changes not published" : "Not published"}</Badge>;
}

/** A progression's card says its name too. */
function named(now: Content, name: string): Content {
  const { item, week } = now;
  return {
    ...now,
    name,
    ...(item && week
      ? {
          week: {
            ...week,
            groups: week.groups.map((g) => ({
              ...g,
              exercises: g.exercises.map((x) => ({ ...x, name })),
            })),
          },
        }
      : {}),
  };
}

function Inside({
  thing: { kind },
  content: { item, week, phases },
  labels,
  onLabel,
  onChange,
}: {
  thing: Thing;
  content: Content;
  labels: PhaseLabel[];
  onLabel: (label: PhaseLabel) => void;
  onChange: (change: (now: Content) => Content) => void;
}) {
  if (kind === "exercise" && item)
    return (
      <ExerciseForm
        item={item}
        onChange={(change) =>
          onChange((now) => (now.item ? { ...now, item: { ...now.item, ...change } } : now))
        }
      />
    );
  if (phases) {
    const onPhases: ChangePhases = (change) =>
      onChange((now) => (now.phases ? { ...now, phases: change(now.phases) } : now));
    return <Program {...{ phases, onPhases, labels, onLabel }} />;
  }
  if (!week || kind === "exercise" || kind === "program") return null;
  const onWeek: ChangeWeek = (change) =>
    onChange((now) => {
      if (!now.week) return now;
      const next = change(now.week);
      // Its levels have nowhere else to go.
      const apart =
        kind === "progression" &&
        !(next.groups.length === 1 && next.groups[0]?.exercises[0]?.levels);
      return apart ? now : { ...now, week: next };
    });
  if (kind === "workout")
    return (
      <div className="mx-auto w-full max-w-2xl">
        <OneWorkout {...{ week, onWeek }} />
      </div>
    );
  return (
    <div className="mx-auto w-full max-w-2xl">
      <WeekList only={kind} week={week} onWeek={onWeek} open={[]} onOpen={() => undefined} />
    </div>
  );
}

/** A workout by itself, with its notes. Its name is above it on the page. */
export function OneWorkout({ week, onWeek }: { week: Week; onWeek: ChangeWeek }) {
  const [workout] = week.workouts;
  const onWorkout = (change: Partial<Workout>) =>
    onWeek((now) => ({ ...now, workouts: now.workouts.map((w) => ({ ...w, ...change })) }));
  return (
    <div>
      {workout ? (
        <div data-notes="" className="-ml-3 flex flex-wrap items-center">
          {(["note", "coachNote"] as const).map((note) =>
            workout[note] ? (
              <NoteIcon key={note} kind={note} exercise={workout} onChange={onWorkout} />
            ) : (
              <AddNote key={note} kind={note} exercise={workout} onChange={onWorkout} />
            ),
          )}
        </div>
      ) : null}
      <WeekList only="workout" week={week} onWeek={onWeek} open={[]} onOpen={() => undefined} />
    </div>
  );
}
