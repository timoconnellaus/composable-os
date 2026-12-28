// The box an exercise is added from, where the exercise will go: type a few letters, pick one. On a
// phone it is a drawer that goes once one is picked. Elsewhere it stays open for the next, Escape goes on to the sets of the first one added; a press elsewhere closes it.
import { Input } from "@composable-os/ui/components/input";
import { Popover, PopoverAnchor, PopoverContent } from "@composable-os/ui/components/popover";
import { Sheet, SheetContent, SheetTitle } from "@composable-os/ui/components/sheet";
import { cn } from "@composable-os/ui/lib/utils";
import { LibraryIcon, PlusIcon, SearchIcon } from "lucide-react";
import { type KeyboardEvent, useContext, useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { GLIDE } from "./glide.ts";
import {
  byName,
  fromLibrary,
  isNamed,
  LibraryContext,
  type LibraryItem,
  newItem,
  search,
} from "./library.ts";
import { PlaceContext, PlaceMark } from "./library-place.tsx";
import { type ExerciseType, type ProgramExercise, TYPES } from "./model.ts";
import { ClinicianMark } from "./notes.tsx";
import { onPhone } from "./phone.ts";
import { Steps } from "./steps.tsx";

/** How long the drawer takes to go (phone.css). */
const DOWN = 200; // ms

/** Opens an exercise's card and goes to its first number. */
export function openCard(key: string) {
  const card = document.querySelector(`[data-exercise="${key}"]`);
  const button = card?.querySelector<HTMLElement>("[data-opens-card][aria-expanded]");
  if (button?.ariaExpanded === "false") flushSync(() => button.click());
  (card?.querySelector<HTMLElement>("input[data-field]") ?? button)?.focus();
}

interface AddBoxProps {
  label: string;
  /** The type of one that is new to the library. */
  newType?: ExerciseType;
  /** Whether a whole progression can go here. */
  progressions?: boolean;
  onAdd: (exercise: ProgramExercise) => void;
  onClose: () => void;
  /** On to the sets of the first one that was added. */
  onSets?: (key: string) => void;
  className?: string;
}

/** While the library is open, only a mark: what is pressed there goes in here. */
export function AddBox({
  newType = "weight-reps",
  progressions = false,
  onSets = openCard,
  className,
  ...props
}: AddBoxProps) {
  const { browsing } = useContext(PlaceContext);
  const place = { ...props, newType, progressions, onSets };
  return browsing ? (
    <PlaceMark place={place} className={className} />
  ) : (
    <SearchBox {...place} className={className} />
  );
}

function SearchBox({
  label,
  newType,
  progressions,
  onAdd,
  onClose,
  onSets,
  className,
}: Required<Omit<AddBoxProps, "className">> & { className: string | undefined }) {
  const { library, onCreate } = useContext(LibraryContext);
  const { onBrowse } = useContext(PlaceContext);
  const [typed, setTyped] = useState("");
  const [lit, setLit] = useState({ row: -1, type: 0 });
  const [phone] = useState(onPhone);
  const [open, setOpen] = useState(true);
  const id = useId();
  const first = useRef<string>(undefined);
  const pressing = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  /** The menu it was opened from, still on its way out. */
  const [menu] = useState(() => document.querySelector("[role=menu]"));

  const { name } = newItem(typed, newType);
  // A drawer has the room to show them all before anything is typed.
  const matches = phone && !name ? library.toSorted(byName) : search(library, typed);
  const found = matches.filter((x) => progressions || !x.progression);
  const created: LibraryItem | undefined =
    name && !found.some((x) => !x.progression && isNamed(x, name))
      ? newItem(typed, newType)
      : undefined;
  const rows = created ? [...found, created] : found;
  // After the rows, the whole library. With nothing typed it is all there is, and the keys start before it.
  const optionId = (row: number, type: number) => `${id}-${row}-${type}`;

  useEffect(() => {
    const down = () => {
      pressing.current = true;
    };
    const up = () => {
      pressing.current = false;
    };
    addEventListener("pointerdown", down, true);
    addEventListener("pointerup", up, true);
    return () => {
      removeEventListener("pointerdown", down, true);
      removeEventListener("pointerup", up, true);
    };
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the one the keys are on is what changes
  useEffect(() => {
    document.getElementById(optionId(lit.row, lit.type))?.scrollIntoView({ block: "nearest" });
  }, [lit]);

  const type = (text: string) => {
    setTyped(text);
    setLit({ row: text.trim() ? 0 : -1, type: 0 });
  };
  /** The drawer slides away first. */
  const shut = () => {
    setOpen(false);
    setTimeout(onClose, DOWN);
  };
  const add = (item: LibraryItem | undefined, at = 0) => {
    if (!item) return;
    if (item === created) onCreate(item);
    const exercise = fromLibrary(item, item.types[at] ?? item.types[0]);
    first.current ??= exercise.key;
    onAdd(exercise);
    if (phone) {
      shut();
      // Where it went, once it is there.
      setTimeout(
        () =>
          document
            .querySelector(`[data-exercise="${exercise.key}"]`)
            ?.scrollIntoView({ block: "nearest", behavior: "smooth" }),
        DOWN + GLIDE,
      );
      return;
    }
    type("");
    input.current?.focus();
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const types = rows[lit.row]?.types.length ?? 0;
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    const { selectionStart, value } = e.currentTarget;
    if (e.key === "Enter") lit.row === rows.length ? onBrowse(typed) : add(rows[lit.row], lit.type);
    else if (e.key === "Escape") {
      if (typed) type("");
      else {
        const place = e.currentTarget.closest("[data-row]");
        flushSync(onClose);
        if (first.current) onSets(first.current);
        // Back to the button that the box took the place of.
        else place?.querySelector<HTMLElement>("[data-adds], button")?.focus();
      }
    } else if (step) {
      const count = rows.length + 1;
      setLit({ row: (Math.max(lit.row, step < 0 ? 0 : -1) + step + count) % count, type: 0 });
    }
    // Past the end of what was typed, the arrows go along the types.
    else if (e.key === "ArrowRight" && selectionStart === value.length && lit.type < types - 1)
      setLit({ ...lit, type: lit.type + 1 });
    else if (e.key === "ArrowLeft" && lit.type > 0) setLit({ ...lit, type: lit.type - 1 });
    else return;
    e.preventDefault();
    e.stopPropagation();
  };

  const field = (
    <>
      <SearchIcon
        aria-hidden
        className="pointer-events-none absolute top-2 left-2.5 size-4 text-muted-foreground phone:top-3.5 pointer-coarse:top-3.5"
      />
      <Input
        ref={input}
        autoFocus
        data-add-box=""
        role="combobox"
        aria-label={label}
        aria-expanded
        aria-controls={id}
        aria-autocomplete="list"
        aria-activedescendant={lit.row >= 0 ? optionId(lit.row, lit.type) : undefined}
        autoComplete="off"
        placeholder={phone ? "Search" : label}
        value={typed}
        onChange={(e) => type(e.target.value)}
        onKeyDown={onKeyDown}
        onBlur={(e) => {
          if (phone) return;
          // The menu it was opened from holds on to the keys until it has gone, and another window isn't a press elsewhere.
          const to = e.relatedTarget;
          if (menu?.contains(to) || document.activeElement === e.target) return;
          // It goes once the press is over, so what is pressed doesn't move from under it.
          if (pressing.current)
            addEventListener("pointerup", () => setTimeout(onClose), { once: true });
          else onClose();
        }}
        className="h-8 bg-card pl-8 phone:h-11 pointer-coarse:h-11"
      />
    </>
  );
  const list = (
    <>
      {rows.map((item, row) => (
        <Row
          key={`${item.name} ${item === created ? "new" : item.progression ? "levels" : ""}`}
          item={item}
          isNew={item === created}
          lit={row === lit.row ? lit.type : undefined}
          optionId={(type) => optionId(row, type)}
          onLit={(type) => setLit({ row, type })}
          onPick={(type) => add(item, type)}
        />
      ))}
    </>
  );
  const browse = (
    <>
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: the keys are the box's */}
      {/* biome-ignore lint/a11y/useFocusableInteractive: the keys stay in the box */}
      <div
        role="option"
        id={optionId(rows.length, 0)}
        aria-selected={lit.row === rows.length}
        className={cn(
          ROW,
          "not-first:mt-1 not-first:rounded-t-none not-first:border-t not-first:border-border",
          lit.row === rows.length && "bg-accent text-accent-foreground",
        )}
        onMouseMove={() => lit.row !== rows.length && setLit({ row: rows.length, type: 0 })}
        onClick={() => onBrowse(typed)}
      >
        <LibraryIcon aria-hidden className="size-4 text-muted-foreground" />
        Browse the library
      </div>
    </>
  );
  if (phone)
    return (
      <Sheet open={open} onOpenChange={(to) => !to && shut()}>
        <SheetContent
          side="bottom"
          data-drawer=""
          aria-describedby={undefined}
          className="top-12 gap-3 rounded-t-2xl border-0 pt-4"
        >
          <SheetTitle className="px-4 text-lg">{label}</SheetTitle>
          <div className="relative mx-4">{field}</div>
          <div
            id={id}
            role="listbox"
            aria-label={label}
            className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain border-t border-border p-2"
          >
            {list}
          </div>
          <div role="listbox" aria-label="More" className="-mt-3 border-t border-border p-2">
            {browse}
          </div>
        </SheetContent>
      </Sheet>
    );
  return (
    <Popover open>
      <PopoverAnchor asChild>
        <div className={cn("relative z-10 w-full max-w-md", className)}>{field}</div>
      </PopoverAnchor>
      <PopoverContent
        id={id}
        role="listbox"
        aria-label={label}
        align="start"
        sideOffset={4}
        className="flex max-h-80 w-md max-w-[calc(100vw-2rem)] flex-col gap-0 overflow-y-auto p-1 text-sm"
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
        // The keys stay in the box.
        onMouseDown={(e) => e.preventDefault()}
      >
        {list}
        {browse}
      </PopoverContent>
    </Popover>
  );
}

const ROW =
  "flex min-h-9 shrink-0 cursor-pointer items-center gap-2 rounded-md px-2 phone:min-h-12 pointer-coarse:min-h-11";

function Row({
  item,
  isNew,
  lit,
  optionId,
  onLit,
  onPick,
}: {
  item: LibraryItem;
  isNew: boolean;
  /** Which of its types the keys are on. */
  lit: number | undefined;
  optionId: (type: number) => string;
  onLit: (type: number) => void;
  onPick: (type: number) => void;
}) {
  const { name, types, progression, clinicianNotes } = item;
  const levels = progression?.levels?.length;
  const several = types.length > 1;
  const about = levels ? `progression, ${levels} levels` : TYPES[types[0]].name;
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the keys are the box's
    // biome-ignore lint/a11y/noStaticElementInteractions: a press beside the types is one on the first
    <div
      {...(several
        ? { role: "group", "aria-label": name }
        : {
            role: "option",
            id: optionId(0),
            "aria-label": isNew ? `Create ${name}` : `${name}, ${about}`,
            "aria-selected": lit !== undefined,
          })}
      className={cn(
        ROW,
        lit !== undefined && "bg-accent text-accent-foreground",
        isNew &&
          "not-first:mt-1 not-first:border-t not-first:border-border not-first:rounded-t-none",
      )}
      onMouseMove={() => lit === undefined && onLit(0)}
      onClick={() => onPick(0)}
    >
      {isNew ? <PlusIcon aria-hidden className="size-4 text-muted-foreground" /> : null}
      <span className="min-w-0 truncate font-medium">{isNew ? `Create “${name}”` : name}</span>
      {clinicianNotes ? <ClinicianMark notes={clinicianNotes} /> : null}
      <span className="ml-auto flex shrink-0 items-center gap-1 text-muted-foreground">
        {levels ? (
          <>
            <Steps of={levels} at={levels} />
            {levels} levels
          </>
        ) : several ? (
          types.map((type, i) => (
            // biome-ignore lint/a11y/useKeyWithClickEvents: the keys are the box's
            // biome-ignore lint/a11y/useFocusableInteractive: the keys stay in the box
            <span
              key={type}
              id={optionId(i)}
              role="option"
              aria-label={`${name}, ${TYPES[type].name}`}
              aria-selected={lit === i}
              className={cn(
                "rounded-md border border-border bg-card px-2 py-0.5",
                lit === i && "border-foreground bg-foreground text-background",
              )}
              onMouseMove={(e) => {
                e.stopPropagation();
                if (lit !== i) onLit(i);
              }}
              onClick={(e) => {
                e.stopPropagation();
                onPick(i);
              }}
            >
              {TYPES[type].name}
            </span>
          ))
        ) : isNew ? null : (
          TYPES[types[0]].name
        )}
      </span>
    </div>
  );
}
