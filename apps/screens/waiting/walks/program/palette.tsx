// One place to add anything to a session: a search box near the top with its results, the program
// still there under it. Enter or a result's plus adds it and closes the box; Shift+Enter or the
// button after it adds it and keeps the box for one more.
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@composable-os/ui/components/command";
import { TooltipProvider } from "@composable-os/ui/components/tooltip";
import { CalendarDaysIcon, DumbbellIcon, LibraryIcon, ListPlusIcon, PlusIcon } from "lucide-react";
import { useEffect, useRef } from "react";
import { listed } from "../model.ts";
import { EXERCISES, linesOf, type Part, type Saved, type Source } from "./model.ts";
import { ResultButton } from "./result-button.tsx";

/** Something that can be added, and the blocks it would put in the session. */
export interface Found {
  id: string;
  kind: "library" | "exercise" | "session" | "blank";
  name: string;
  /** What is in it, or for a session of another program, whose it is. */
  about: string;
  parts: Part[];
}

const ICONS = {
  library: { Icon: LibraryIcon, label: "Library" },
  exercise: { Icon: DumbbellIcon, label: "Exercise" },
  session: { Icon: CalendarDaysIcon, label: "Session" },
  blank: { Icon: PlusIcon, label: "Add" },
};

const exercisesOf = (parts: Part[]) => parts.flatMap((p) => p.exercises.map((e) => e.name));

function everything(library: Saved[], sources: Source[]): Found[] {
  return [
    ...library.map(
      (s): Found => ({
        id: s.id,
        kind: "library",
        name: s.name,
        about: listed(exercisesOf(s.parts)),
        parts: s.parts,
      }),
    ),
    ...sources.flatMap(({ program, schedule }) =>
      program.phases.flatMap((phase, i) =>
        schedule.sessions.flatMap((d): Found[] => {
          const parts = phase.sessions[d.key] ?? [];
          if (!parts.length) return [];
          const name = [program.name, ...(program.phases.length > 1 ? [phase.name] : []), d.name];
          return [
            {
              id: `${program.id}-${i}-${d.key}`,
              kind: "session",
              name: name.join(", "),
              about: schedule.name,
              parts,
            },
          ];
        }),
      ),
    ),
    ...EXERCISES.map(
      (name): Found => ({
        id: `exercise-${name}`,
        kind: "exercise",
        name,
        about: "",
        parts: [{ id: "", name: "", how: "", exercises: [{ id: "", name, sets: "" }] }],
      }),
    ),
  ];
}

/** What is typed, in the best order: a name that starts with it, a name or class with it, then a
 *  block or session with such an exercise in it. Nothing typed shows all but the exercises. */
function matching(all: Found[], q: string) {
  if (!q) return all.filter((f) => f.kind !== "exercise");
  const rank = (f: Found) => {
    const name = f.name.toLowerCase();
    if (name.startsWith(q)) return 0;
    if (name.includes(q) || (f.kind === "session" && f.about.toLowerCase().includes(q))) return 1;
    const inside = f.parts.flatMap((p) => [p.name, ...linesOf(p).map((e) => e.name)]);
    return [...inside, ...exercisesOf(f.parts)].some((x) => x.toLowerCase().includes(q)) ? 2 : 3;
  };
  return all
    .map((f) => ({ f, at: rank(f) }))
    .filter((x) => x.at < 3)
    .sort((a, b) => a.at - b.at)
    .map((x) => x.f);
}

export function Palette({
  library,
  sources,
  query,
  onQuery,
  onAdd,
  onClose,
}: {
  library: Saved[];
  /** Other programs, whose sessions can be added. */
  sources: Source[];
  /** What is typed. */
  query: string;
  onQuery: (query: string) => void;
  /** `more` keeps the box open for another. */
  onAdd: (found: Found, more: boolean) => void;
  onClose: () => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  // Other results start from their top, once the list has settled on its first row.
  // biome-ignore lint/correctness/useExhaustiveDependencies: what is typed is what changes them
  useEffect(() => {
    const top = requestAnimationFrame(() => list.current?.scrollTo({ top: 0 }));
    return () => cancelAnimationFrame(top);
  }, [query]);
  /** Whether Shift was down with the Enter that picks the row. */
  const more = useRef(false);
  const typed = query.trim();
  const results = matching(everything(library, sources), typed.toLowerCase());
  const row = (f: Found) => {
    const { Icon, label } = ICONS[f.kind];
    return (
      // The buttons sit on the row, not in it: an option has no controls of its own to a screen reader.
      <div key={f.id} className="relative">
        <CommandItem
          value={f.id}
          className="h-9 cursor-pointer pr-20 max-md:h-11 max-md:pr-24"
          onSelect={() => {
            onAdd(f, more.current);
            more.current = false;
          }}
        >
          <Icon role="img" aria-label={label} aria-hidden={false} />
          <span className="max-w-[70%] shrink-0 truncate font-medium">{f.name}</span>
          <span className="truncate text-muted-foreground">{f.about}</span>
        </CommandItem>
        <div className="absolute inset-y-0 right-1 flex items-center">
          <ResultButton
            icon={PlusIcon}
            says="Add"
            keys="↵"
            label={`Add ${f.name}`}
            onPress={() => onAdd(f, false)}
          />
          <ResultButton
            icon={ListPlusIcon}
            says="Add another"
            keys="⇧ ↵"
            label={`Add ${f.name}, then another`}
            onPress={() => onAdd(f, true)}
          />
        </div>
      </div>
    );
  };
  return (
    <TooltipProvider delayDuration={300}>
      <Command
        data-palette
        label="Add"
        shouldFilter={false}
        className="fixed inset-x-0 top-0 z-50 h-auto rounded-none border-b shadow-xl md:top-4 md:mx-auto md:max-w-xl md:rounded-lg md:border"
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
          more.current = e.key === "Enter" && e.shiftKey;
        }}
        // A press on a row or the box's edge keeps the cursor in the field.
        onMouseDown={(e) => {
          if (!(e.target instanceof HTMLInputElement)) e.preventDefault();
        }}
      >
        <CommandInput
          autoFocus
          placeholder="Blocks, exercises and sessions"
          value={query}
          onValueChange={onQuery}
        />
        <CommandList ref={list} className="max-h-[min(17rem,36dvh)]">
          {results.length ? <CommandGroup>{results.map(row)}</CommandGroup> : null}
          {results.length && typed ? <CommandSeparator alwaysRender /> : null}
          {typed ? (
            <CommandGroup>
              {row({
                id: "+",
                kind: "blank",
                name: typed,
                about: "",
                parts: [{ id: "", name: typed, how: "", exercises: [] }],
              })}
            </CommandGroup>
          ) : null}
        </CommandList>
      </Command>
    </TooltipProvider>
  );
}
