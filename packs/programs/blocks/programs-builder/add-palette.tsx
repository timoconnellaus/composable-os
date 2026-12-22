// What can be added to a session, found as it is typed (stage 100): the library's blocks and
// sessions, the sessions written in programs (this program's other sessions first), and the bank's
// exercises, each with its icon. A session opens on its blocks, each added on its own. The last
// row, under a line, starts an empty block with the name typed.
//
// It is given a program only to ask what can be added to it; it does not know who the program is
// for, so a class's, one person's and an online program's builders can each open it.
import type { Block, FoundToAdd, ProgramsHooks } from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { CalendarDaysIcon, DumbbellIcon, LibraryIcon, PlusIcon, SquareIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { PaletteBox, type PaletteResult, type PaletteWords } from "./palette-box.tsx";

/** What the coach chose to add. */
export type ToAdd =
  | { kind: "blocks"; name: string; blocks: Block[] /** The library's own. */; library?: boolean }
  | { kind: "exercise"; name: string; exercise: NonNullable<FoundToAdd["exercise"]> }
  | { kind: "blank"; name: string };

interface Row extends PaletteResult {
  add: ToAdd;
  parts: Row[];
}

export const paletteWords = (): PaletteWords => ({
  add: t("gym.programs.palette.add"),
  addAnother: t("gym.programs.palette.addAnother"),
  addNamed: (name) => t("gym.programs.palette.addNamed", { name }),
  addAnotherNamed: (name) => t("gym.programs.palette.addAnotherNamed", { name }),
  showParts: (name) => t("gym.programs.palette.showBlocks", { name }),
  hideParts: (name) => t("gym.programs.palette.hideBlocks", { name }),
});

/** A found thing as a row of the box, a session with a row for each of its blocks. */
function rowOf(found: FoundToAdd, exerciseName: (id: string) => string): Row {
  if (found.type === "exercise" && found.exercise) {
    return {
      id: found.id,
      name: found.name,
      about: "",
      icon: DumbbellIcon,
      kind: t("gym.programs.palette.exercise"),
      add: { kind: "exercise", name: found.name, exercise: found.exercise },
      parts: [],
    };
  }
  const session = found.type === "session";
  return {
    id: found.id,
    name: found.name,
    about: found.about ?? "",
    icon: session ? CalendarDaysIcon : LibraryIcon,
    kind: session ? t("gym.programs.palette.session") : t("gym.programs.palette.libraryBlock"),
    add: {
      kind: "blocks",
      name: found.name,
      blocks: found.blocks,
      library: found.from === "library",
    },
    parts: session
      ? found.blocks.map((block, i) => {
          const first = block.items[0];
          const firstExercise =
            first?.kind === "all" ? exerciseName(first.exercises[0]?.exercise ?? "") : "";
          const name =
            block.name ||
            firstExercise ||
            t("gym.programs.palette.blockLetter", { letter: block.label });
          return {
            id: `${found.id}/${i}`,
            name,
            about: "",
            icon: SquareIcon,
            kind: t("gym.programs.palette.block"),
            add: {
              kind: "blocks" as const,
              name,
              blocks: [block],
              library: found.from === "library",
            },
            parts: [],
          };
        })
      : [],
  };
}

/** How long the typing has paused before what is typed is searched for. */
const SEARCH_PAUSE_MS = 200;

export function AddPalette({
  programs,
  programId,
  week,
  session,
  query,
  onQuery,
  exerciseName,
  onAdd,
  onClose,
}: {
  programs: Pick<ProgramsHooks, "useLibraryFind">;
  /** The program being written, and its open session (its written week and its number). */
  programId?: string;
  week?: number;
  session?: number;
  /** What is typed. */
  query: string;
  onQuery: (query: string) => void;
  exerciseName: (id: string) => string;
  /** `more` keeps the box open for another. */
  onAdd: (found: ToAdd, more: boolean) => void;
  onClose: () => void;
}) {
  const typed = query.trim();
  // One search for a word, not one for each letter: what is typed is asked for once the typing
  // has paused.
  const [asked, setAsked] = useState(typed);
  useEffect(() => {
    if (typed === asked) return;
    const timer = setTimeout(() => setAsked(typed), SEARCH_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [typed, asked]);
  const found = programs.useLibraryFind({
    query: asked,
    ...(programId ? { programId } : {}),
    ...(week ? { week } : {}),
    ...(session ? { session } : {}),
  });
  // What was found last stays while the next is asked for, so the list does not blink.
  const last = useRef<FoundToAdd[]>([]);
  if (found.results) last.current = found.results;
  // A search that failed found nothing: the rows of the search before are not offered for it.
  else if (found.error) last.current = [];
  const rows = last.current.map((f) => rowOf(f, exerciseName));
  const blank: Row | null = typed
    ? {
        id: "+",
        name: typed,
        about: "",
        icon: PlusIcon,
        kind: t("gym.programs.palette.newBlock"),
        add: { kind: "blank", name: typed },
        parts: [],
      }
    : null;
  // Enter pressed before the results for what is typed were in: it adds the best of them when
  // they are, never a row left from the search before.
  const pending = asked !== typed || (found.results === null && !found.error);
  const [early, setEarly] = useState<{ more: boolean } | null>(null);
  const act = useRef({ rows, blank, onAdd });
  act.current = { rows, blank, onAdd };
  useEffect(() => {
    if (pending || !early) return;
    setEarly(null);
    const first = act.current.rows[0] ?? act.current.blank;
    if (first) act.current.onAdd(first.add, early.more);
  }, [pending, early]);
  return (
    <PaletteBox<Row>
      label={t("gym.programs.palette.add")}
      placeholder={t("gym.programs.palette.placeholder")}
      words={paletteWords()}
      query={query}
      onQuery={(next) => {
        setEarly(null);
        onQuery(next);
      }}
      results={rows}
      partsOf={(row) => row.parts}
      typed={blank}
      another
      pending={pending}
      onEarlyEnter={(more) => setEarly({ more })}
      onAdd={(row, more) => onAdd(row.add, more)}
      onClose={onClose}
    />
  );
}
