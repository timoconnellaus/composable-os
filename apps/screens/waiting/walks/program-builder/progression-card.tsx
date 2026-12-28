// A progression: one card holding every level, easiest first. A level opens where it stands, one at
// a time, and is edited the way an exercise is.
import { Button } from "@composable-os/ui/components/button";
import { toast } from "@composable-os/ui/components/sonner";
import { cn } from "@composable-os/ui/lib/utils";
import { GripVerticalIcon, PlusIcon } from "lucide-react";
import { type ReactNode, useContext, useRef, useState } from "react";
import { AddBox, openCard } from "./add-box.tsx";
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
  UNDER_DOTS,
  When,
} from "./exercise-card.tsx";
import { useGlide } from "./glide.ts";
import { LevelParts, partActions, withChoice, withOneMore } from "./level-parts.tsx";
import type { Parts, ProgramExercise } from "./model.ts";
import { AddNote, ClinicianNotes, CoachNote, leaveToast, NoteIcon } from "./notes.tsx";
import { Best, LastTime, LevelPick, PastOfLevel, usePick } from "./person.tsx";
import { Steps } from "./steps.tsx";
import { withParts } from "./supersets.ts";
import { HoldLine } from "./tie.tsx";

export function ProgressionCard({
  alone = false,
  progression,
  levels,
  onTakeOut,
  onChange,
  actions,
  place,
  number,
}: {
  /** By itself in the library: only its levels, as the page has its name at the top. */
  alone?: boolean;
  number: string | undefined;
  progression: ProgramExercise;
  levels: ProgramExercise[];
  /** Out of the progression, to right under it. */
  onTakeOut: (key: string) => void;
  onChange: (next: ProgramExercise) => void;
  actions: CardAction[];
  place: Place | undefined;
}) {
  const [open, setOpen] = useState(alone);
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
  const add = (next: ProgramExercise) =>
    setLevels((all) => {
      const { added = [], sets = next.sets, rounds } = all.at(-1) ?? {};
      return [...all, { ...next, added, sets, ...(rounds && { rounds }) }];
    });
  /** What the box is adding: the next level, or one more to a level. */
  const [adding, setAdding] = useState<"level" | { to: string; as: Parts["as"] }>();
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
      {alone ? null : (
        <header className="group/card flex min-h-10 cursor-grab items-start gap-3 p-4 select-none">
          <Picture />
          <div className="flex min-h-10 min-w-0 flex-1 flex-col">
            <div className="flex min-h-10 flex-wrap items-center gap-x-2">
              <BlockNumber number={alone ? undefined : number} />
              <h2 className="text-lg leading-7 font-semibold">{progression.name}</h2>
              <LevelPick
                progression={progression}
                onPick={(pick) => onChange({ ...latest.current.progression, pick })}
              />
            </div>
            <div className={UNDER_DOTS}>
              <div className="flex flex-wrap items-center gap-x-2 text-base">
                <Steps of={levels.length} at={pick ? levels.indexOf(pick) + 1 : 0} />
                {pick ? (
                  <span className="text-muted-foreground">
                    Level {levels.indexOf(pick) + 1} of {levels.length}
                    {pick.parts ? null : " ·"}
                  </span>
                ) : null}
                {pick?.parts ? null : <SetSummary exercise={pick ?? progression} />}
                <When />
              </div>
              <LastTime exercise={progression} />
            </div>
          </div>
          <CardMenu actions={actions} />
          <OpenButton open={open} what="levels" onOpen={setOpen} />
        </header>
      )}
      {/* Only the progression has a turn, not each exercise in it. */}
      <RoundContext value={inRound && { ...inRound, when: undefined }}>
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
                  onPointerDown(e, level.key);
                }}
                className={cn(
                  "relative border-t border-border bg-card transition-opacity duration-150",
                  alone && i === 0 && "rounded-t-xl border-t-0",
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
                  adder={
                    typeof adding === "object" && adding.to === level.key ? (
                      <AddBox
                        label={adding.as === "superset" ? "Add to superset" : "Add alternative"}
                        newType={level.type}
                        onAdd={(x) =>
                          setLevel(level.key, (l) =>
                            adding.as === "superset" ? withOneMore(l, x) : withChoice(l, x),
                          )
                        }
                        onClose={() => setAdding(undefined)}
                        onSets={(key) => openCard(adding.as === "superset" ? key : level.key)}
                      />
                    ) : null
                  }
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
                    ...partActions(level, (as) => setAdding({ to: level.key, as })),
                    ...(!level.parts && !alone
                      ? [{ label: "Take out of progression", onSelect: () => onTakeOut(level.key) }]
                      : []),
                    ...(levels.length > 1
                      ? [{ label: "Remove level", onSelect: () => remove(level, i) }]
                      : []),
                  ]}
                />
              </div>
            ))}
            <div
              className={cn(
                "relative flex items-center gap-3 border-border px-4 py-2",
                !(alone && levels.length === 0) && "border-t",
              )}
            >
              <Path from="top-0" to="bottom-1/2" />
              <span className="relative grid w-10 shrink-0 place-items-center">
                <span className="grid size-7 place-items-center rounded-full border border-dashed border-foreground/40 bg-card text-muted-foreground">
                  <PlusIcon aria-hidden className="size-4" />
                </span>
              </span>
              {adding === "level" ? (
                <AddBox
                  label="Add level"
                  newType={levels.at(-1)?.type}
                  onAdd={add}
                  onClose={() => setAdding(undefined)}
                />
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  className="-ml-3 font-normal text-muted-foreground after:absolute after:inset-0"
                  data-adds=""
                  onClick={() => setAdding("level")}
                >
                  Add level
                </Button>
              )}
            </div>
          </div>
        ) : null}
      </RoundContext>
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
  picked,
  past,
  parts,
  adder,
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
  /** The box to add one more to it from. */
  adder: ReactNode;
  open: boolean;
  onOpen: (open: boolean) => void;
  onChange: (change: Partial<ProgramExercise>) => void;
  actions: CardAction[];
}) {
  const latest = useRef<ProgramExercise>(level);
  latest.current = level;
  const open = opened && !parts;
  return (
    <section aria-label={`Level ${number}, ${level.name}`} className="relative">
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
          <h3 className="font-semibold">
            {level.name}
            {picked ? <span className="sr-only">, in this program</span> : null}
          </h3>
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
        {actions.length > 0 ? <CardMenu actions={actions} className={parts ? "mr-6" : ""} /> : null}
        {parts ? null : <OpenButton open={open} what={`sets of ${level.name}`} onOpen={onOpen} />}
      </header>
      {parts ? <div className="relative pr-4 pb-4 pl-17 phone:pl-4">{parts}</div> : null}
      {adder ? <div className="relative pr-4 pb-4 pl-17 phone:pl-4">{adder}</div> : null}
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
          <SetRows exercise={level} latest={latest} onChange={onChange} />
        </div>
      ) : null}
    </section>
  );
}
