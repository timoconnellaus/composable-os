// The whole of the builder's page: the phases across the top, and the workouts of the week that is shown.
import { Button } from "@composable-os/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@composable-os/ui/components/dropdown-menu";
import { toast } from "@composable-os/ui/components/sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@composable-os/ui/components/tabs";
import { ChevronDownIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { addDays } from "../model.ts";
import { copyOfWeek, type Week } from "./blocks.ts";
import { type CardAction, CardMenu } from "./exercise-card.tsx";
import { NameLine } from "./name-line.tsx";
import { NewLabel } from "./new-label.tsx";
import { leaveToast } from "./notes.tsx";
import { PhaseStrip } from "./phase-strip.tsx";
import {
  type ChangePhases,
  copyOfPhase,
  movePhase,
  newPhase,
  type Phase,
  type PhaseLabel,
  phaseName,
  weeksOf,
  weeksText,
  withLabel,
  withLength,
  withoutWeek,
  withWeek,
  withWeeksAt,
} from "./phases.ts";
import { followKeyboard } from "./phone.ts";
import { type Publishing, PublishProgram } from "./publish-program.tsx";
import { ReadWeek } from "./read-week.tsx";
import { type Replaced, ReplacedContext, ReplacedLines } from "./replaced.tsx";
import { WeekBar } from "./week-bar.tsx";
import { WeekList } from "./week-list.tsx";
import { shortDate } from "./when.ts";
import { WholeProgram } from "./whole-program.tsx";

export function Program({
  title,
  onTitle,
  actions = [],
  publish,
  from,
  spans,
  week: startAt = 0,
  workout: seekAt,
  turns,
  onTurns,
  replaced = [],
  phases,
  onPhases: change,
  labels,
  onLabel,
}: {
  /** None in the library, where the page has its name at the top. */
  title?: string;
  /** To rename it where it says its name. */
  onTitle?: (name: string) => void;
  actions?: CardAction[];
  /** Not in the library, where the page has its own. */
  publish?: Publishing;
  /** The Monday it starts, where it is on the calendar. */
  from?: string;
  /** The weeks after that which each week is done in, where they aren't one for one. */
  spans?: [first: number, last: number][];
  /** How many weeks in to open it. */
  week?: number;
  /** The workout to open it at. */
  workout?: string | undefined;
  /** Dates with a workout of their own. */
  replaced?: Replaced[];
  /** Whether its workouts are in order. Not in the library, where it isn't planned for anyone. */
  turns?: boolean;
  onTurns?: (turns: boolean) => void;
  phases: Phase[];
  onPhases: ChangePhases;
  labels: PhaseLabel[];
  onLabel: (label: PhaseLabel) => void;
}) {
  const [view, setView] = useState("week");
  // The workout pressed in the whole program: its week shows it open and in view.
  const [sought, setSought] = useState(() =>
    // The first is in view already, under the weeks.
    weeksOf(phases)[startAt]?.week.workouts[0]?.id === seekAt ? undefined : seekAt,
  );
  const [labelling, setLabelling] = useState<string>();
  const [picked, setPicked] = useState(() =>
    startAt > 0 ? weeksOf(phases)[startAt]?.id : undefined,
  );
  const [open, setOpen] = useState(() =>
    seekAt
      ? [seekAt]
      : (weeksOf(phases)[Math.max(0, startAt)]?.week.workouts ?? []).slice(0, 1).map((w) => w.id),
  );
  useEffect(followKeyboard, []);
  const strip = useRef<HTMLElement>(null);
  const weeks = weeksOf(phases);
  const shown = weeks.find((w) => w.id === picked) ?? weeks[0];
  if (!shown) return null;

  const undo = (label: string, back: (now: Phase[]) => Phase[]) =>
    toast(label, {
      action: {
        label: "Undo",
        onClick: () => {
          leaveToast();
          change(back);
        },
      },
    });
  const nameOf = (p: Phase) => phaseName(phases, p, labels);
  const setLength = (phase: Phase, length: number) => {
    const gone = phase.weeks.slice(length);
    change((now) => withLength(now, phase.id, length));
    // A repeat comes back with one more week.
    if (gone.some((w) => w.own))
      undo("Week removed", (now) => withWeeksAt(now, phase.id, length, gone));
  };
  const addPhase = (phase: Phase, at: number) => {
    change((now) => now.toSpliced(at, 0, phase));
    setPicked(phase.weeks[0]?.id);
  };
  const phaseActions = (phase: Phase, i: number): CardAction[] => [
    ...(i > 0
      ? [{ label: "Move left", onSelect: () => change((p) => movePhase(p, phase.id, i - 1)) }]
      : []),
    ...(i < phases.length - 1
      ? [{ label: "Move right", onSelect: () => change((p) => movePhase(p, phase.id, i + 2)) }]
      : []),
    { label: "Duplicate phase", onSelect: () => addPhase(copyOfPhase(phase), i + 1) },
    ...(phases.length > 1
      ? [
          {
            label: "Remove phase",
            onSelect: () => {
              change((now) => now.filter((p) => p.id !== phase.id));
              undo(`${nameOf(phase)} removed`, (now) => now.toSpliced(i, 0, phase));
            },
          },
        ]
      : []),
  ];
  const last = phases.at(-1);
  const adding: CardAction[] = [
    ...(last
      ? [
          {
            label: `Add a week to ${nameOf(last)}`,
            onSelect: () => {
              const added = { id: crypto.randomUUID() };
              change((now) => withWeeksAt(now, last.id, last.weeks.length, [added]));
              setPicked(added.id);
            },
          },
          {
            label: `Add a copy of ${nameOf(last)}`,
            onSelect: () => addPhase(copyOfPhase(last), phases.length),
          },
        ]
      : []),
    {
      label: "Add an empty phase",
      onSelect: () => {
        const added = newPhase();
        addPhase(added, phases.length);
        setOpen((now) => [
          ...now,
          ...added.weeks.flatMap((w) => w.own?.workouts ?? []).map((w) => w.id),
        ]);
      },
    },
  ];

  const show = (id: string) => {
    setPicked(id);
    setSought(undefined);
  };
  const { number, repeats, repeatedIn, phase, week } = shown;
  const [first] = phase.weeks;
  const firstNumber = weeks.find((w) => w.id === first?.id)?.number;
  const setOwn = (own: Week | undefined) =>
    change((now) => withWeek(now, shown.id, (w) => ({ ...w, own })));
  const weekActions: CardAction[] = [
    ...(!repeats && first?.id !== shown.id
      ? [
          {
            label: `Repeat week ${firstNumber} again`,
            onSelect: () => {
              setOwn(undefined);
              undo(`Week ${number} repeats week ${firstNumber}`, (now) =>
                withWeek(now, shown.id, (w) => ({ ...w, own: week })),
              );
            },
          },
        ]
      : []),
    ...(weeks.length > 1
      ? [
          {
            label: "Remove week",
            onSelect: () => {
              const at = phases.indexOf(phase);
              const beside = weeks[weeks.indexOf(shown) + 1] ?? weeks[weeks.indexOf(shown) - 1];
              change((now) => withoutWeek(now, shown.id));
              setPicked(beside?.id);
              undo(`Week ${number} removed`, (now) => putBack(now, phase, at, shown.id));
            },
          },
        ]
      : []),
  ];
  const [startsIn, endsIn] = spans?.[number - 1] ?? [number - 1, number - 1];
  return (
    <Tabs value={view} onValueChange={setView} className="gap-6">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 phone:gap-x-3">
        {onTitle ? (
          <h1 className="-ml-2 phone:w-4/5">
            <NameLine
              key={title}
              label="Program name"
              placeholder="Name this program"
              name={title ?? ""}
              onName={onTitle}
            />
          </h1>
        ) : title ? (
          <h1 className="text-xl font-semibold phone:w-4/5">{title}</h1>
        ) : null}
        <TabsList className="phone:order-1">
          <TabsTrigger value="week">Week</TabsTrigger>
          <TabsTrigger value="whole">Whole program</TabsTrigger>
        </TabsList>
        {onTurns ? <OrderMenu turns={!!turns} onTurns={onTurns} /> : null}
        {publish ? <PublishProgram {...publish} /> : null}
        <CardMenu
          actions={actions}
          label="Program options"
          className="ml-auto [[data-publish]+&]:ml-0 phone:[[data-publish]+&]:ml-auto"
        />
      </div>
      <TabsContent value="whole">
        <WholeProgram
          weeks={weeks}
          labels={labels}
          nameOf={nameOf}
          onOpen={(id, workout) => {
            setPicked(id);
            setView("week");
            setSought(workout);
            if (workout) setOpen((now) => [...now.filter((o) => o !== workout), workout]);
          }}
        />
      </TabsContent>
      <TabsContent value="week">
        <Seek workout={sought} />
        <WeekBar {...{ strip, weeks, labels }} shown={shown.id} onShow={show} />
        <div className="mx-auto mb-6 max-w-2xl">
          <div className="-mx-5 phone:-mx-3">
            <PhaseStrip
              strip={strip}
              phases={phases}
              weeks={weeks}
              labels={labels}
              shown={shown.id}
              onShow={show}
              onLabel={(id, label) => change((now) => withLabel(now, id, label))}
              onNewLabel={setLabelling}
              onLength={setLength}
              onMove={(id, before) => change((now) => movePhase(now, id, before))}
              actionsFor={phaseActions}
              adding={adding}
              changed={replaced.map((r) => r.week + 1)}
            />
          </div>
          <div className="mt-4 flex min-h-9 flex-wrap items-center gap-x-3 gap-y-2">
            <div>
              <h2 aria-live="polite" className="text-lg font-semibold">
                {repeats ? `Week ${number} repeats week ${repeats.number}` : `Week ${number}`}
              </h2>
              {from ? (
                <p className="text-muted-foreground tabular-nums">
                  {shortDate(addDays(from, 7 * startsIn))} to{" "}
                  {shortDate(addDays(from, 7 * endsIn + 6))}
                  {repeatedIn.length > 0 ? `, repeats in ${weeksText(repeatedIn)}` : null}
                </p>
              ) : null}
            </div>
            {repeatedIn.length > 0 && !from ? (
              <p className="text-muted-foreground">Repeats in {weeksText(repeatedIn)}</p>
            ) : null}
            {repeats ? (
              <span className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => setPicked(repeats.id)}>
                  Edit week {repeats.number}
                </Button>
                <Button variant="outline" size="sm" onClick={() => setOwn(copyOfWeek(week))}>
                  Make week {number} different
                </Button>
              </span>
            ) : null}
            {weekActions.length > 0 ? (
              <CardMenu actions={weekActions} className="mr-9 ml-auto phone:mr-0" />
            ) : null}
          </div>
        </div>
        <ReplacedContext value={replaced.filter((r) => r.week + 1 === number)}>
          <div className="mx-auto mb-4 max-w-2xl empty:hidden">
            <ReplacedLines week={week.workouts} />
          </div>
          {repeats ? (
            <ReadWeek key={shown.id} week={week} sought={sought ?? seekAt} />
          ) : (
            <WeekList
              key={shown.id}
              week={week}
              open={open}
              onOpen={setOpen}
              onWeek={(next) =>
                change((now) =>
                  withWeek(now, shown.id, (w) => (w.own ? { ...w, own: next(w.own) } : w)),
                )
              }
            />
          )}
        </ReplacedContext>
      </TabsContent>
      {labelling ? (
        <NewLabel
          taken={labels.map((l) => l.name)}
          onClose={() => setLabelling(undefined)}
          onAdd={(label) => {
            onLabel(label);
            change((now) => withLabel(now, labelling, label.id));
            setLabelling(undefined);
          }}
        />
      ) : null}
    </Tabs>
  );
}

const ORDERS = [
  { id: "days", name: "On set days", about: "Each workout has its own days" },
  { id: "order", name: "In order", about: "Do the next workout, whatever the day" },
];

function OrderMenu({ turns, onTurns }: { turns: boolean; onTurns: (turns: boolean) => void }) {
  const now = turns ? "order" : "days";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="phone:order-1">
          {ORDERS.find((o) => o.id === now)?.name}
          <ChevronDownIcon aria-hidden className="size-3.5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuRadioGroup
          value={now}
          onValueChange={(v) => v !== now && onTurns(v === "order")}
        >
          {ORDERS.map(({ id, name, about }) => (
            <DropdownMenuRadioItem key={id} value={id}>
              <span>
                {name}
                <span className="block text-muted-foreground">{about}</span>
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The removed week where it stood, in its phase or, if that went with it, in the phase again. */
function putBack(now: Phase[], phase: Phase, at: number, id: string): Phase[] {
  const i = phase.weeks.findIndex((w) => w.id === id);
  const week = phase.weeks[i];
  if (!week) return now;
  if (!now.some((p) => p.id === phase.id)) return now.toSpliced(at, 0, phase);
  if (i > 0) return withWeeksAt(now, phase.id, i, [week]);
  // The next week took over what this one had, as it is by now, unless it had its own.
  const next = phase.weeks[1];
  const kept = now.find((p) => p.id === phase.id)?.weeks.find((w) => w.id === next?.id);
  const own = next?.own ? week.own : (kept?.own ?? week.own);
  return withWeeksAt(
    next && !next.own ? withWeek(now, next.id, (w) => ({ ...w, own: undefined })) : now,
    phase.id,
    0,
    [{ ...week, own }],
  );
}

/** Brings the workout into view when the week is shown. */
export function Seek({ workout }: { workout: string | undefined }) {
  useEffect(() => {
    if (workout)
      document.querySelector(`[data-workout="${workout}"]`)?.scrollIntoView({ block: "start" });
  }, [workout]);
  return null;
}
