// A progression: one card holding every level, easiest first. A level opens where it stands, one at
// a time, and is edited the way an exercise is.
import { Button } from "@composable-os/ui/components/button";
import { Input } from "@composable-os/ui/components/input";
import { toast } from "@composable-os/ui/components/sonner";
import { cn } from "@composable-os/ui/lib/utils";
import { GripVerticalIcon, PlusIcon } from "lucide-react";
import { useRef, useState } from "react";
import { useDrag } from "./drag.ts";
import { Carried, GapLine } from "./drag-parts.tsx";
import {
  CARD,
  type CardAction,
  CardMenu,
  OpenButton,
  Picture,
  PLACE,
  type Place,
  SetRows,
  SetSummary,
  TypeMenu,
} from "./exercise-card.tsx";
import { useGlide } from "./glide.ts";
import type { Level, ProgramExercise } from "./model.ts";
import { AddNote, CoachNote, leaveToast, NoteIcon } from "./notes.tsx";

export function ProgressionCard({
  progression,
  levels,
  onChange,
  actions,
  place,
}: {
  progression: ProgramExercise;
  levels: Level[];
  onChange: (next: ProgramExercise) => void;
  actions: CardAction[];
  place: Place | undefined;
}) {
  const [open, setOpen] = useState(false);
  const [openLevel, setOpenLevel] = useState<string>();
  // What stands by the time an Undo is pressed.
  const latest = useRef({ progression, levels });
  latest.current = { progression, levels };
  const setLevels = (change: (levels: Level[]) => Level[]) =>
    onChange({ ...latest.current.progression, levels: change(latest.current.levels) });

  const list = useRef<HTMLDivElement>(null);
  const { drag, onPointerDown } = useDrag(
    list,
    [{ id: progression.name, rest: "", exercises: levels.map((l) => ({ ...l, name: l.key })) }],
    (next) => {
      const order = next.flatMap((g) => g.exercises.map((x) => x.name));
      setLevels((all) => all.toSorted((a, b) => order.indexOf(a.key) - order.indexOf(b.key)));
    },
    { within: true },
  );
  useGlide(list, levels.map((l) => l.key).join(), drag?.name);
  const dragged = levels.find((l) => l.key === drag?.name);
  const gap = drag?.target?.kind === "gap" ? drag.target.gap : undefined;

  /** The next hardest, starting with the sets of the one above. */
  const add = () =>
    setLevels((all) => {
      const above = all.at(-1);
      if (!above) return all;
      const n = Math.max(...all.map((l) => Number(l.key.split(" ").at(-1)))) + 1;
      const { type, moves, added, sets } = above;
      return [...all, { key: `${progression.name} ${n}`, name: "", type, moves, added, sets }];
    });
  const remove = (level: Level, i: number) => {
    setLevels((all) => all.filter((l) => l.key !== level.key));
    toast("Level removed", {
      action: {
        label: "Undo",
        onClick: () => {
          leaveToast();
          setLevels((all) => all.toSpliced(i, 0, level));
        },
      },
    });
  };

  return (
    <article aria-label={progression.name} className={cn(CARD, place && PLACE[place], "gap-0 p-0")}>
      <header className="group/card flex min-h-10 cursor-grab items-start gap-3 p-4 select-none">
        <Picture />
        <div className="flex min-h-10 min-w-0 flex-1 flex-col">
          <div className="flex min-h-10 flex-wrap items-center gap-x-2">
            <h2 className="text-lg leading-7 font-semibold">{progression.name}</h2>
          </div>
          <SetSummary exercise={progression} />
        </div>
        <CardMenu actions={actions} />
        <OpenButton open={open} what="levels" onOpen={setOpen} />
      </header>
      {open ? (
        <div ref={list} className={cn("relative", drag && "pointer-events-none")}>
          {levels.map((level, i) => (
            <div
              key={level.key}
              data-row={level.key}
              data-exercise={level.key}
              onPointerDown={(e) => {
                e.stopPropagation();
                onPointerDown(e, level.key);
              }}
              className={cn(
                "relative border-t border-border bg-card transition-opacity duration-150",
                level.key === drag?.name && "opacity-40",
              )}
            >
              <LevelRow
                level={level}
                number={i + 1}
                open={openLevel === level.key}
                onOpen={(open) => setOpenLevel(open ? level.key : undefined)}
                onChange={(next) =>
                  setLevels((all) => all.map((l) => (l.key === level.key ? { ...l, ...next } : l)))
                }
                actions={
                  levels.length > 1
                    ? [{ label: "Remove level", onSelect: () => remove(level, i) }]
                    : []
                }
              />
            </div>
          ))}
          <div className="relative flex items-center gap-3 border-t border-border px-4 py-2">
            <Path from="top-0" to="bottom-1/2" />
            <span className="relative grid w-10 shrink-0 place-items-center">
              <span className="grid size-7 place-items-center rounded-full border border-dashed border-foreground/40 bg-card text-muted-foreground">
                <PlusIcon aria-hidden className="size-4" />
              </span>
            </span>
            <Button
              variant="ghost"
              size="sm"
              className="-ml-3 font-normal text-muted-foreground after:absolute after:inset-0"
              onClick={add}
            >
              Add level
            </Button>
          </div>
          {gap ? <GapLine list={list} y={gap.y} inside /> : null}
          {drag && dragged ? (
            <Carried x={drag.x} y={drag.y}>
              {dragged.name || "New level"}
            </Carried>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

/** The line from one level's number to the next. */
function Path({ from, to }: { from: string; to: string }) {
  return <span aria-hidden className={cn("absolute left-9 w-px bg-foreground/25", from, to)} />;
}

function LevelRow({
  level,
  number,
  open,
  onOpen,
  onChange,
  actions,
}: {
  level: Level;
  number: number;
  open: boolean;
  onOpen: (open: boolean) => void;
  onChange: (change: Partial<ProgramExercise>) => void;
  actions: CardAction[];
}) {
  const latest = useRef<ProgramExercise>(level);
  latest.current = level;
  const [name, setName] = useState("");
  const called = level.name || `level ${number}`;
  return (
    <section aria-label={`Level ${number}${level.name && `, ${level.name}`}`} className="relative">
      <Path from={number === 1 ? "top-7" : "top-0"} to="bottom-0" />
      <header className="group/level flex cursor-grab items-start gap-3 px-4 py-2 select-none">
        <span className="relative grid h-10 w-10 shrink-0 place-items-center">
          <span className="grid size-7 place-items-center rounded-full border border-foreground bg-card text-sm font-semibold tabular-nums">
            <span className="pointer-fine:group-hover/level:hidden">{number}</span>
            <GripVerticalIcon
              aria-hidden
              className="hidden size-4 pointer-fine:group-hover/level:block"
            />
          </span>
        </span>
        <div className="flex min-h-10 min-w-0 flex-1 flex-wrap items-center gap-x-3">
          {level.name ? (
            <h3 className="font-semibold">{level.name}</h3>
          ) : (
            <Input
              autoFocus
              aria-label={`Name of level ${number}`}
              placeholder="Name this level"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
                if (e.key === "Escape") setName("");
              }}
              onBlur={() => name.trim() && onChange({ name: name.trim() })}
              className="relative z-10 h-8 w-48"
            />
          )}
          {open ? (
            <TypeMenu type={level.type} onType={(type) => onChange({ type })} />
          ) : (
            <SetSummary exercise={level} />
          )}
          <span className="flex gap-1">
            {open || level.note ? (
              <NoteIcon kind="note" exercise={level} onChange={onChange} />
            ) : null}
            {open || level.coachNote ? (
              <NoteIcon kind="coachNote" exercise={level} onChange={onChange} />
            ) : null}
          </span>
        </div>
        {actions.length > 0 ? <CardMenu actions={actions} /> : null}
        <OpenButton open={open} what={`sets of ${called}`} onOpen={onOpen} />
      </header>
      {open ? (
        <div className="flex flex-col gap-3 pr-4 pb-4 pl-17 phone:pl-14">
          {level.note && level.coachNote ? null : (
            <div className="-mt-2 -ml-3 flex flex-wrap">
              <AddNote kind="note" exercise={level} onChange={onChange} />
              <AddNote kind="coachNote" exercise={level} onChange={onChange} />
            </div>
          )}
          <CoachNote exercise={level} onChange={onChange} />
          <SetRows exercise={level} latest={latest} onChange={onChange} />
        </div>
      ) : null}
    </section>
  );
}
