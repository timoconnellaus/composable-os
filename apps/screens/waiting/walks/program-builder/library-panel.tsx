// The gym's whole library, beside the workout or in a drawer on a phone: search it, narrow it, and
// press or drag what goes in.
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@composable-os/ui/components/dropdown-menu";
import { Input } from "@composable-os/ui/components/input";
import { Sheet, SheetContent, SheetTitle } from "@composable-os/ui/components/sheet";
import { Tabs, TabsList, TabsTrigger } from "@composable-os/ui/components/tabs";
import { cn } from "@composable-os/ui/lib/utils";
import {
  CheckIcon,
  ChevronDownIcon,
  DumbbellIcon,
  PlayIcon,
  PlusIcon,
  SearchIcon,
  XIcon,
} from "lucide-react";
import { type PointerEvent, useContext, useEffect, useRef, useState } from "react";
import { countId } from "./blocks.ts";
import { InMark } from "./in-mark.tsx";
import {
  byName,
  cueOf,
  FILTERS,
  fromLibrary,
  hasWords,
  isNamed,
  LibraryContext,
  type LibraryItem,
  narrowed,
  newItem,
  type Picked,
  search,
  swapsOf,
} from "./library.ts";
import type { LibraryPlace } from "./library-place.tsx";
import { type ExerciseType, type ProgramExercise, TYPES } from "./model.ts";
import { ClinicianMark } from "./notes.tsx";
import { DOWN, onPhone } from "./phone.ts";
import { type Saved, wordsIn } from "./saved.ts";
import { SavedList } from "./saved-list.tsx";
import { Steps } from "./steps.tsx";

export type LibraryTab = "exercises" | "blocks" | "workouts";
const TABS: { id: LibraryTab; name: string; hint: string }[] = [
  {
    id: "exercises",
    name: "Exercises",
    hint: "Press Add exercise in a block to say where the next one goes, or drag one in.",
  },
  {
    id: "blocks",
    name: "Blocks",
    hint: "Press Add block in a workout to say where the next one goes, or drag one in.",
  },
  {
    id: "workouts",
    name: "Workouts",
    hint: "Press Add workout to say where the next one goes, or drag one in.",
  },
];

const NONE: Picked = { areas: [], equipment: [], movements: [] };
const idOf = (x: LibraryItem) => `${x.name}${x.progression ? " levels" : ""}`;

export function LibraryPanel({
  start,
  tab,
  onTab,
  place,
  savedPlace,
  counts,
  savedCount,
  onSaved,
  where,
  onDrag,
  onDragSaved,
  onClose,
}: {
  /** What was being searched for already. */
  start: string;
  tab: LibraryTab;
  onTab: (tab: LibraryTab) => void;
  /** Where the next exercise goes. None until somebody says. */
  place: LibraryPlace | undefined;
  /** Whether a saved block or workout has a place to go. */
  savedPlace: boolean;
  /** What is in that workout already. */
  counts: Map<string, number>;
  savedCount: (name: string) => number;
  onSaved: (saved: Saved) => void;
  /** That place in words, for when it can't be seen. */
  where: string;
  onDrag: (e: PointerEvent<HTMLElement>, exercise: ProgramExercise) => void;
  onDragSaved: (e: PointerEvent<HTMLElement>, saved: Saved) => void;
  /** With Escape, on to the sets of what was added. */
  onClose: (toSets: boolean) => void;
}) {
  const { library, onCreate, saved } = useContext(LibraryContext);
  // Each tab keeps its own search.
  const [searches, setSearches] = useState({ exercises: start, blocks: "", workouts: "" });
  const typed = searches[tab];
  const setTyped = (text: string) => setSearches((now) => ({ ...now, [tab]: text }));
  const [picked, setPicked] = useState(NONE);
  const [opened, setOpened] = useState<string>();
  const [added, setAdded] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  /** On a phone the workout is behind it, so it says what went in. */
  const [said, setSaid] = useState<{ name: string }>();
  useEffect(() => {
    const wait = said && setTimeout(() => setSaid(undefined), 1800);
    return () => clearTimeout(wait);
  }, [said]);
  const saySo = (name: string) => {
    setAdded((n) => n + 1);
    setSaid({ name });
  };
  const [phone] = useState(onPhone);
  const [open, setOpen] = useState(true);
  /** The drawer slides away first. */
  const shut = () => {
    setOpen(false);
    setTimeout(() => onClose(false), DOWN);
  };
  const placed = tab === "exercises" ? !!place : savedPlace;
  const kind = tab === "blocks" ? "block" : "workout";
  const foundSaved = saved
    .filter((x) => x.kind === kind && hasWords(wordsIn(x), typed))
    .sort((a, b) => a.name.localeCompare(b.name));

  const fits = library.filter((x) => !place || place.progressions || !x.progression);
  const kept = narrowed(fits, picked);
  const found = typed.trim() ? search(kept, typed) : kept.toSorted(byName);
  const tags = FILTERS.flatMap(({ of }) => picked[of].map((tag) => ({ of, tag })));
  const toggle = (of: keyof Picked, tag: string) =>
    setPicked((now) => ({
      ...now,
      [of]: now[of].includes(tag) ? now[of].filter((t) => t !== tag) : [...now[of], tag],
    }));
  const created =
    typed.trim() && !library.some((x) => !x.progression && isNamed(x, typed))
      ? newItem(typed, place?.newType ?? "weight-reps")
      : undefined;
  const add = (item: LibraryItem, type: ExerciseType = item.types[0]) => {
    if (!place) return;
    place.onAdd(fromLibrary(item, type));
    saySo(item.name);
  };

  const title = tab === "exercises" ? (place?.label ?? "Add exercise") : `Saved ${tab}`;
  const inside = (
    <>
      <header className="flex flex-col gap-3 border-b border-border p-4">
        {phone ? (
          <div className="flex min-h-9 items-center justify-between gap-3">
            <div className="min-w-0">
              <SheetTitle className="truncate text-lg">{title}</SheetTitle>
              <p aria-live="polite" className="min-h-5 truncate text-sm text-muted-foreground">
                {[where === title ? "" : where, added > 0 ? `${added} added` : ""]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            <Button onClick={shut}>Done</Button>
          </div>
        ) : (
          <>
            <div className="flex min-h-9 items-center justify-between">
              <h2 className="text-lg font-semibold">Library</h2>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Close the library"
                title="Close"
                className="-mr-2"
                onClick={() => onClose(false)}
              >
                <XIcon aria-hidden />
              </Button>
            </div>
            <Tabs value={tab} onValueChange={(v) => onTab(TABS.find((t) => t.id === v)?.id ?? tab)}>
              <TabsList className="w-full">
                {TABS.map(({ id, name }) => (
                  <TabsTrigger key={id} value={id}>
                    {name}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </>
        )}
        <div className="relative">
          <SearchIcon
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            autoFocus
            aria-label="Search the library"
            placeholder="Search"
            autoComplete="off"
            value={typed}
            onChange={(e) => {
              setTyped(e.target.value);
              list.current?.scrollTo({ top: 0 });
            }}
            className="pl-8 phone:h-11"
          />
        </div>
        {tab === "exercises" ? (
          <div className="flex flex-wrap gap-1.5 phone:-mx-4 phone:flex-nowrap phone:overflow-x-auto phone:px-4">
            {FILTERS.map(({ of, name }) => (
              <DropdownMenu key={of}>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="gap-1 has-[>svg]:px-2.5">
                    {name}
                    <ChevronDownIcon aria-hidden />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="max-h-80">
                  {[...new Set(library.flatMap((x) => x[of]))].sort().map((tag) => (
                    <DropdownMenuCheckboxItem
                      key={tag}
                      checked={picked[of].includes(tag)}
                      // It stays open, to pick several.
                      onSelect={(e) => e.preventDefault()}
                      onCheckedChange={() => toggle(of, tag)}
                    >
                      {tag}
                    </DropdownMenuCheckboxItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            ))}
          </div>
        ) : null}
        {tab === "exercises" && tags.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {tags.map(({ of, tag }) => (
              <Badge key={`${of} ${tag}`} variant="secondary" asChild>
                <button
                  type="button"
                  aria-label={`Remove ${tag}`}
                  className="cursor-pointer pointer-coarse:min-h-9"
                  onClick={() => toggle(of, tag)}
                >
                  {tag}
                  <XIcon aria-hidden />
                </button>
              </Badge>
            ))}
            <Button variant="ghost" size="sm" className="h-7" onClick={() => setPicked(NONE)}>
              Clear
            </Button>
          </div>
        ) : null}
      </header>
      {placed ? null : (
        <p className="border-b border-border bg-muted px-4 py-2 text-sm">
          {TABS.find((t) => t.id === tab)?.hint}
        </p>
      )}
      {tab === "exercises" ? (
        <ul ref={list} aria-label="Exercises" className="min-h-0 flex-1 overflow-y-auto pb-4">
          {found.map((item) => (
            <Row
              key={idOf(item)}
              item={item}
              count={phone ? counts.get(countId(item.name, !!item.progression)) : 0}
              disabled={!place}
              open={opened === idOf(item)}
              onOpen={(open) => setOpened(open ? idOf(item) : undefined)}
              onAdd={(type) => add(item, type)}
              onDrag={onDrag}
              swaps={
                item.progression
                  ? []
                  : swapsOf(item.name).flatMap(({ name, how }) => {
                      const other = library.find((x) => x.name === name && !x.progression);
                      return other ? [{ item: other, how }] : [];
                    })
              }
              onSwap={(other) => add(other)}
            />
          ))}
          {found.length === 0 ? (
            <li className="px-4 py-6 text-center text-sm text-muted-foreground">
              No exercises match
            </li>
          ) : null}
          {created ? (
            <li className="px-2 pt-2">
              <Button
                variant="ghost"
                className="w-full justify-start"
                disabled={!place}
                onClick={() => {
                  onCreate(created);
                  add(created);
                  setTyped("");
                }}
              >
                <PlusIcon aria-hidden />
                Create “{created.name}”
              </Button>
            </li>
          ) : null}
        </ul>
      ) : (
        <SavedList
          key={kind}
          kind={kind}
          found={foundSaved}
          searching={!!typed.trim()}
          disabled={!savedPlace}
          countOf={(one) => (phone ? savedCount(one.name) : 0)}
          onAdd={(one) => {
            onSaved(one);
            saySo(one.name);
          }}
          onDrag={onDragSaved}
        />
      )}
      {said ? (
        <p
          aria-hidden
          data-said=""
          className="pointer-events-none absolute inset-x-4 bottom-6 z-20 mx-auto hidden w-fit max-w-full items-center gap-2 rounded-full bg-foreground px-4 py-2.5 text-sm font-medium text-background shadow-lg transition-[opacity,translate] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] starting:translate-y-2 starting:opacity-0 motion-reduce:starting:translate-y-0 phone:flex"
        >
          <CheckIcon aria-hidden className="size-4 shrink-0" />
          <span className="truncate">{said.name} added</span>
        </p>
      ) : null}
    </>
  );
  if (phone)
    return (
      <Sheet open={open} onOpenChange={(to) => !to && shut()}>
        <SheetContent
          side="bottom"
          data-drawer=""
          showCloseButton={false}
          aria-describedby={undefined}
          className="top-12 gap-0 overflow-hidden rounded-t-2xl border-0"
        >
          {inside}
        </SheetContent>
      </Sheet>
    );
  return (
    <aside
      aria-label="Library"
      className="flex w-96 shrink-0 flex-col border-l border-border bg-background"
      onKeyDown={(e) => {
        // A menu in it closes by itself.
        if (e.key === "Escape" && e.currentTarget.contains(e.target as Node)) onClose(true);
      }}
    >
      {inside}
    </aside>
  );
}

function Row({
  item,
  count,
  disabled,
  open,
  onOpen,
  onAdd,
  onDrag,
  swaps,
  onSwap,
}: {
  item: LibraryItem;
  /** How many times it is in the workout. */
  count: number | undefined;
  /** There is no place for it yet, though it can be dragged to one. */
  disabled: boolean;
  open: boolean;
  onOpen: (open: boolean) => void;
  onAdd: (type?: ExerciseType) => void;
  onDrag: (e: PointerEvent<HTMLElement>, exercise: ProgramExercise) => void;
  swaps: { item: LibraryItem; how: string }[];
  onSwap: (item: LibraryItem) => void;
}) {
  const { name, types, areas, equipment, progression, clinicianNotes } = item;
  const levels = progression?.levels;
  const cue = cueOf(item);
  return (
    <li className="border-b border-border">
      <div
        className={cn(
          "group/item relative flex items-start gap-3 px-4 py-3 phone:py-2 select-none pointer-fine:cursor-grab",
          !disabled && "hover:bg-accent",
        )}
        onPointerDown={(e) => onDrag(e, fromLibrary(item, types[0]))}
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-foreground text-primary">
          <DumbbellIcon
            aria-hidden
            className={cn("size-5", !disabled && "pointer-fine:group-hover/item:hidden")}
          />
          {disabled ? null : (
            <PlusIcon aria-hidden className="hidden size-5 pointer-fine:group-hover/item:block" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <button
              type="button"
              data-opens-card=""
              aria-label={`Add ${name}${levels ? ", progression" : ""}`}
              disabled={disabled}
              className="cursor-[inherit] text-left font-semibold outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
              onClick={() => onAdd()}
            >
              {name}
            </button>
            {clinicianNotes ? <ClinicianMark notes={clinicianNotes} /> : null}
          </span>
          <p className="text-sm text-muted-foreground">
            {[areas, equipment].flatMap((x) => (x.length > 0 ? x.join(", ") : [])).join(" · ")}
          </p>
          {levels ? (
            <p className="mt-1 flex items-center gap-1.5 text-sm">
              <Steps of={levels.length} at={levels.length} />
              {levels.length} levels
            </p>
          ) : types.length > 1 ? (
            <span className="mt-1.5 flex flex-wrap gap-1.5">
              {types.map((type) => (
                <Button
                  key={type}
                  variant="outline"
                  size="sm"
                  disabled={disabled}
                  aria-label={`Add ${name}, ${TYPES[type].name}`}
                  className="relative z-10 h-7 px-2 font-normal pointer-coarse:h-9"
                  onClick={() => onAdd(type)}
                >
                  {TYPES[type].name}
                </Button>
              ))}
            </span>
          ) : (
            // On a phone the list is shorter without it. The card says it once it is in.
            <p className="text-sm text-muted-foreground phone:hidden">{TYPES[types[0]].name}</p>
          )}
        </div>
        <InMark count={count} />
        <Button
          variant="ghost"
          size="icon"
          aria-expanded={open}
          aria-label={`About ${name}${levels ? ", progression" : ""}`}
          title="About"
          className="relative z-10 -mr-2 text-muted-foreground"
          onClick={() => onOpen(!open)}
        >
          <ChevronDownIcon
            aria-hidden
            className={cn("transition-transform", open && "rotate-180")}
          />
        </Button>
      </div>
      {open ? (
        <div className="flex flex-col gap-3 px-4 pb-4 text-sm">
          <div
            role="img"
            aria-label={`Video of ${name}`}
            className="grid aspect-video place-items-center rounded-lg bg-muted"
          >
            <span className="grid size-12 place-items-center rounded-full bg-foreground text-background">
              <PlayIcon aria-hidden className="size-5" />
            </span>
          </div>
          {cue ? <p>{cue}</p> : null}
          {clinicianNotes?.map((note) => (
            <p key={note.text} className="rounded-lg bg-kind-amber/15 px-3 py-2">
              {note.text} <span className="text-muted-foreground">{note.by}</span>
            </p>
          ))}
          {levels ? (
            <ol className="flex flex-col gap-1">
              {levels.map((level, i) => (
                <li key={level.key} className="flex gap-3">
                  <span className="w-4 text-right text-muted-foreground tabular-nums">{i + 1}</span>
                  {level.name}
                </li>
              ))}
            </ol>
          ) : null}
          {swaps.length > 0 ? (
            <div>
              <h3 className="font-semibold">Alternatives</h3>
              <ul>
                {swaps.map(({ item: other, how }) => (
                  <li key={other.name} className="flex min-h-9 items-center gap-2">
                    {other.name}
                    <span className="text-muted-foreground">{how}</span>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      disabled={disabled}
                      aria-label={`Add ${other.name}`}
                      title="Add"
                      className="-mr-1 ml-auto text-muted-foreground"
                      onClick={() => onSwap(other)}
                    >
                      <PlusIcon aria-hidden />
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
