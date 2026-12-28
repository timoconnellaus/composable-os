// The gym's library on its own page: everything saved for reuse, to find, open, copy and take out.
import { Button } from "@composable-os/ui/components/button";
import { EmptyState } from "@composable-os/ui/components/empty-state";
import { Input } from "@composable-os/ui/components/input";
import { Tabs, TabsList, TabsTrigger } from "@composable-os/ui/components/tabs";
import { cn } from "@composable-os/ui/lib/utils";
import { ChevronDownIcon, DumbbellIcon, LayersIcon, PlusIcon, SearchIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { type CardAction, CardMenu } from "./exercise-card.tsx";
import { hasWords, type LibraryItem, NOTHING_PICKED, narrowed } from "./library.ts";
import { LibraryFilters } from "./library-filters.tsx";
import { TYPES } from "./model.ts";
import { striped, written } from "./phase-look.ts";
import { type PhaseLabel, weeksOf } from "./phases.ts";
import { wordsIn } from "./saved.ts";
import { InBlock, InWorkout } from "./saved-list.tsx";
import { type Content, contentOf, KINDS, type Kind, phaseNames, type Thing } from "./shelf.ts";
import { Steps } from "./steps.tsx";
import { Published } from "./thing-page.tsx";

const ABOUT: Record<Kind, string> = {
  exercise: "Each one is saved once, with its video and cues, then added to any program.",
  progression: "Exercises in order from easiest to hardest.",
  block: "Parts of a workout to use again, like a warm-up.",
  workout: "Whole workouts to use again.",
  program: "Programs to give to a class or a person.",
};

export function LibraryPage({
  things,
  removed,
  kind,
  onKind,
  labels,
  actionsFor,
  onOpen,
  onNew,
  onBringBack,
}: {
  things: Thing[];
  /** Exercises taken out of the library. */
  removed: Thing[];
  kind: Kind;
  onKind: (kind: Kind) => void;
  labels: PhaseLabel[];
  actionsFor: (thing: Thing) => CardAction[];
  onOpen: (thing: Thing) => void;
  onNew: () => void;
  onBringBack: (thing: Thing) => void;
}) {
  const [typed, setTyped] = useState("");
  const [picked, setPicked] = useState(NOTHING_PICKED);
  const [past, setPast] = useState(false);
  const own = things.filter((t) => t.kind === kind);
  const items = own.flatMap((t) => contentOf(t).item ?? []);
  const filtered = kind === "exercise" || kind === "progression";
  const kept = filtered ? narrowed(items, picked) : items;
  const found = own
    .filter((t) => {
      const content = contentOf(t);
      return hasWords(textOf(content), typed) && (!content.item || kept.includes(content.item));
    })
    .toSorted((a, b) => contentOf(a).name.localeCompare(contentOf(b).name));
  const plural = KINDS.find((k) => k.id === kind)?.name.toLowerCase();
  const add = (
    <Button onClick={onNew}>
      <PlusIcon aria-hidden />
      New {kind}
    </Button>
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="flex min-h-9 items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Library</h1>
        {own.length > 0 ? add : null}
      </div>
      <Tabs value={kind} onValueChange={(v) => onKind(KINDS.find((k) => k.id === v)?.id ?? kind)}>
        <div className="phone:-mx-4 phone:-my-1 phone:overflow-x-auto phone:px-4 phone:py-1">
          <TabsList className="phone:h-11!">
            {KINDS.map(({ id, name }) => (
              <TabsTrigger key={id} value={id}>
                {name}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
      </Tabs>
      {own.length === 0 ? (
        <EmptyState title={`No ${plural} yet`} description={ABOUT[kind]} action={add} />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-72 phone:w-full">
              <SearchIcon
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                aria-label={`Search ${plural}`}
                placeholder="Search"
                autoComplete="off"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                className="bg-card pl-8 phone:h-11"
              />
            </div>
            {filtered ? (
              <LibraryFilters counted items={items} picked={picked} onPicked={setPicked} />
            ) : null}
          </div>
          {found.length > 0 ? (
            <ul
              aria-label={plural}
              className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card"
            >
              {found.map((thing) => (
                <Row
                  key={thing.id}
                  thing={thing}
                  labels={labels}
                  actions={actionsFor(thing)}
                  onOpen={() => onOpen(thing)}
                />
              ))}
            </ul>
          ) : (
            <p className="py-10 text-center text-muted-foreground">No {plural} match</p>
          )}
        </>
      )}
      {kind === "exercise" && removed.length > 0 ? (
        <section>
          <Button
            variant="ghost"
            aria-expanded={past}
            className="-ml-3 text-muted-foreground"
            onClick={() => setPast(!past)}
          >
            Removed exercises ({removed.length})
            <ChevronDownIcon
              aria-hidden
              className={cn("transition-transform", past && "rotate-180")}
            />
          </Button>
          {past ? (
            <ul
              aria-label="Removed exercises"
              className="mt-2 divide-y divide-border rounded-xl border border-border"
            >
              {removed.map((thing) => {
                const { name, item } = contentOf(thing);
                return (
                  <li key={thing.id} className="flex items-center gap-3 px-4 py-2">
                    <div className="min-w-0 flex-1 text-muted-foreground">
                      <p className="font-medium">{name}</p>
                      {item ? <p className="text-sm">{works(item)}</p> : null}
                    </div>
                    <Button variant="outline" size="sm" onClick={() => onBringBack(thing)}>
                      Bring back
                    </Button>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}

/** What it is found by. */
function textOf({ name, week, phases }: Content): string {
  const weeks = [...(week ? [week] : []), ...weeksOf(phases ?? []).map((w) => w.week)];
  return [name, ...weeks.map((its) => wordsIn({ id: "", kind: "block", name: "", its }))].join(" ");
}

const works = ({ areas, equipment }: LibraryItem) =>
  [areas, equipment].flatMap((x) => (x.length > 0 ? x.join(", ") : [])).join(" · ");

function Row({
  thing,
  labels,
  actions,
  onOpen,
}: {
  thing: Thing;
  labels: PhaseLabel[];
  actions: CardAction[];
  onOpen: () => void;
}) {
  const { kind, uses } = thing;
  const content = contentOf(thing);
  const exercise = kind === "exercise" || kind === "progression";
  return (
    <li className="relative flex items-start gap-3 px-4 py-3 hover:bg-accent">
      <span
        className={cn(
          "grid size-10 shrink-0 place-items-center rounded-lg",
          exercise ? "bg-foreground text-primary" : "border border-border bg-muted",
        )}
      >
        {exercise ? (
          <DumbbellIcon aria-hidden className="size-5" />
        ) : (
          <LayersIcon aria-hidden className="size-5" />
        )}
      </span>
      <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-start gap-x-6 gap-y-1 phone:grid-cols-1">
        <div className="min-w-0">
          <button
            type="button"
            className="text-left font-semibold outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
            onClick={onOpen}
          >
            {content.name || `New ${kind}`}
          </button>
          <Inside kind={kind} content={content} labels={labels} />
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground empty:hidden">
          <Published thing={thing} />
          {uses.length > 0 ? (
            <span title={uses.map((u) => u.program).join(", ")}>
              In {uses.length} {uses.length === 1 ? "program" : "programs"}
            </span>
          ) : null}
        </div>
      </div>
      <CardMenu actions={actions} className="mr-0 phone:-mr-2" />
    </li>
  );
}

function Inside({
  kind,
  content: { item, week, phases },
  labels,
}: {
  kind: Kind;
  content: Content;
  labels: PhaseLabel[];
}): ReactNode {
  if (phases) {
    const weeks = weeksOf(phases);
    const most = Math.max(...weeks.map((w) => w.week.workouts.length));
    return (
      <>
        <p className="text-sm text-muted-foreground">
          {weeks.length} {weeks.length === 1 ? "week" : "weeks"} · {most}{" "}
          {most === 1 ? "workout" : "workouts"} a week
        </p>
        <span className="mt-1.5 flex flex-wrap items-center gap-2 text-sm">
          <span aria-hidden className="flex gap-0.5">
            {weeks.map((w, i) => {
              const colour = labels.find((l) => l.id === w.phase.label)?.colour;
              return (
                <span
                  key={w.id}
                  className={cn(
                    "h-4 w-3 rounded-sm",
                    i > 0 && weeks[i - 1]?.phase !== w.phase && "ml-1",
                  )}
                  style={w.repeats ? striped(colour) : written(colour)}
                />
              );
            })}
          </span>
          {phaseNames(phases, labels)}
        </span>
      </>
    );
  }
  if (kind === "exercise" && item)
    return (
      <p className="text-sm text-muted-foreground">
        {[works(item), item.types.map((t) => TYPES[t].name).join(", ")].filter(Boolean).join(" · ")}
      </p>
    );
  if (!week) return null;
  if (kind === "progression") {
    const levels = week.groups[0]?.exercises[0]?.levels ?? [];
    return (
      <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-sm">
        <Steps of={levels.length} at={levels.length} />
        {levels.length} {levels.length === 1 ? "level" : "levels"}
        <span className="text-muted-foreground">
          {levels.length > 1 ? `${levels[0]?.name} to ${levels.at(-1)?.name}` : null}
        </span>
      </p>
    );
  }
  const saved = { id: "", kind: "block" as const, name: "", its: week };
  return kind === "block" ? <InBlock saved={saved} /> : <InWorkout saved={saved} />;
}
