// Writing a class's training (the click-through): a day's weeks down the side and its exercises
// across. What is written for a week holds for the weeks after it, in grey, until it is written
// over. A phone has one week at a time.
import { Button } from "@composable-os/ui/components/button";
import { Input } from "@composable-os/ui/components/input";
import { PageHeader } from "@composable-os/ui/components/page-layout";
import { ToggleGroup, ToggleGroupItem } from "@composable-os/ui/components/toggle-group";
import { cn } from "@composable-os/ui/lib/utils";
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from "lucide-react";
import { Fragment, useState } from "react";
import {
  addDays,
  type Block,
  cellAt,
  dateLine,
  daysOn,
  type GymClass,
  type Line,
  LONG,
  linesAt,
  mondayOf,
  newId,
  TODAY,
  type Training,
  trainingOf,
  weeksBetween,
  writeCell,
} from "./model.ts";

export function Writing({
  cls,
  block,
  day,
  week,
  onPlace,
  onBlock,
  onDone,
}: {
  cls: GymClass;
  block: Block;
  /** The class's day, and the week being written. */
  day: string;
  week: number;
  onPlace: (to: { block: string; day: string; week: number }) => void;
  onBlock: (block: Block) => void;
  onDone: () => void;
}) {
  const days = daysOn(cls.days);
  const on = days.find((d) => d.key === day) ?? days[0];
  const key = on?.key ?? "";
  const training = trainingOf(block, key);
  const [focus, setFocus] = useState<{ week: number; col: string } | null>(null);
  const [alone, setAlone] = useState(false);
  const thisWeek = weeksBetween(block.from, mondayOf(TODAY)) + 1;
  const count = block.weeks ?? Math.max(week, thisWeek) + 8;
  const dateOf = (w: number) => addDays(block.from, 7 * (w - 1) + (on?.day ?? 0));

  const put = (next: Training) => onBlock({ ...block, work: { ...block.work, [key]: next } });
  const write = (col: string, w: number, line: Line, only = alone) =>
    put(writeCell(training, col, w, line, only));
  /** An exercise's name, changed wherever it goes by the old one. */
  const rename = (col: string, to: string) => {
    const was = cellAt(training, col, 1)?.name;
    const cells = Object.fromEntries(
      Object.entries(training.cells).map(([k, l]) => [
        k,
        k.endsWith(`|${col}`) && l.name === was ? { ...l, name: to } : l,
      ]),
    );
    cells[`1|${col}`] ??= { name: to, sets: "" };
    put({ ...training, cells });
  };
  const add = () => {
    const col = newId();
    put({
      cols: [...training.cols, col],
      cells: { ...training.cells, [`1|${col}`]: { name: "", sets: "" } },
    });
  };
  const start = (w: number, col: string) => {
    if (focus?.week === w && focus.col === col) return;
    setFocus({ week: w, col });
    setAlone(false);
  };
  const reach = (w: number) => (
    <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      aria-label="How long it holds"
      value={alone ? "alone" : "on"}
      onValueChange={(v) => {
        if (!v || !focus) return;
        setAlone(v === "alone");
        const line = cellAt(training, focus.col, w);
        if (v === "alone" && line) {
          write(focus.col, w, { name: line.name, sets: line.sets }, true);
        } else {
          const { [`${w + 1}|${focus.col}`]: _, ...cells } = training.cells;
          put({ ...training, cells });
        }
      }}
    >
      <ToggleGroupItem value="on">From here on</ToggleGroupItem>
      <ToggleGroupItem value="alone">Just {dateLine(dateOf(w))}</ToggleGroupItem>
    </ToggleGroup>
  );

  const columns = {
    gridTemplateColumns: `7rem repeat(${training.cols.length}, minmax(9rem, 1fr)) 8rem`,
  };
  const phone = innerWidth < 768;
  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title={`${cls.name}: ${block.name || "training"}`}
        count={false}
        actions={
          <Button className="h-9" onClick={onDone}>
            Done
          </Button>
        }
      />
      <div className="flex min-h-0 flex-1 flex-col gap-3 px-6 pt-3 max-md:px-4">
        <div className="flex shrink-0 flex-wrap items-center gap-3">
          <ToggleGroup
            type="single"
            variant="outline"
            aria-label="Day"
            value={key}
            onValueChange={(v) => {
              if (!v) return;
              setFocus(null);
              onPlace({ block: block.id, day: v, week });
            }}
          >
            {days.map((d) => (
              <ToggleGroupItem key={d.key} value={d.key}>
                {phone
                  ? (LONG[d.day] ?? "").slice(0, 3)
                  : [LONG[d.day], d.title].filter(Boolean).join(", ")}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          {cls.blocks.length > 1 ? (
            <ToggleGroup
              type="single"
              variant="outline"
              aria-label="Weeks"
              className="ml-auto max-md:ml-0"
              value={block.id}
              onValueChange={(v) => {
                if (!v) return;
                setFocus(null);
                onPlace({ block: v, day: key, week: 1 });
              }}
            >
              {cls.blocks.map((b) => (
                <ToggleGroupItem key={b.id} value={b.id}>
                  {b.name || "Training"}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          ) : null}
        </div>
        {phone ? (
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pb-8">
            <div className="flex items-center justify-between">
              <Button
                variant="outline"
                size="icon"
                className="size-9"
                aria-label="Previous week"
                disabled={week <= 1}
                onClick={() => onPlace({ block: block.id, day: key, week: week - 1 })}
              >
                <ChevronLeftIcon />
              </Button>
              <span className="text-center text-sm font-medium">
                {LONG[on?.day ?? 0]} {dateLine(dateOf(week))}
                <span className="block font-normal text-muted-foreground">
                  Week {week}
                  {block.weeks ? ` of ${block.weeks}` : ""}
                </span>
              </span>
              <Button
                variant="outline"
                size="icon"
                className="size-9"
                aria-label="Next week"
                disabled={week >= count}
                onClick={() => onPlace({ block: block.id, day: key, week: week + 1 })}
              >
                <ChevronRightIcon />
              </Button>
            </div>
            {training.cols.map((col, n) => {
              const line = cellAt(training, col, week) ?? { name: "", sets: "", since: week };
              const here = focus?.col === col && focus.week === week;
              return (
                <div key={col} className="flex flex-col gap-2 border-b pb-3">
                  <div className="flex gap-2">
                    <Input
                      className="h-10 min-w-0 flex-1"
                      aria-label={`Exercise ${n + 1}`}
                      placeholder="Exercise"
                      value={line.name}
                      onFocus={() => start(week, col)}
                      onChange={(e) =>
                        week === 1
                          ? rename(col, e.target.value)
                          : write(
                              col,
                              week,
                              { name: e.target.value, sets: line.sets },
                              here && alone,
                            )
                      }
                    />
                    <Input
                      className={cn("h-10 w-28", line.since < week && "text-muted-foreground")}
                      aria-label={`Sets ${n + 1}`}
                      placeholder="3 × 8"
                      value={line.sets}
                      onFocus={() => start(week, col)}
                      onChange={(e) =>
                        write(col, week, { name: line.name, sets: e.target.value }, here && alone)
                      }
                    />
                  </div>
                  {here ? reach(week) : null}
                </div>
              );
            })}
            <Button variant="outline" className="self-start" onClick={add}>
              <PlusIcon />
              Exercise
            </Button>
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-auto pb-8">
            <div className="grid min-w-fit" style={columns}>
              <span className="sticky top-0 left-0 z-20 border-b bg-background" />
              {training.cols.map((col, n) => (
                <div key={col} className="sticky top-0 z-10 border-b bg-background p-1.5">
                  <Input
                    className="h-9 font-medium"
                    aria-label={`Exercise ${n + 1}`}
                    placeholder="Exercise"
                    value={cellAt(training, col, 1)?.name ?? ""}
                    onChange={(e) => rename(col, e.target.value)}
                  />
                </div>
              ))}
              <div className="sticky top-0 z-10 border-b bg-background p-1.5">
                <Button variant="outline" className="h-9" onClick={add}>
                  <PlusIcon />
                  Exercise
                </Button>
              </div>
              {Array.from({ length: training.cols.length ? count : 0 }, (_, i) => i + 1).map(
                (w) => (
                  <Fragment key={w}>
                    <div
                      className={cn(
                        "sticky left-0 z-10 flex flex-col justify-center border-b bg-background px-2 py-1 text-sm",
                        w === week && "bg-accent",
                      )}
                    >
                      <span className="font-medium">{dateLine(dateOf(w))}</span>
                      <span className="text-xs text-muted-foreground">
                        Week {w}
                        {w === thisWeek ? ", now" : ""}
                      </span>
                    </div>
                    {training.cols.map((col, n) => {
                      const line = cellAt(training, col, w) ?? { name: "", sets: "", since: w };
                      const here = focus?.col === col && focus.week === w;
                      const swapped = line.name !== (cellAt(training, col, 1)?.name ?? "");
                      return (
                        <div
                          key={col}
                          className={cn(
                            "flex flex-col gap-1 border-b p-1.5",
                            w === week && "bg-accent",
                          )}
                        >
                          {here || swapped ? (
                            <Input
                              className={cn(
                                "h-8 text-sm",
                                !here && "border-transparent shadow-none",
                                line.since < w && !here && "text-muted-foreground",
                              )}
                              aria-label={`Exercise ${n + 1} from week ${w}`}
                              placeholder="Nothing"
                              value={line.name}
                              onFocus={() => start(w, col)}
                              onChange={(e) =>
                                w === 1
                                  ? rename(col, e.target.value)
                                  : write(
                                      col,
                                      w,
                                      { name: e.target.value, sets: line.sets },
                                      here && alone,
                                    )
                              }
                            />
                          ) : null}
                          {line.name || here ? (
                            <Input
                              className={cn(
                                "h-8 text-sm",
                                !here && "border-transparent shadow-none hover:border-input",
                                line.since < w && !here ? "text-muted-foreground" : "font-medium",
                              )}
                              aria-label={`Sets ${n + 1}, week ${w}`}
                              placeholder="3 × 8"
                              value={line.sets}
                              onFocus={() => start(w, col)}
                              onChange={(e) =>
                                write(
                                  col,
                                  w,
                                  { name: line.name, sets: e.target.value },
                                  here && alone,
                                )
                              }
                            />
                          ) : null}
                          {here && w < count ? reach(w) : null}
                        </div>
                      );
                    })}
                    <span
                      className={cn(
                        "flex items-center border-b px-2 text-xs text-muted-foreground",
                        w === week && "bg-accent",
                      )}
                    >
                      {linesAt(training, w).length ? "" : "Nothing written"}
                    </span>
                  </Fragment>
                ),
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
