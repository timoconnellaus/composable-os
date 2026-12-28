// A progression: one card holding every level, easiest first. A level opens where it stands, one at
// a time, and is edited the way an exercise is.
import { Button } from "@composable-os/ui/components/button";
import { toast } from "@composable-os/ui/components/sonner";
import { cn } from "@composable-os/ui/lib/utils";
import { GripVerticalIcon, PlusIcon } from "lucide-react";
import { type ReactNode, useContext, useRef, useState } from "react";
import { DragContext, RoundContext } from "./context.ts";
import {
  BlockNumber,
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
import { LevelParts, partActions } from "./level-parts.tsx";
import type { ProgramExercise } from "./model.ts";
import { NameInput } from "./name-input.tsx";
import { AddNote, ClinicianNotes, CoachNote, leaveToast, NoteIcon } from "./notes.tsx";
import { Best, LastTime, LevelPick, PastOfLevel, usePick } from "./person.tsx";
import { RoundFields } from "./round.tsx";
import { withParts } from "./supersets.ts";
import { HoldLine } from "./tie.tsx";

export function ProgressionCard({
  progression,
  levels,
  onTakeOut,
  onChange,
  actions,
  place,
  number,
}: {
  number: string | undefined;
  progression: ProgramExercise;
  levels: ProgramExercise[];
  /** Out of the progression, to right under it. */
  onTakeOut: (key: string) => void;
  onChange: (next: ProgramExercise) => void;
  actions: CardAction[];
  place: Place | undefined;
}) {
  const [open, setOpen] = useState(false);
  const pick = usePick(progression);
  const inRound = useContext(RoundContext);
  const { drag, onPointerDown } = useContext(DragContext);
  const joining = drag?.target?.kind === "join" ? drag.target.to : undefined;
  const [openLevel, setOpenLevel] = useState<string>();
  // What stands by the time an Undo is pressed.
  const latest = useRef({ progression, levels });
  latest.current = { progression, levels };
  const setLevels = (change: (levels: ProgramExercise[]) => ProgramExercise[]) =>
    onChange({ ...latest.current.progression, levels: change(latest.current.levels) });
  const setLevel = (key: string, change: (level: ProgramExercise) => ProgramExercise) =>
    setLevels((all) => all.map((l) => (l.key === key ? change(l) : l)));
  /** Out of a level's superset, to be the next level. */
  const split = (key: string, { key: out }: ProgramExercise) =>
    setLevels((all) =>
      all.flatMap((l) => {
        const moving = l.parts?.exercises.find((x) => x.key === out);
        if (l.key !== key || !l.parts || !moving) return [l];
        const exercises = l.parts.exercises.filter((x) => x.key !== out);
        return [withParts(l, { ...l.parts, exercises }), moving];
      }),
    );

  const list = useRef<HTMLDivElement>(null);
  useGlide(list, levels.map((l) => l.key).join(), drag?.key);

  /** The next hardest, starting with the sets of the one above. */
  const add = () =>
    setLevels((all) => {
      const above = all.at(-1);
      if (!above) return all;
      const { type, moves, added, sets, rounds } = above;
      const asks = { type, moves, added, sets, ...(rounds && { rounds }) };
      return [...all, { ...asks, key: crypto.randomUUID(), name: "" }];
    });
  const remove = (level: ProgramExercise, i: number) => {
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
            <BlockNumber number={number} />
            <h2 className="text-lg leading-7 font-semibold">{progression.name}</h2>
            <LevelPick
              progression={progression}
              onPick={(pick) => onChange({ ...latest.current.progression, pick })}
            />
            {inRound && pick && !pick.parts ? (
              <RoundFields
                exercise={pick}
                onChange={(change) => setLevel(pick.key, (l) => ({ ...l, ...change }))}
                className="ml-auto phone:ml-0"
              />
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-x-2 text-base">
            <Steps of={levels.length} at={pick ? levels.indexOf(pick) + 1 : 0} />
            {pick ? (
              <span className="text-muted-foreground">
                Level {levels.indexOf(pick) + 1} of {levels.length}
                {pick.parts || inRound ? null : " ·"}
              </span>
            ) : null}
            {pick && (pick.parts || inRound) ? null : <SetSummary exercise={pick ?? progression} />}
          </div>
          <LastTime exercise={progression} />
        </div>
        <CardMenu actions={actions} />
        <OpenButton open={open} what="levels" onOpen={setOpen} />
      </header>
      {pick?.parts && !open ? (
        <div className="relative px-4 pb-4">
          <LevelParts
            level={pick}
            onLevel={(change) => setLevel(pick.key, change)}
            onTakeOut={(x) => onTakeOut(x.key)}
          />
        </div>
      ) : null}
      {open ? (
        <div ref={list} className="relative">
          {levels.map((level, i) => (
            <div
              key={level.key}
              data-row={level.key}
              data-exercise={level.key}
              onPointerDown={(e) => {
                // The card it is in would be dragged too.
                e.stopPropagation();
                if (level.name) onPointerDown(e, level.key);
              }}
              className={cn(
                "relative border-t border-border bg-card transition-opacity duration-150",
                level.key === drag?.key && "opacity-40",
              )}
            >
              <HoldLine
                hold={drag?.held?.over === level.key ? drag.held.hold : undefined}
                corners=""
              />
              <LevelRow
                level={level}
                number={i + 1}
                picked={level === pick}
                open={openLevel === level.key}
                onOpen={(open) => setOpenLevel(open ? level.key : undefined)}
                onChange={(change) => setLevel(level.key, (l) => ({ ...l, ...change }))}
                parts={
                  level.parts || joining === level.key ? (
                    <LevelParts
                      level={level}
                      onLevel={(change) => setLevel(level.key, change)}
                      onTakeOut={(x) => split(level.key, x)}
                    />
                  ) : null
                }
                past={
                  <PastOfLevel
                    progression={progression}
                    level={level}
                    open={openLevel === level.key}
                  />
                }
                actions={[
                  ...partActions(level, (change) => setLevel(level.key, change)),
                  ...(level.name && !level.parts
                    ? [{ label: "Take out of progression", onSelect: () => onTakeOut(level.key) }]
                    : []),
                  ...(levels.length > 1
                    ? [{ label: "Remove level", onSelect: () => remove(level, i) }]
                    : []),
                ]}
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
        </div>
      ) : null}
    </article>
  );
}

/** What marks a progression: a step for each level, rising, filled up to the one picked. */
function Steps({ of, at }: { of: number; at: number }) {
  return (
    <span aria-hidden className="flex h-4 items-end gap-0.5">
      {Array.from({ length: of }, (_, i) => i + 1).map((step) => (
        <span
          key={step}
          className={cn("w-1 rounded-xs", step <= at ? "bg-foreground" : "bg-foreground/20")}
          style={{ height: `${30 + (70 * step) / of}%` }}
        />
      ))}
    </span>
  );
}

/** The line from one level's number to the next. */
function Path({ from, to }: { from: string; to: string }) {
  return <span aria-hidden className={cn("absolute left-9 w-px bg-foreground/25", from, to)} />;
}

function LevelRow({
  level,
  number,
  picked,
  past,
  parts,
  open: opened,
  onOpen,
  onChange,
  actions,
}: {
  level: ProgramExercise;
  number: number;
  /** The one the program asks this person for. */
  picked: boolean;
  past: ReactNode;
  /** Its exercises, when it is more than one. Each of those opens by itself. */
  parts: ReactNode;
  open: boolean;
  onOpen: (open: boolean) => void;
  onChange: (change: Partial<ProgramExercise>) => void;
  actions: CardAction[];
}) {
  const latest = useRef<ProgramExercise>(level);
  latest.current = level;
  const open = opened && !parts;
  const inRound = useContext(RoundContext);
  const called = level.name || `level ${number}`;
  return (
    <section aria-label={`Level ${number}${level.name && `, ${level.name}`}`} className="relative">
      <Path from={number === 1 ? "top-7" : "top-0"} to="bottom-0" />
      <header className="group/level flex cursor-grab items-start gap-3 px-4 py-2 select-none">
        <span className="relative grid h-10 w-10 shrink-0 place-items-center">
          <span
            className={cn(
              "grid size-7 place-items-center rounded-full border border-foreground bg-card text-sm font-semibold tabular-nums",
              picked && "bg-foreground text-background",
            )}
          >
            <span className="pointer-fine:group-hover/level:hidden">{number}</span>
            <GripVerticalIcon
              aria-hidden
              className="hidden size-4 pointer-fine:group-hover/level:block"
            />
          </span>
        </span>
        <div className="flex min-h-10 min-w-0 flex-1 flex-wrap items-center gap-x-3">
          {level.name ? (
            <h3 className="font-semibold">
              {level.name}
              {picked ? <span className="sr-only">, in this program</span> : null}
            </h3>
          ) : (
            <NameInput
              label={`Name of level ${number}`}
              example="Name this level"
              onName={(name) => onChange({ name })}
            />
          )}
          {open ? (
            <TypeMenu type={level.type} onType={(type) => onChange({ type })} />
          ) : parts ? null : (
            <SetSummary exercise={level} />
          )}
          <span className="flex gap-1 empty:hidden">
            {!parts && (open || level.note) ? (
              <NoteIcon kind="note" exercise={level} onChange={onChange} />
            ) : null}
            {!parts && (open || level.coachNote) ? (
              <NoteIcon kind="coachNote" exercise={level} onChange={onChange} />
            ) : null}
            {parts ? null : <ClinicianNotes exercise={level} />}
          </span>
          {past}
        </div>
        {actions.length > 0 ? <CardMenu actions={actions} className={parts ? "mr-9" : ""} /> : null}
        {parts ? null : <OpenButton open={open} what={`sets of ${called}`} onOpen={onOpen} />}
      </header>
      {parts ? <div className="relative pr-4 pb-4 pl-17 phone:pl-4">{parts}</div> : null}
      {open ? (
        <div className="flex flex-col gap-3 pr-4 pb-4 pl-17 phone:pl-14">
          {level.note && level.coachNote ? null : (
            <div className="-mt-2 -ml-3 flex flex-wrap">
              <AddNote kind="note" exercise={level} onChange={onChange} />
              <AddNote kind="coachNote" exercise={level} onChange={onChange} />
            </div>
          )}
          <CoachNote exercise={level} onChange={onChange} />
          <Best exercise={level} />
          {inRound && inRound.count === undefined ? (
            <RoundFields exercise={level} onChange={onChange} />
          ) : (
            <SetRows exercise={level} latest={latest} onChange={onChange} />
          )}
        </div>
      ) : null}
    </section>
  );
}
