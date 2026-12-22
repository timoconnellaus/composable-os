// What can be added to a session: the library, exercises, and the sessions of other programs.
import { CalendarDaysIcon, DumbbellIcon, LibraryIcon, PlusIcon } from "lucide-react";
import { listed } from "../model.ts";
import { EXERCISES, linesOf, type Part, type Saved, type Source } from "./model.ts";
import { PaletteBox, type Result } from "./palette-box.tsx";

/** Something that can be added, and the blocks it would put in the session. A session of another
 *  program says whose it is. */
export interface Found extends Result {
  parts: Part[];
}

const LIBRARY = { icon: LibraryIcon, kind: "Library" };
const EXERCISE = { icon: DumbbellIcon, kind: "Exercise" };
const SESSION = { icon: CalendarDaysIcon, kind: "Session" };
const BLANK = { icon: PlusIcon, kind: "New" };

const exercisesOf = (parts: Part[]) => parts.flatMap((p) => p.exercises.map((e) => e.name));

function everything(library: Saved[], sources: Source[]): Found[] {
  return [
    ...library.map(
      (s): Found => ({
        id: s.id,
        ...LIBRARY,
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
              ...SESSION,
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
        ...EXERCISE,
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
  if (!q) return all.filter((f) => f.kind !== EXERCISE.kind);
  const rank = (f: Found) => {
    const name = f.name.toLowerCase();
    if (name.startsWith(q)) return 0;
    if (name.includes(q) || (f.kind === SESSION.kind && f.about.toLowerCase().includes(q)))
      return 1;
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
  const typed = query.trim();
  return (
    <PaletteBox
      label="Add"
      placeholder="Blocks, exercises and sessions"
      query={query}
      onQuery={onQuery}
      results={matching(everything(library, sources), typed.toLowerCase())}
      typed={
        typed
          ? {
              id: "+",
              name: typed,
              about: "",
              ...BLANK,
              parts: [{ id: "", name: typed, how: "", exercises: [] }],
            }
          : null
      }
      another
      onAdd={onAdd}
      onClose={onClose}
    />
  );
}
