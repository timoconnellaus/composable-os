// Programs: everyone who has one and who needs a new one, and what opens from it, one person's program.
import { Button } from "@composable-os/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@composable-os/ui/components/dropdown-menu";
import { EmptyState } from "@composable-os/ui/components/empty-state";
import { Input } from "@composable-os/ui/components/input";
import { toast } from "@composable-os/ui/components/sonner";
import { cn } from "@composable-os/ui/lib/utils";
import { ChevronDownIcon, ChevronLeftIcon, PlusIcon, SearchIcon } from "lucide-react";
import { useState } from "react";
import { dateLine } from "../model.ts";
import { daysName, spread, withoutDays } from "./class-days.ts";
import { copyOf } from "./class-pages.tsx";
import { eachWeek, isWritten, lengthOf, weeksLine, withDaysKept, withWeeks } from "./class-plan.ts";
import { type LevelRef, PersonContext } from "./context.ts";
import { type DayNames, DayNamesContext } from "./day-names.ts";
import { type CardAction, CardMenu } from "./exercise-card.tsx";
import { leaveToast } from "./notes.tsx";
import {
  blankPhases,
  lastDayOf,
  type PersonProgram,
  programsOf,
  type Standing,
  spansOf,
  standings,
  timesLine,
  weekAt,
} from "./people.ts";
import { NewProgramDialog, TimesDialog } from "./people-dialogs.tsx";
import { PEOPLE, PROGRAMS } from "./people-samples.ts";
import type { Phase, PhaseLabel } from "./phases.ts";
import { fromLibrary, type Source } from "./plan-dialog.tsx";
import { Program } from "./program.tsx";
import { isPublished, planOf } from "./publish.ts";
import type { Publishing } from "./publish-program.tsx";
import type { Thing } from "./shelf.ts";
import { TODAY } from "./when.ts";

const ALL_WEEK = [0, 1, 2, 3, 4, 5, 6];
const ANY_DAY: DayNames = {
  days: ALL_WEEK,
  nameOf: ({ days }) => (days?.length ? daysName(days, ALL_WEEK) : "Choose days"),
};

/** Kept by the page, so it is all still there after a look at something else. */
export function usePeople() {
  const [people, setPeople] = useState(PEOPLE);
  const [programs, setPrograms] = useState(PROGRAMS);
  /** The program that is open. */
  const [open, setOpen] = useState<string>();
  const program = programs.find((p) => p.id === open);
  const person = people.find((p) => p.name === program?.person);
  return { people, setPeople, programs, setPrograms, open, setOpen, program, person };
}

const called = (p: PersonProgram) => p.name || weeksLine(lengthOf(p.phases));

export function PeoplePages({
  things,
  labels,
  onLabel,
  saveAction,
  state: { people, setPeople, programs, setPrograms, setOpen, program, person },
}: {
  things: Thing[];
  labels: PhaseLabel[];
  onLabel: (label: PhaseLabel) => void;
  saveAction: (phases: Phase[]) => CardAction;
  state: ReturnType<typeof usePeople>;
}) {
  /** Who a new program is for, once that is known. */
  const [adding, setAdding] = useState<{ person?: string }>();
  const [editing, setEditing] = useState(false);
  const say = (said: string, change: (all: PersonProgram[]) => PersonProgram[]) => {
    setPrograms(change);
    toast(said, {
      action: {
        label: "Undo",
        onClick: () => {
          leaveToast();
          setPrograms(programs);
        },
      },
    });
  };
  const put = (id: string, change: (p: PersonProgram) => PersonProgram) => (all: PersonProgram[]) =>
    all.map((p) => (p.id === id ? change(p) : p));
  /** Once the menu has gone, so the two don't fight over the keys. */
  const newFor = (name: string): CardAction => ({
    label: `New program for ${name}`,
    onSelect: () => setTimeout(() => setAdding({ person: name })),
  });
  const sourcesFor = (name: string | undefined): Source[] => [
    ...(name ? programsOf(programs, name) : [])
      .filter((p) => isWritten({ ...p, turns: true }))
      .toReversed()
      .map((p) => ({
        ...{ id: p.id, name: called(p), phases: p.phases, turns: p.turns },
        detail: `${name}, ${weeksLine(lengthOf(p.phases))}`,
      })),
    ...fromLibrary(things),
  ];
  const dialog = adding ? (
    <NewProgramDialog
      person={adding.person}
      people={people.map((p) => p.name)}
      {...{ programs, sourcesFor }}
      onClose={() => setAdding(undefined)}
      onAdd={({ source, weeks, ...made }) => {
        setAdding(undefined);
        const id = crypto.randomUUID();
        setPrograms((all) => [
          ...all,
          {
            ...{ ...made, id },
            turns: source?.turns ?? true,
            phases: withWeeks(source ? copyOf(source.phases) : blankPhases(made.times), weeks),
          },
        ]);
        setOpen(id);
      }}
    />
  ) : null;

  if (!program || !person)
    return (
      <>
        <People
          all={standings(programs)}
          onOpen={(p) => setOpen(p.id)}
          onNew={() => setAdding({})}
          actionsFor={({ person: name, next }) => [
            newFor(name),
            ...(next ? [{ label: `Open ${called(next)}`, onSelect: () => setOpen(next.id) }] : []),
          ]}
        />
        {dialog}
      </>
    );

  const its = programsOf(programs, person.name);
  const { id, turns, phases } = program;
  const onCurrent = (progression: string, level?: LevelRef) =>
    setPeople((all) =>
      all.map((p) => {
        if (p.name !== person.name) return p;
        const { [progression]: _, ...others } = p.currentLevels;
        return { ...p, currentLevels: level ? { ...others, [progression]: level } : others };
      }),
    );
  const days = (p: PersonProgram) => `${dateLine(p.from)} to ${dateLine(lastDayOf(programs, p))}`;
  const header = (
    <div className="mb-2 flex flex-col items-start gap-2">
      <Button
        variant="ghost"
        size="sm"
        className="-ml-3 text-muted-foreground"
        onClick={() => setOpen(undefined)}
      >
        <ChevronLeftIcon aria-hidden />
        Programs
      </Button>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground">
        <p>
          <span className="font-medium text-foreground">{person.name}</span>, {days(program)}
          {/* On set days, the days say it. */}
          {turns ? `, ${timesLine(program.times)}` : null}
        </p>
        {its.length > 1 ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="text-foreground">
                All {its.length} programs
                <ChevronDownIcon aria-hidden className="size-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuRadioGroup value={id} onValueChange={setOpen}>
                {its.toReversed().map((p) => (
                  <DropdownMenuRadioItem key={p.id} value={p.id}>
                    <span>
                      {called(p)}
                      <span className="block text-muted-foreground">{days(p)}</span>
                    </span>
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>
    </div>
  );
  const publish: Publishing = {
    ...{ now: planOf(program), given: program.given, to: person.name, labels },
    nameOf: turns ? undefined : ANY_DAY.nameOf,
    onPublish: (given) => setPrograms(put(id, (p) => ({ ...p, given }))),
  };
  return (
    <PersonContext value={{ person, onCurrent }}>
      {header}
      <DayNamesContext value={turns ? undefined : ANY_DAY}>
        <Program
          title={program.name}
          onTitle={(name) => setPrograms(put(id, (p) => ({ ...p, name })))}
          publish={publish}
          from={program.from}
          spans={spansOf(program)}
          week={weekAt(program, TODAY)}
          actions={[
            saveAction(phases),
            newFor(person.name),
            ...(turns || program.from > TODAY
              ? [
                  {
                    label: !turns
                      ? "Change when it starts"
                      : program.from > TODAY
                        ? "Change start or times a week"
                        : "Change times a week",
                    onSelect: () => setTimeout(() => setEditing(true)),
                  },
                ]
              : []),
            {
              label: "Remove program",
              onSelect: () => {
                setOpen(undefined);
                say(`${called(program)} removed`, (all) => all.filter((p) => p.id !== id));
              },
            },
          ]}
          {...{ turns, phases, labels, onLabel }}
          onTurns={(to) =>
            setPrograms(
              put(id, (p) => ({
                ...p,
                turns: to,
                phases: eachWeek(p.phases, to ? withoutDays : spread),
              })),
            )
          }
          onPhases={(change) =>
            setPrograms(
              put(id, (p) => ({
                ...p,
                phases: p.turns ? change(p.phases) : withDaysKept(p.phases, change(p.phases), []),
              })),
            )
          }
        />
      </DayNamesContext>
      {dialog}
      {editing ? (
        <TimesDialog
          {...{ program, programs }}
          taken={its.filter((p) => p !== program).map((p) => p.from)}
          onClose={() => setEditing(false)}
          onSave={(change) => {
            setEditing(false);
            say(
              `${called(program)} saved`,
              put(id, (p) => ({ ...p, ...change })),
            );
          }}
        />
      ) : null}
    </PersonContext>
  );
}

const COLUMNS =
  "grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.5fr)] items-center gap-x-6 phone:grid-cols-[minmax(0,1fr)_auto] phone:gap-x-3";

function People({
  all,
  onOpen,
  onNew,
  actionsFor,
}: {
  all: Standing[];
  onOpen: (program: PersonProgram) => void;
  onNew: () => void;
  actionsFor: (one: Standing) => CardAction[];
}) {
  const [typed, setTyped] = useState("");
  const words = typed.toLowerCase().trim();
  const found = all.filter((s) => `${s.person} ${s.program.name}`.toLowerCase().includes(words));
  const add = (
    <Button onClick={onNew}>
      <PlusIcon aria-hidden />
      New program
    </Button>
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="flex min-h-9 items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Programs</h1>
        {all.length > 0 ? add : null}
      </div>
      {all.length === 0 ? (
        <EmptyState
          title="No programs yet"
          description="Programs for one person are listed here. Class programs are in the class plan."
          action={add}
        />
      ) : (
        <>
          <div className="relative w-72 phone:w-full">
            <SearchIcon
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              aria-label="Search people and programs"
              placeholder="Search"
              autoComplete="off"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              className="bg-card pl-8 phone:h-11"
            />
          </div>
          {found.length > 0 ? (
            <div>
              <div
                aria-hidden
                className={cn(
                  COLUMNS,
                  "pr-16 pb-2 pl-4 text-sm text-muted-foreground phone:hidden",
                )}
              >
                <span>Person</span>
                <span>Program</span>
                <span>Week</span>
                <span>Ends</span>
              </div>
              <ul
                aria-label="People"
                className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card"
              >
                {found.map((one) => (
                  <Row
                    key={one.person}
                    one={one}
                    actions={actionsFor(one)}
                    onOpen={() => onOpen(one.program)}
                  />
                ))}
              </ul>
            </div>
          ) : (
            <p className="py-10 text-center text-muted-foreground">No programs match</p>
          )}
        </>
      )}
    </div>
  );
}

function Row({
  one: { person, program, next, state, last, needs },
  actions,
  onOpen,
}: {
  one: Standing;
  actions: CardAction[];
  onOpen: () => void;
}) {
  const unpublished = !program.given
    ? "Not published"
    : isPublished(planOf(program), program.given)
      ? ""
      : "Changes not published";
  const week =
    state === "on"
      ? `Week ${weekAt(program, TODAY) + 1} of ${lengthOf(program.phases)}`
      : state === "to come"
        ? `Starts ${dateLine(program.from)}`
        : "";
  return (
    <li className="relative flex items-center gap-3 py-2 pr-3 pl-4 hover:bg-accent phone:pr-1">
      <div className={cn(COLUMNS, "min-w-0 flex-1 phone:gap-y-0.5")}>
        <button
          type="button"
          className="min-w-0 truncate text-left font-semibold outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
          onClick={onOpen}
        >
          {person}
        </button>
        <span className="min-w-0 phone:order-3">
          <span className="block truncate">{called(program)}</span>
          {unpublished ? (
            <span className="block text-sm text-muted-foreground">{unpublished}</span>
          ) : null}
        </span>
        <span className="text-muted-foreground tabular-nums phone:order-4 phone:text-right phone:text-sm">
          {week}
        </span>
        <span className="min-w-0 tabular-nums phone:order-2 phone:text-right">
          <span className={cn(needs && "font-medium text-destructive")}>
            {state === "ended" ? "Ended " : <span className="hidden phone:inline">Ends </span>}
            {dateLine(last)}
          </span>
          {next ? (
            <span className="block truncate text-sm text-muted-foreground phone:hidden">
              Then {called(next)}
            </span>
          ) : null}
        </span>
      </div>
      <CardMenu actions={actions} className="mr-0 phone:mr-0" />
    </li>
  );
}
