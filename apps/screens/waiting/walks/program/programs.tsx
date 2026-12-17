// The plan with each class's programs as its bars, and a class's panel: the program it is on and
// the next one, waiting with its start date. A class's program opens full screen.
import { Button } from "@composable-os/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@composable-os/ui/components/dialog";
import { Field, FieldLabel } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { DockPanel, SideDock } from "@composable-os/ui/components/side-dock";
import { toast } from "@composable-os/ui/components/sonner";
import { cn } from "@composable-os/ui/lib/utils";
import { PlusIcon } from "lucide-react";
import { useState } from "react";
import {
  addDays,
  classOf,
  dateLine,
  FIRST_WEEK,
  lookOf,
  mondayOf,
  newId,
  TODAY,
  timesIn,
  weeksBetween,
  whenOf,
} from "../model.ts";
import { ClassIcon } from "../parts.tsx";
import { Plan } from "../plan.tsx";
import { Builder } from "./builder.tsx";
import {
  endOfProgram,
  gymOf,
  LIBRARY,
  lasting,
  PROGRAMS,
  type Program,
  scheduleOfClass,
  sourcesOf,
  weeksOf,
} from "./model.ts";
import { ProgramPalette } from "./program-palette.tsx";

const outside = (what: string) => toast(`${what} isn't part of this mock-up`);
const weeksLine = (n: number) => `${n} ${n === 1 ? "week" : "weeks"}`;

export function Programs({ onFull }: { onFull: (full: boolean) => void }) {
  const [programs, setPrograms] = useState(PROGRAMS);
  const [library, setLibrary] = useState(LIBRARY);
  const [open, setOpen] = useState<string | null>(null);
  const [writing, setWriting] = useState<string | null>(null);
  const [adding, setAdding] = useState<{ name: string; from: string; weeks: string } | null>(null);
  /** The class whose next program is being picked on the plan, and from when. */
  const [next, setNext] = useState<{ cls: string; from: string } | null>(null);
  const gym = gymOf(programs);
  const cls = classOf(gym, open ?? "");
  const mine = programs
    .filter((p) => p.cls === open && endOfProgram(p) > TODAY)
    .sort((a, b) => a.from.localeCompare(b.from));
  const last = mine.at(-1);
  const now = mine.find((p) => p.from <= TODAY);

  const write = (id: string | null) => {
    setWriting(id);
    onFull(id !== null);
  };
  const startAdding = () =>
    setAdding({
      name: "",
      from: last ? endOfProgram(last) : mondayOf(TODAY),
      weeks: "8",
    });

  const written = programs.find((p) => p.id === writing);
  const writtenFor = classOf(gym, written?.cls ?? "");
  if (written && writtenFor)
    return (
      <Builder
        schedule={scheduleOfClass(writtenFor)}
        program={written}
        sources={sourcesOf(programs.filter((p) => p.id !== written.id))}
        library={library}
        week={Math.min(
          weeksOf(written),
          Math.max(1, weeksBetween(written.from, mondayOf(TODAY)) + 1),
        )}
        onProgram={(p) => setPrograms((all) => all.map((x) => (x.id === p.id ? p : x)))}
        onLibrary={setLibrary}
        onDone={() => write(null)}
      />
    );

  const from = adding ? mondayOf(adding.from) : "";
  // The one it takes over from, cut short when the new one starts before it ends.
  const before = adding ? mine.filter((p) => p.from < from).at(-1) : undefined;
  const early = before ? weeksBetween(from, endOfProgram(before)) : 0;
  const clash = adding ? mine.some((p) => p.from >= from) : false;
  const add = () => {
    if (!adding || !cls) return;
    const was = programs;
    const made: Program = {
      id: newId(),
      cls: cls.id,
      name: adding.name.trim(),
      from,
      phases: [{ name: "Base", weeks: Math.max(1, Number(adding.weeks) || 1), sessions: {} }],
    };
    setPrograms([
      ...programs.map((p) =>
        before && p.id === before.id && early > 0 ? lasting(p, weeksOf(p) - early) : p,
      ),
      made,
    ]);
    setAdding(null);
    toast.success(`${made.name} starts ${dateLine(from)}`, {
      action: { label: "Undo", onClick: () => setPrograms(was) },
    });
  };

  const nextFor = classOf(gym, next?.cls ?? "");
  const theirs = programs
    .filter((p) => p.cls === next?.cls)
    .sort((a, b) => a.from.localeCompare(b.from));
  const beforeIt = (date: string) => theirs.filter((p) => p.from < date).at(-1);
  const queue = (made: Program) => {
    const was = programs;
    const one = beforeIt(made.from);
    const over = one ? weeksBetween(made.from, endOfProgram(one)) : 0;
    // It ends where one already waiting after it starts.
    const after = theirs.find((p) => p.from > made.from);
    const room = after ? weeksBetween(made.from, after.from) : weeksOf(made);
    setPrograms([
      ...programs.map((p) => (p.id === one?.id && over > 0 ? lasting(p, weeksOf(p) - over) : p)),
      weeksOf(made) > room ? lasting(made, room) : made,
    ]);
    setNext(null);
    toast.success(`${made.name} starts ${dateLine(made.from)}`, {
      action: { label: "Undo", onClick: () => setPrograms(was) },
    });
  };

  return (
    <SideDock className="h-full" pageClassName="flex h-full flex-col gap-3 px-6 pt-3 max-md:px-4">
      <h1 className="shrink-0 text-xl font-bold max-md:text-lg">Class programs</h1>
      <Plan
        gym={gym}
        from={FIRST_WEEK}
        weeks={innerWidth < 768 ? 13 : 26}
        current={next?.cls ?? open ?? ""}
        next="Next program"
        onWeek={() => outside("The calendar")}
        onStream={() => outside("A stream")}
        onClass={(id) => setOpen(id)}
        onAddStream={() => outside("Adding a stream")}
        onAddClass={() => outside("Adding a class")}
        onStart={(id, monday) => {
          toast.dismiss();
          setNext({ cls: id, from: monday });
        }}
        onLength={(_, id, weeks) =>
          setPrograms(programs.map((p) => (p.id === id ? lasting(p, weeks) : p)))
        }
      />
      {cls ? (
        <DockPanel
          key={cls.id}
          title={
            <span className="flex items-center gap-2">
              <ClassIcon look={lookOf(gym, cls)} />
              {cls.name}
            </span>
          }
          line={whenOf(timesIn(gym, cls.id, TODAY))}
          // On a phone the panel is a sheet, and the form opening over it is not the sheet closing.
          onClose={() => (adding ? null : setOpen(null))}
        >
          <section className="flex flex-col gap-3">
            <h3 className="text-sm font-semibold">Program</h3>
            {mine.map((p) => {
              const week = weeksBetween(p.from, mondayOf(TODAY)) + 1;
              return (
                <div
                  key={p.id}
                  className={cn(
                    "flex flex-col gap-3 rounded-md border p-3",
                    p === now && "border-foreground",
                  )}
                >
                  <div className="flex flex-col">
                    <span className="text-sm text-muted-foreground">
                      {p === now
                        ? `Now, week ${week} of ${weeksOf(p)}`
                        : `${p === mine.find((x) => x.from > TODAY) ? "Next, starts" : "Starts"} ${dateLine(p.from)}`}
                    </span>
                    <span className="text-base font-semibold">{p.name}</span>
                    <span className="text-sm text-muted-foreground">
                      {p === now
                        ? `Ends ${dateLine(addDays(endOfProgram(p), -1))}`
                        : weeksLine(weeksOf(p))}
                    </span>
                  </div>
                  <Button
                    variant={p === now ? "default" : "outline"}
                    className="self-start"
                    aria-label={`Edit ${p.name}`}
                    onClick={() => write(p.id)}
                  >
                    Edit program
                  </Button>
                </div>
              );
            })}
            <Button variant="outline" className="self-start" onClick={startAdding}>
              <PlusIcon />
              {mine.length ? "Add next program" : "Add program"}
            </Button>
          </section>
        </DockPanel>
      ) : null}
      {next && nextFor ? (
        <ProgramPalette
          cls={nextFor.id}
          schedule={scheduleOfClass(nextFor)}
          sources={sourcesOf(programs)}
          starts={next.from}
          problem={(date) => {
            const same = theirs.find((p) => p.from === date);
            if (same)
              return { words: `${same.name} starts then. Choose another date.`, stops: true };
            const one = beforeIt(date);
            const over = one ? weeksBetween(date, endOfProgram(one)) : 0;
            return one && over > 0
              ? {
                  words: `${one.name} will end ${dateLine(addDays(date, -1))}, ${weeksLine(over)} early`,
                  stops: false,
                }
              : null;
          }}
          onAdd={queue}
          onClose={() => setNext(null)}
        />
      ) : null}
      {adding && cls ? (
        <Dialog open onOpenChange={(o) => (o ? null : setAdding(null))}>
          <DialogContent className="sm:max-w-md">
            <form
              className="contents"
              onSubmit={(e) => {
                e.preventDefault();
                if (adding.name.trim() && !clash) add();
              }}
            >
              <DialogHeader>
                <DialogTitle>{mine.length ? "Next program" : "New program"}</DialogTitle>
                <DialogDescription>{cls.name}</DialogDescription>
              </DialogHeader>
              <Field className="grid gap-1.5">
                <FieldLabel htmlFor="program-name">Name</FieldLabel>
                <Input
                  id="program-name"
                  autoFocus
                  value={adding.name}
                  onChange={(e) => setAdding({ ...adding, name: e.target.value })}
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field className="grid gap-1.5">
                  <FieldLabel htmlFor="program-from">Starts</FieldLabel>
                  <Input
                    id="program-from"
                    type="date"
                    value={adding.from}
                    onChange={(e) =>
                      e.target.value && setAdding({ ...adding, from: e.target.value })
                    }
                  />
                </Field>
                <Field className="grid gap-1.5">
                  <FieldLabel htmlFor="program-weeks">Weeks</FieldLabel>
                  <Input
                    id="program-weeks"
                    type="number"
                    min={1}
                    value={adding.weeks}
                    onChange={(e) => setAdding({ ...adding, weeks: e.target.value })}
                  />
                </Field>
              </div>
              {clash ? (
                <p role="alert" className="text-sm text-destructive">
                  {mine.find((p) => p.from >= from)?.name} starts then or later. Choose a later
                  date.
                </p>
              ) : before ? (
                <p className="text-sm text-muted-foreground">
                  {early > 0
                    ? `${before.name} will end ${dateLine(addDays(from, -1))}, ${weeksLine(early)} early`
                    : early < 0
                      ? `No program for ${weeksLine(-early)} before it`
                      : `Follows ${before.name}, which ends ${dateLine(addDays(from, -1))}`}
                </p>
              ) : null}
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setAdding(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={!adding.name.trim() || clash}>
                  Add program
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      ) : null}
    </SideDock>
  );
}
