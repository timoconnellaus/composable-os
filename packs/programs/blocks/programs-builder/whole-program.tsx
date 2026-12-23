// The whole program and one session across the weeks (stage 93 step 21, decision 57, ADR 1300),
// drawn as gym.figcraft's Programs page, "Class builder": "The whole program" (with its dark and
// phone frames) and "One session across the weeks", from the parts in "Class builder parts"
// (PhaseLabel, WeekLabel, SessionPill, ProgramCell, CellLine, PhaseBand, RepeatCell, WeekRow,
// SessionNumber, BlockHeader, AcrossCell, LevelBars).
//
// The page's body: the builder draws its header (the program's name, the whole program's button
// and its menu) and the body around it (BodyDesktopGap16, BodyPhoneGap12). On a desk it is a grid
// of phases across and sessions down; on a phone a list of weeks, with a phase's repeats folded
// into one striped row. Weeks are counted from 0 and sessions numbered from 1, as the client's
// `weekTiles` and `sessionPills` give them. It holds no rules: the grid is the client's
// `programGrid` and `acrossTheWeeks`, and a phase tile's menu changes the weeks with the client's
// pure functions (phase-labels.tsx).

import {
  type AcrossCell,
  acrossTheWeeks,
  type Layout,
  programGrid,
  sourceWeek,
  type WeekTile,
  weekTiles,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { PencilIcon, PlusIcon, RotateCwIcon } from "lucide-react";
import { type CSSProperties, Fragment, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { cn } from "../ui-utils/utils.ts";
import { useShown } from "./class-session.tsx";
import {
  counting,
  type PhaseHooks,
  type PhaseInfo,
  PhaseLabel,
  PhaseMenu,
  phaseColour,
  phaseStripes,
} from "./phase-labels.tsx";

/** An exercise's name from its id (the bank's), for a cell's lines. */
type NameOf = (id: string) => string;

/**
 * The columns of a grid: its label column, then each week, a repeat thin (and, with `different`,
 * a week made different, which the whole program draws as a mark).
 */
function columns(
  tiles: readonly WeekTile[],
  label: string,
  wide: string,
  thin: string,
  different = false,
): string {
  return [label, ...tiles.map((w) => (w.repeat || (different && w.different) ? thin : wide))].join(
    " ",
  );
}

/** A run of weeks with its phase, where its label spans the grid. */
function phaseRuns(layout: Layout, phases: readonly PhaseInfo[]) {
  return (layout.phases ?? []).map((run, index) => {
    const phase = phases.find((p) => p.id === run.phase);
    return { index, run, name: phase?.name ?? "", colour: phase?.colour ?? null };
  });
}

/** A week's phase colour (grey outside a phase). */
function colourOf(layout: Layout, phases: readonly PhaseInfo[], tile: WeekTile): string | null {
  const run = tile.run === null ? undefined : layout.phases?.[tile.run];
  return phases.find((p) => p.id === run?.phase)?.colour ?? null;
}

/** The phase row and the week numbers above a grid's cells (PhaseLabel, WeekLabel). */
function GridHead({
  layout,
  phases,
  tiles,
  programs,
  onChange,
}: {
  layout: Layout;
  phases: readonly PhaseInfo[];
  tiles: readonly WeekTile[];
  programs?: PhaseHooks;
  onChange?: (nextLayout: Layout, label: string) => void;
}) {
  const [menu, setMenu] = useState<number | null>(null);
  return (
    <>
      {phaseRuns(layout, phases).map(({ index, run, name, colour }) => {
        const place: CSSProperties = { gridRow: 1, gridColumn: `${run.from + 1} / ${run.to + 2}` };
        if (!programs || !onChange)
          return <PhaseLabel key={index} name={name} colour={colour} style={place} />;
        return (
          <div key={index} className="relative min-w-0" style={place}>
            <Button
              variant="ghost"
              className="h-auto w-full p-0 hover:bg-transparent"
              onClick={() => setMenu(index)}
            >
              <PhaseLabel className="w-full" name={name} colour={colour} />
            </Button>
            {menu === index && (
              <PhaseMenu
                programs={programs}
                phases={phases}
                layout={layout}
                runIndex={index}
                onChange={onChange}
                onClose={() => setMenu(null)}
              />
            )}
          </div>
        );
      })}
      {tiles.map((tile) => (
        <span
          key={tile.week}
          className="text-[11px] leading-[14px] text-muted-foreground tabular-nums"
          style={{ gridRow: 2, gridColumn: tile.week + 2 }}
        >
          {tile.week + 1}
        </span>
      ))}
    </>
  );
}

type DayWords = { short: string; long: string };
/** The day a session runs on, by its place; null for one with no day of its own. */
type DaysOf = (index: number) => DayWords | null;

/** The design's SessionPill: a session's number and name; `current` is the one shown. */
function SessionPill({
  number,
  name,
  day,
  current = false,
  onPress,
}: {
  number: number;
  name: string | null;
  /** The day it runs on, where it has one: read in place of its number. */
  day?: DayWords | null | undefined;
  current?: boolean;
  onPress: () => void;
}) {
  return (
    <Button
      variant="ghost"
      className={cn(
        "h-9 gap-2 rounded-full pr-4 pl-1 text-sm font-medium has-[>svg]:pl-1",
        current
          ? "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground"
          : "bg-muted text-foreground hover:bg-muted/80",
      )}
      aria-current={current ? "true" : undefined}
      onClick={onPress}
    >
      <span
        className={cn(
          "flex h-7 min-w-7 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
          day && "px-2",
          current ? "bg-primary-foreground text-primary" : "bg-background text-foreground",
        )}
      >
        {day?.short ?? number}
      </span>
      {name ?? day?.long ?? t("gym.programs.sessionN", { n: number })}
    </Button>
  );
}

/** A striped cell: a week that repeats its phase's first (RepeatCell kind=repeat), with ↻. */
function Stripes({
  colour,
  ground,
  lines,
  className,
}: {
  colour: string | null;
  ground: number;
  lines: number;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn("absolute inset-0", className)}
      style={phaseStripes(colour, ground, lines)}
    />
  );
}

// --- The whole program --------------------------------------------------------------------------------

/**
 * "The whole program": phases across and sessions down, each cell its session's warm-up, blocks
 * and exercises; repeats are thin striped columns with ↻, a week made different a thin cell with a
 * pencil, an empty session a dashed "+". A cell opens its session (`onOpenSession`); a session's
 * pill shows it across the weeks (SessionAcrossWeeks); a phase's label opens its menu, whose
 * changes come back through `onChange`. On a phone, a list of weeks, each session a number to open.
 */
export function WholeProgram({
  layout,
  phases,
  onOpenSession,
  onChange,
  programs,
  days,
  exerciseName = (id) => id,
}: {
  layout: Layout;
  /** The gym's phases (`x.programs.phaseList`). */
  phases: readonly PhaseInfo[];
  /** A cell pressed: its week (from 0) and session number (from 1). */
  onOpenSession: (week: number, session: number) => void;
  /** A change to the weeks from a phase's menu, with the words undo and Publish name it by. */
  onChange: (nextLayout: Layout, label: string) => void;
  /** The phase hooks, for the phase menu; without them a phase's label is read only. */
  programs?: PhaseHooks;
  /** The day each session runs on (its place, from 0), where it has one. */
  days?: DaysOf | undefined;
  exerciseName?: NameOf;
}) {
  const [across, setAcross] = useState<number | null>(useShown().across ?? null);
  if (across !== null)
    return (
      <SessionAcrossWeeks
        layout={layout}
        session={across}
        phases={phases}
        days={days}
        exerciseName={exerciseName}
        onClose={() => setAcross(null)}
      />
    );
  const grid = programGrid(layout, exerciseName);
  const tiles = grid.weeks;
  return (
    <div className="flex w-full flex-col" data-testid="whole-program">
      <div className="hidden w-full overflow-x-auto md:block">
        <div
          className="grid w-full min-w-max gap-2"
          style={{
            gridTemplateColumns: columns(tiles, "160px", "minmax(200px, 1fr)", "48px", true),
          }}
        >
          <GridHead
            layout={layout}
            phases={phases}
            tiles={tiles}
            programs={programs}
            onChange={onChange}
          />
          {grid.rows.map((row, r) => (
            <Fragment key={row.number}>
              <div className="flex items-center" style={{ gridRow: r + 3, gridColumn: 1 }}>
                <SessionPill
                  number={row.number}
                  name={row.name}
                  day={days?.(row.number - 1)}
                  onPress={() => setAcross(row.number)}
                />
              </div>
              {row.cells.map((cell) => {
                const tile = tiles[cell.week] as WeekTile;
                const colour = colourOf(layout, phases, tile);
                const place: CSSProperties = { gridRow: r + 3, gridColumn: cell.week + 2 };
                const open = () => onOpenSession(cell.week, row.number);
                const where = { week: cell.week + 1, n: row.number };
                if (cell.repeat)
                  return (
                    <Button
                      key={cell.week}
                      variant="ghost"
                      className="relative h-auto min-h-30 w-full overflow-hidden rounded-lg p-0 hover:bg-transparent hover:brightness-95"
                      style={place}
                      aria-label={t("gym.classBuilder.weekRepeats", {
                        week: cell.week + 1,
                        from: tile.source + 1,
                      })}
                      onClick={open}
                    >
                      <Stripes colour={colour} ground={18} lines={40} />
                      <RotateCwIcon className="relative size-5 text-foreground" />
                    </Button>
                  );
                if (cell.different)
                  return (
                    <Button
                      key={cell.week}
                      variant="ghost"
                      className="h-auto min-h-30 w-full items-start justify-start rounded-lg bg-muted p-2 hover:bg-muted/80"
                      style={place}
                      aria-label={t("gym.classBuilder.openWeekSession", where)}
                      onClick={open}
                    >
                      <PencilIcon className="size-4 text-foreground" />
                    </Button>
                  );
                if (cell.empty)
                  return (
                    <Button
                      key={cell.week}
                      variant="ghost"
                      className="h-auto min-h-18 w-full rounded-lg border border-dashed border-border p-0"
                      style={place}
                      aria-label={t("gym.classBuilder.addToWeekSession", where)}
                      onClick={open}
                    >
                      <PlusIcon className="size-4 text-muted-foreground" />
                    </Button>
                  );
                return (
                  <Button
                    key={cell.week}
                    variant="ghost"
                    className="h-auto w-full flex-col items-stretch justify-start gap-0 overflow-hidden rounded-lg bg-muted p-0 text-left font-normal whitespace-normal hover:bg-muted/80"
                    style={place}
                    aria-label={t("gym.classBuilder.openWeekSession", where)}
                    onClick={open}
                  >
                    <span
                      aria-hidden="true"
                      className="h-0.75 shrink-0"
                      style={{ backgroundColor: phaseColour(colour) }}
                    />
                    <span className="flex flex-col gap-0.5 px-3 pt-2.5 pb-3">
                      {cell.warmup && (
                        <span className="text-xs text-muted-foreground">
                          {t("gym.programs.warmUp")}
                        </span>
                      )}
                      {cell.blocks.map((block) => (
                        <Fragment key={block.label}>
                          <span className="flex items-center gap-1.5 text-xs font-semibold">
                            <span className="shrink-0 text-primary-ink">{block.label}</span>
                            {block.name && (
                              <span className="min-w-0 flex-1 text-foreground">{block.name}</span>
                            )}
                          </span>
                          {block.cards.map((card, i) => (
                            <span key={card} className="pl-4 text-xs text-muted-foreground">
                              {block.exercises[i]}
                            </span>
                          ))}
                        </Fragment>
                      ))}
                    </span>
                  </Button>
                );
              })}
            </Fragment>
          ))}
        </div>
      </div>
      <WeekList layout={layout} phases={phases} tiles={tiles} onOpenSession={onOpenSession} />
    </div>
  );
}

/** The phone's whole program: a row a week (WeekRow), a phase's repeats folded into one striped row. */
function WeekList({
  layout,
  phases,
  tiles,
  onOpenSession,
}: {
  layout: Layout;
  phases: readonly PhaseInfo[];
  tiles: readonly WeekTile[];
  onOpenSession: (week: number, session: number) => void;
}) {
  // Each written week, and each stretch of repeats in one run as one row.
  const rows: { tile: WeekTile; to: number }[] = [];
  for (const tile of tiles) {
    const last = rows.at(-1);
    if (tile.repeat && last?.tile.repeat && last.tile.run === tile.run && last.to === tile.week - 1)
      last.to = tile.week;
    else rows.push({ tile, to: tile.week });
  }
  return (
    <ul className="flex flex-col gap-4 md:hidden" data-testid="whole-program-weeks">
      {rows.map(({ tile, to }) => {
        const colour = colourOf(layout, phases, tile);
        const edge = (
          <span
            aria-hidden="true"
            className="relative w-1 shrink-0 self-stretch"
            style={{ backgroundColor: phaseColour(colour) }}
          />
        );
        if (tile.repeat) {
          const weeks = tile.week === to ? `${tile.week + 1}` : `${tile.week + 1}–${to + 1}`;
          return (
            <li
              key={tile.week}
              className="relative flex h-10 items-center gap-3 overflow-hidden rounded-[10px] pr-2"
              aria-label={t("gym.classBuilder.weekRepeats", {
                week: weeks,
                from: tile.source + 1,
              })}
            >
              <Stripes colour={colour} ground={12} lines={30} />
              {edge}
              <span className="relative text-sm font-semibold text-foreground tabular-nums">
                {weeks}
              </span>
              <RotateCwIcon className="relative size-5 text-foreground" />
            </li>
          );
        }
        const run = tile.run === null ? undefined : layout.phases?.[tile.run];
        const phase = phases.find((p) => p.id === run?.phase);
        const sessions = layout.weeks[sourceWeek(layout, tile.week)]?.sessions ?? [];
        return (
          <li
            key={tile.week}
            className="flex h-13 items-center gap-3 overflow-hidden rounded-[10px] bg-muted pr-2"
          >
            {edge}
            <span className="w-18 shrink-0 text-sm font-semibold text-foreground">
              {t("gym.programs.weekN", { n: tile.week + 1 })}
            </span>
            <span className="min-w-0 flex-1 truncate text-[13px] leading-[18px] text-muted-foreground">
              {phase?.name ?? ""}
            </span>
            <span className="flex shrink-0 items-center gap-1">
              {counting(sessions.length).map((n) => (
                <Button
                  key={n}
                  variant="ghost"
                  size="icon-touch"
                  className="rounded-full bg-background text-xs font-semibold text-foreground tabular-nums hover:bg-background/80"
                  aria-label={t("gym.classBuilder.openWeekSession", {
                    week: tile.week + 1,
                    n,
                  })}
                  onClick={() => onOpenSession(tile.week, n)}
                >
                  {n}
                </Button>
              ))}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

// --- One session across the weeks ---------------------------------------------------------------------

/** The design's LevelBars: a card's levels, solid for a library progression, outlined for its own. */
function LevelBars({ count, library }: { count: number; library: boolean }) {
  return (
    <span aria-hidden="true" className="flex shrink-0 items-center gap-0.75">
      {counting(Math.min(count, 5)).map((n) => (
        <span
          key={n}
          className={cn(
            "h-1 w-3.5 rounded-full",
            library ? "bg-primary-ink" : "border border-muted-foreground",
          )}
        />
      ))}
    </span>
  );
}

/** One week's cell of a card's row (AcrossCell): its amount, a striped repeat, or a dash. */
function AcrossValue({ cell, week, from }: { cell: AcrossCell; week: number; from: number }) {
  if (cell.kind === "repeat")
    return (
      <span
        className="relative flex h-10 items-center justify-center overflow-hidden rounded-md bg-muted"
        role="img"
        aria-label={t("gym.classBuilder.weekRepeats", { week: week + 1, from: from + 1 })}
      >
        <span
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            backgroundImage:
              "repeating-linear-gradient(135deg, color-mix(in oklab, var(--muted-foreground) 18%, transparent) 0 2px, transparent 2px 10px)",
          }}
        />
        <RotateCwIcon className="relative size-5 text-foreground" />
      </span>
    );
  if (cell.kind === "none")
    return (
      <span
        className="flex h-10 items-center justify-center text-[13px] leading-[18px] text-muted-foreground"
        role="img"
        aria-label={t("gym.classBuilder.notInWeek", { week: week + 1 })}
      >
        —
      </span>
    );
  return (
    <span className="flex h-10 min-w-0 items-center gap-2 rounded-md bg-muted px-3">
      {cell.levels && <LevelBars count={cell.levels.count} library={cell.levels.library} />}
      <span className="truncate text-[13px] leading-[18px] font-medium text-foreground tabular-nums">
        {cell.amount}
      </span>
    </span>
  );
}

/**
 * "One session across the weeks": the program's sessions as pills, the one shown lit (pressing it
 * goes back), then its blocks down and the weeks across, each exercise's amount in each week;
 * repeats striped with ↻, and a dash where a week does not have it.
 */
export function SessionAcrossWeeks({
  layout,
  session,
  phases,
  onClose,
  days,
  exerciseName = (id) => id,
}: {
  layout: Layout;
  /** The session shown, by its number (from 1). */
  session: number;
  phases: readonly PhaseInfo[];
  onClose: () => void;
  days?: DaysOf | undefined;
  exerciseName?: NameOf;
}) {
  const [shown, setShown] = useState(session);
  const grid = acrossTheWeeks(layout, shown - 1, exerciseName);
  const tiles = weekTiles(layout);
  const pills = programGrid(layout, exerciseName).rows;
  let row = 3;
  return (
    <div className="flex w-full flex-col gap-6" data-testid="session-across-weeks">
      <div className="flex flex-wrap items-center gap-3">
        {pills.map((p) => (
          <SessionPill
            key={p.number}
            number={p.number}
            name={p.name}
            day={days?.(p.number - 1)}
            current={p.number === shown}
            onPress={() => (p.number === shown ? onClose() : setShown(p.number))}
          />
        ))}
      </div>
      <div className="w-full overflow-x-auto">
        <div
          className="grid w-max gap-x-2 gap-y-2"
          style={{ gridTemplateColumns: columns(tiles, "320px", "120px", "64px") }}
        >
          <GridHead layout={layout} phases={phases} tiles={tiles} />
          {grid.blocks.map((block) => {
            const head = row++;
            return (
              <Fragment key={block.key}>
                <div
                  className="flex items-center gap-2 pt-2"
                  style={{ gridRow: head, gridColumn: 1 }}
                >
                  <span className="text-xl leading-7 font-semibold text-primary-ink">
                    {block.letter}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[15px] leading-5 font-semibold text-foreground">
                    {block.name ?? ""}
                  </span>
                  {block.facts && (
                    <span className="shrink-0 text-[13px] leading-[18px] text-muted-foreground">
                      {block.facts}
                    </span>
                  )}
                </div>
                {block.rows.map((card) => {
                  const at = row++;
                  return (
                    <Fragment key={card.key}>
                      <div
                        className="flex items-center gap-3 pl-4"
                        style={{ gridRow: at, gridColumn: 1 }}
                      >
                        <span className="w-6 shrink-0 text-xs font-semibold text-foreground">
                          {card.label}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
                          {card.name}
                        </span>
                      </div>
                      {card.cells.map((cell, w) => (
                        <div key={tiles[w]?.week ?? w} style={{ gridRow: at, gridColumn: w + 2 }}>
                          <AcrossValue cell={cell} week={w} from={tiles[w]?.source ?? w} />
                        </div>
                      ))}
                    </Fragment>
                  );
                })}
              </Fragment>
            );
          })}
        </div>
      </div>
    </div>
  );
}
