// A class's programming (the click-through): its weeks down the side and its own days across, in
// blocks that follow one another. A block starts empty, as the last one again, or as a copy of a
// program for people or online.
import { Button } from "@composable-os/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@composable-os/ui/components/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@composable-os/ui/components/dropdown-menu";
import { Field, FieldLabel } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { ToggleGroup, ToggleGroupItem } from "@composable-os/ui/components/toggle-group";
import { cn } from "@composable-os/ui/lib/utils";
import { PlusIcon, XIcon } from "lucide-react";
import { Fragment, useState } from "react";
import {
  addDays,
  type Block,
  blockOn,
  type ClassDay,
  changeBlock,
  copyWork,
  dateLine,
  daysOn,
  endOf,
  type Line,
  LONG,
  listed,
  mondayOf,
  moveBlock,
  newId,
  nextFrom,
  type Program,
  TODAY,
  workFrom,
} from "./model.ts";

/** A day of a week, written an exercise to a line. */
function DayDialog({
  title,
  line,
  lines,
  last,
  onSave,
  onClose,
}: {
  title: string;
  line: string;
  lines: Line[];
  /** The week before's, to start from. */
  last: Line[];
  onSave: (lines: Line[]) => void;
  onClose: () => void;
}) {
  const empty: Line = { name: "", sets: "" };
  const [all, setAll] = useState<Line[]>(lines.length ? lines : [empty]);
  const set = (i: number, change: Partial<Line>) =>
    setAll(all.map((l, k) => (k === i ? { ...l, ...change } : l)));
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{line}</DialogDescription>
        </DialogHeader>
        <div className="flex max-h-[50vh] flex-col gap-2 overflow-y-auto p-1">
          {all
            .map((l, i) => ({ l, i, key: `line-${i}` }))
            .map(({ l, i, key }) => (
              <div key={key} className="flex items-center gap-2">
                <Input
                  className="h-9 min-w-0 flex-1"
                  aria-label={`Exercise ${i + 1}`}
                  placeholder="Exercise"
                  value={l.name}
                  onChange={(e) => set(i, { name: e.target.value })}
                />
                <Input
                  className="h-9 w-28 shrink-0"
                  aria-label={`Sets and reps ${i + 1}`}
                  placeholder="3 × 8"
                  value={l.sets}
                  onChange={(e) => set(i, { sets: e.target.value })}
                />
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8 shrink-0 text-muted-foreground"
                  aria-label={`Remove ${l.name || `exercise ${i + 1}`}`}
                  onClick={() => setAll(all.filter((_, k) => k !== i))}
                >
                  <XIcon />
                </Button>
              </div>
            ))}
          <div className="flex gap-2">
            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground"
              onClick={() => setAll([...all, empty])}
            >
              <PlusIcon />
              Add an exercise
            </Button>
            {last.length && !all.some((l) => l.name) ? (
              <Button
                variant="ghost"
                size="sm"
                className="text-muted-foreground"
                onClick={() => setAll(last.map((l) => ({ ...l })))}
              >
                Copy last week
              </Button>
            ) : null}
          </div>
        </div>
        <DialogFooter>
          <Button className="h-9" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button className="h-9" onClick={() => onSave(all.filter((l) => l.name.trim()))}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Which of a program's days each of the class's days takes: asked once, as it is copied. */
function CopyDialog({
  program,
  days,
  onCopy,
  onClose,
}: {
  program: Program;
  days: ClassDay[];
  onCopy: (to: Record<string, number | null>) => void;
  onClose: () => void;
}) {
  const [to, setTo] = useState<Record<string, number | null>>(() =>
    Object.fromEntries(days.map((d, i) => [d.key, i < program.days.length ? i : null])),
  );
  const unused = program.days.filter((_, i) => !Object.values(to).includes(i));
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Copy {program.name}</DialogTitle>
          <DialogDescription>
            {program.weeks} weeks, {program.days.length} days a week
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2">
          {days.map((d) => (
            <div key={d.key} className="flex items-center gap-3 text-sm">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-medium">{LONG[d.day]}</span>
                {d.title ? <span className="truncate text-muted-foreground">{d.title}</span> : null}
              </span>
              <Select
                value={String(to[d.key] ?? "none")}
                onValueChange={(v) => setTo({ ...to, [d.key]: v === "none" ? null : Number(v) })}
              >
                <SelectTrigger className="h-9 w-40" aria-label={`${LONG[d.day]} takes`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {program.days.map((name, n) => (
                    <SelectItem key={name} value={String(n)}>
                      {name}
                    </SelectItem>
                  ))}
                  <SelectItem value="none">Leave empty</SelectItem>
                </SelectContent>
              </Select>
            </div>
          ))}
          {unused.length ? (
            <span className="text-sm font-medium text-destructive">
              {listed(unused)} won't be copied
            </span>
          ) : null}
        </div>
        <DialogFooter>
          <Button className="h-9" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button className="h-9" onClick={() => onCopy(to)}>
            Copy
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const spanLine = (b: Block, end: string | null) =>
  end ? `${dateLine(b.from)} to ${dateLine(addDays(end, -1))}` : `From ${dateLine(b.from)}`;

export function Programming({
  days,
  blocks,
  programs,
  from,
  onDays,
  onBlocks,
}: {
  days: ClassDay[];
  blocks: Block[];
  programs: Program[];
  /** The date a first block starts by. */
  from: string;
  onDays: (days: ClassDay[]) => void;
  onBlocks: (blocks: Block[]) => void;
}) {
  const on = daysOn(days);
  const [picked, setPicked] = useState(() => blockOn(blocks, TODAY)?.block.id ?? blocks[0]?.id);
  const [cell, setCell] = useState<{ week: number; day: ClassDay } | null>(null);
  const [copying, setCopying] = useState<Program | null>(null);
  const [more, setMore] = useState(0);
  const i = Math.max(
    0,
    blocks.findIndex((b) => b.id === picked),
  );
  const block = blocks[i];
  const end = endOf(blocks, i);
  const last = blocks.at(-1);
  const over = endOf(blocks, blocks.length - 1);
  const now =
    block && blockOn(blocks, TODAY)?.block.id === block.id ? blockOn(blocks, TODAY) : null;
  const lost = days.filter(
    (d) => d.off && blocks.some((b) => Object.keys(b.work).some((k) => k.endsWith(`|${d.key}`))),
  );

  const add = (weeks: number | null, work: Block["work"]) => {
    const next: Block = {
      id: newId(),
      name: `Block ${blocks.length + 1}`,
      from: nextFrom(blocks, from),
      weeks,
      work,
    };
    onBlocks([...blocks, next]);
    setPicked(next.id);
  };
  const set = (change: Partial<Block>) => onBlocks(changeBlock(blocks, i, change));
  const write = (week: number, day: ClassDay, lines: Line[]) => {
    if (!block) return;
    const { [`${week}|${day.key}`]: _, ...rest } = block.work;
    set({ work: lines.length ? { ...rest, [`${week}|${day.key}`]: lines } : rest });
  };

  // With no end date, the weeks from the one before this and a few to come.
  const first = block?.weeks ? 1 : Math.max(1, (now?.week ?? 1) - 1);
  const count = block ? (block.weeks ?? 5 + more) : 0;
  const weeks = Array.from({ length: count }, (_, n) => first + n);
  const columns = { gridTemplateColumns: `4.5rem repeat(${on.length}, minmax(8rem, 1fr))` };
  const side = "sticky left-0 z-10 bg-background";

  return (
    <section className="flex flex-col gap-3" id="programming">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="mr-auto text-sm font-semibold">Programming</h3>
        {blocks.length > 1 ? (
          <ToggleGroup
            type="single"
            variant="outline"
            aria-label="Block"
            value={block?.id ?? ""}
            onValueChange={(v) => v && setPicked(v)}
          >
            {blocks.map((b) => (
              <ToggleGroupItem key={b.id} value={b.id}>
                {b.name || "Block"}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        ) : null}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button className="h-9" variant="outline">
              <PlusIcon />
              {blocks.length ? "Next block" : "Add a block"}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuItem onSelect={() => add(8, {})}>Empty</DropdownMenuItem>
            {last ? (
              <DropdownMenuItem onSelect={() => add(last.weeks, copyWork(last.work))}>
                Copy {last.name || "the last block"}
              </DropdownMenuItem>
            ) : null}
            {programs.length ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>Copy a program</DropdownMenuLabel>
                {programs.map((p) => (
                  <DropdownMenuItem key={p.id} onSelect={() => setCopying(p)}>
                    {p.name}
                    <span className="ml-auto text-muted-foreground">{p.who}</span>
                  </DropdownMenuItem>
                ))}
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {block ? (
        <div className="flex flex-wrap items-end gap-3">
          <Field className="grid w-44 gap-1.5 max-md:w-full">
            <FieldLabel htmlFor="block-name">Block name</FieldLabel>
            <Input
              id="block-name"
              className="h-9"
              value={block.name}
              onChange={(e) => set({ name: e.target.value })}
            />
          </Field>
          <Field className="grid w-40 gap-1.5">
            <FieldLabel htmlFor="block-from">Starts</FieldLabel>
            <Input
              id="block-from"
              type="date"
              className="h-9"
              disabled={block.from < TODAY}
              value={block.from}
              onChange={(e) => e.target.value && onBlocks(moveBlock(blocks, i, e.target.value))}
            />
          </Field>
          <Field className="grid w-24 gap-1.5">
            <FieldLabel htmlFor="block-weeks">Weeks</FieldLabel>
            <Input
              id="block-weeks"
              type="number"
              min={1}
              className="h-9"
              placeholder="No end"
              value={block.weeks ?? ""}
              onChange={(e) =>
                set({ weeks: Number(e.target.value) > 0 ? Number(e.target.value) : null })
              }
            />
          </Field>
          <span className="flex h-9 items-center text-sm text-muted-foreground">
            {spanLine(block, end)}
          </span>
          <Button
            variant="ghost"
            className="ml-auto h-9 text-muted-foreground"
            onClick={() => onBlocks(blocks.filter((b) => b !== block))}
          >
            Remove block
          </Button>
        </div>
      ) : null}
      {lost.length ? (
        <span className="text-sm font-medium text-destructive">
          {listed(lost.map((d) => LONG[d.day] ?? ""))}
          {lost.length > 1
            ? " are off the timetable, and their programming goes too"
            : " is off the timetable, and its programming goes too"}
        </span>
      ) : null}
      <div className="overflow-x-auto rounded-md border">
        <div className="grid min-w-fit" style={columns}>
          <span className={side} />
          {on.map((d) => (
            <div key={d.key} className="flex flex-col gap-1 border-l p-2">
              <span className="text-sm font-medium">{LONG[d.day]}</span>
              <Input
                className="h-8"
                aria-label={`Name of ${LONG[d.day]}`}
                placeholder="Day name"
                value={d.title}
                onChange={(e) =>
                  onDays(days.map((x) => (x.key === d.key ? { ...x, title: e.target.value } : x)))
                }
              />
            </div>
          ))}
          {weeks.map((w) => {
            const monday = addDays(block?.from ?? from, 7 * (w - 1));
            const current = monday === mondayOf(TODAY);
            return (
              <Fragment key={w}>
                <div className={cn(side, "flex flex-col border-t p-2 text-xs")}>
                  <span className={cn("font-medium", current && "font-bold")}>Week {w}</span>
                  <span className="text-muted-foreground">
                    {current ? "This week" : dateLine(monday)}
                  </span>
                </div>
                {on.map((d) => {
                  const lines = block?.work[`${w}|${d.key}`] ?? [];
                  return (
                    <button
                      key={d.key}
                      type="button"
                      aria-label={`Week ${w}, ${LONG[d.day]}`}
                      className={cn(
                        "flex min-h-14 min-w-0 cursor-pointer flex-col border-t border-l p-2 text-left text-xs outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                        current && "bg-accent",
                      )}
                      onClick={() => setCell({ week: w, day: d })}
                    >
                      {lines.length ? (
                        lines.slice(0, lines.length > 4 ? 3 : 4).map((l) => (
                          <span key={l.name} className="flex w-full gap-2">
                            <span className="min-w-0 flex-1 truncate">{l.name}</span>
                            <span className="shrink-0 text-muted-foreground">{l.sets}</span>
                          </span>
                        ))
                      ) : (
                        <PlusIcon className="m-auto size-4 text-muted-foreground" />
                      )}
                      {lines.length > 4 ? (
                        <span className="text-muted-foreground">{lines.length - 3} more</span>
                      ) : null}
                    </button>
                  );
                })}
              </Fragment>
            );
          })}
        </div>
      </div>
      {block && !block.weeks ? (
        <Button
          variant="ghost"
          size="sm"
          className="self-start text-muted-foreground"
          onClick={() => setMore(more + 4)}
        >
          Show 4 more weeks
        </Button>
      ) : null}
      {over ? (
        <span className="text-sm font-medium text-destructive">
          No programming from {dateLine(over)}
        </span>
      ) : null}
      {cell ? (
        <DayDialog
          title={`Week ${cell.week}, ${LONG[cell.day.day]}`}
          line={[
            cell.day.title,
            dateLine(addDays(block?.from ?? from, 7 * (cell.week - 1) + cell.day.day)),
          ]
            .filter(Boolean)
            .join(", ")}
          lines={block?.work[`${cell.week}|${cell.day.key}`] ?? []}
          last={block?.work[`${cell.week - 1}|${cell.day.key}`] ?? []}
          onSave={(lines) => {
            write(cell.week, cell.day, lines);
            setCell(null);
          }}
          onClose={() => setCell(null)}
        />
      ) : null}
      {copying ? (
        <CopyDialog
          program={copying}
          days={on}
          onCopy={(to) => {
            add(copying.weeks, workFrom(copying, to));
            setCopying(null);
          }}
          onClose={() => setCopying(null)}
        />
      ) : null}
    </section>
  );
}
