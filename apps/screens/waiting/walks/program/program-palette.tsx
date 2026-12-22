// The program a class does next, from the plan: one that is already written, or a new one with the
// name typed, and the date it starts.
import { Input } from "@composable-os/ui/components/input";
import { ClipboardListIcon, PlusIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { mondayOf, newId } from "../model.ts";
import {
  fresh,
  linesOf,
  type Phase,
  type Program,
  type Schedule,
  type Source,
  weeksOf,
} from "./model.ts";
import { PaletteBox, type Result } from "./palette-box.tsx";

/** How long a new one is, until its bar is pulled. */
const WEEKS = 8;
const weeks = (n: number) => `${n} ${n === 1 ? "week" : "weeks"}`;

interface Choice extends Result {
  phases: Phase[];
}

/** Its sessions on this class's days, in their order: the first of one is the first of the other. */
const onDays = (phases: Phase[], was: Schedule, now: Schedule): Phase[] =>
  phases.map((x) => ({
    ...x,
    sessions: Object.fromEntries(
      now.sessions.flatMap((d, i) => {
        const from = was.sessions[i];
        const parts = from ? x.sessions[from.key] : undefined;
        return parts ? [[d.key, fresh(parts)]] : [];
      }),
    ),
  }));

export function ProgramPalette({
  cls,
  schedule,
  sources,
  starts,
  problem,
  onAdd,
  onClose,
}: {
  cls: string;
  schedule: Schedule;
  sources: Source[];
  /** The Monday after the one before it ends. */
  starts: string;
  /** What a start on this date does to the others, and whether it can. */
  problem: (from: string) => { words: string; stops: boolean } | null;
  onAdd: (program: Program) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [from, setFrom] = useState(starts);
  const name = query.trim();
  const q = name.toLowerCase();
  const said = problem(from);
  const results = sources
    .map(
      (s): Choice => ({
        id: s.program.id,
        name: s.program.name,
        about: `${s.schedule.name}, ${weeks(weeksOf(s.program))}`,
        icon: ClipboardListIcon,
        kind: "Program",
        phases: onDays(s.program.phases, s.schedule, schedule),
      }),
    )
    .filter((c) =>
      [
        c.name,
        c.about,
        ...c.phases.flatMap((x) =>
          Object.values(x.sessions).flatMap((parts) =>
            parts.flatMap((p) => [p.name, ...linesOf(p).map((e) => e.name)]),
          ),
        ),
      ].some((x) => x.toLowerCase().includes(q)),
    )
    .sort(
      (a, b) => Number(b.name.toLowerCase().includes(q)) - Number(a.name.toLowerCase().includes(q)),
    );
  useEffect(() => {
    const away = (e: MouseEvent) => {
      if (!(e.target as Element).closest?.("[data-palette]")) onClose();
    };
    document.addEventListener("click", away, true);
    return () => document.removeEventListener("click", away, true);
  });
  return (
    <PaletteBox
      label="Next program"
      placeholder={`Next program for ${schedule.name}`}
      query={query}
      onQuery={setQuery}
      results={results}
      typed={
        name
          ? {
              id: "+",
              name,
              about: weeks(WEEKS),
              icon: PlusIcon,
              kind: "New",
              phases: [{ name: "Base", weeks: WEEKS, sessions: {} }],
            }
          : null
      }
      onAdd={(c) => {
        if (!said?.stops) onAdd({ id: newId(), cls, name: c.name, from, phases: c.phases });
      }}
      onClose={onClose}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-3 py-2 text-sm">
        <label htmlFor="next-starts">Starts</label>
        <Input
          id="next-starts"
          type="date"
          className="h-8 w-auto max-md:h-11"
          value={from}
          aria-invalid={said?.stops}
          // A program starts on a Monday: another day is the Monday of its week.
          onChange={(e) => e.target.value && setFrom(mondayOf(e.target.value))}
          // The arrows are the date's here, not the list's.
          onKeyDown={(e) => {
            if (e.key !== "Escape" && e.key !== "Enter") e.stopPropagation();
          }}
        />
        {said ? (
          <span
            role={said.stops ? "alert" : undefined}
            className={said.stops ? "text-destructive" : "text-muted-foreground"}
          >
            {said.words}
          </span>
        ) : null}
      </div>
    </PaletteBox>
  );
}
