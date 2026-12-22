// The box things are added from (stage 100; the owner's design of 2026-12-18 and 20): a search
// field near the top with its results, the page still there under it. Enter, a press on a result
// or its plus adds it and closes the box. Where more than one can go in, Shift+Enter or the button
// after the plus adds it and keeps the box. A result with parts (a session with its blocks) opens
// on its arrow, or the right arrow key, and each part is added on its own.
//
// It knows nothing of programs: what is found, and what adding one does, are its caller's.
import { ChevronRightIcon, ListPlusIcon, type LucideIcon, PlusIcon } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "../ui-command/command.tsx";
import { Kbd } from "../ui-kbd/kbd.tsx";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "../ui-tooltip/tooltip.tsx";
import { cn } from "../ui-utils/utils.ts";

export interface PaletteResult {
  id: string;
  name: string;
  about: string;
  icon: LucideIcon;
  /** What the icon says: "Session". */
  kind: string;
}

/** The words the box's buttons are named by. */
export interface PaletteWords {
  add: string;
  addAnother: string;
  /** A result's Add, to a screen reader: "Add Core finisher". */
  addNamed: (name: string) => string;
  addAnotherNamed: (name: string) => string;
  /** A result's arrow: "Show the blocks of Full body". */
  showParts: (name: string) => string;
  hideParts: (name: string) => string;
}

/** A result's button: an icon, named by a tooltip as the mouse rests on it and as a finger holds it. */
function ResultButton({
  icon: Icon,
  says,
  keys,
  label,
  onPress,
}: {
  icon: LucideIcon;
  says: string;
  keys: string;
  label: string;
  onPress: () => void;
}) {
  const [open, setOpen] = useState(false);
  const hold = useRef<ReturnType<typeof setTimeout>>(undefined);
  const held = useRef(false);
  const letGo = () => {
    clearTimeout(hold.current);
    if (held.current) setTimeout(() => setOpen(false), 900);
  };
  return (
    <Tooltip open={open} onOpenChange={(o) => (held.current ? null : setOpen(o))}>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          // The keys do this from the search field; Tab goes on past the results.
          tabIndex={-1}
          className="touch-manipulation text-muted-foreground select-none [-webkit-touch-callout:none] hover:bg-foreground hover:text-background max-md:size-11"
          aria-label={label}
          onPointerDown={(e) => {
            held.current = false;
            if (e.pointerType === "mouse") return;
            hold.current = setTimeout(() => {
              held.current = true;
              setOpen(true);
            }, 450);
          }}
          onPointerUp={letGo}
          onPointerCancel={letGo}
          onContextMenu={(e) => e.preventDefault()}
          onClick={() => {
            // A finger that held it was asking its name.
            if (held.current) held.current = false;
            else onPress();
          }}
        >
          <Icon aria-hidden />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={4} className="flex items-center gap-2">
        {says}
        <Kbd className="max-md:hidden">{keys}</Kbd>
      </TooltipContent>
    </Tooltip>
  );
}

export function PaletteBox<T extends PaletteResult>({
  label,
  placeholder,
  words,
  query,
  onQuery,
  results,
  typed,
  partsOf,
  another = false,
  pending = false,
  onEarlyEnter,
  onAdd,
  onClose,
  children,
}: {
  label: string;
  placeholder: string;
  words: PaletteWords;
  query: string;
  onQuery: (query: string) => void;
  results: T[];
  /** The last row, under a line: a new one with the name typed. */
  typed: T | null;
  /** A result's parts, each added on its own (a session's blocks); none for most. */
  partsOf?: (result: T) => T[];
  /** Whether the box can stay open for another. */
  another?: boolean;
  /**
   * What is typed is still being looked for, so the rows are the last search's. Enter then adds
   * none of them: it is handed to `onEarlyEnter`, to act once the results are in.
   */
  pending?: boolean;
  onEarlyEnter?: (more: boolean) => void;
  onAdd: (found: T, more: boolean) => void;
  onClose: () => void;
  /** Set between the field and the results. */
  children?: ReactNode;
}) {
  const list = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState("");
  const [open, setOpen] = useState<string[]>([]);
  // Other results start from their top, once the list has settled on its first row.
  // biome-ignore lint/correctness/useExhaustiveDependencies: what is typed is what changes them
  useEffect(() => {
    const top = requestAnimationFrame(() => list.current?.scrollTo({ top: 0 }));
    return () => cancelAnimationFrame(top);
  }, [query]);
  // What is found arrives after it is asked for: the row the keys are on is one that is there.
  const shown = [
    ...results.flatMap((r) => [
      r.id,
      ...(open.includes(r.id) ? (partsOf?.(r) ?? []).map((x) => x.id) : []),
    ]),
    ...(typed ? [typed.id] : []),
  ];
  const first = shown[0] ?? "";
  const there = shown.includes(selected);
  useEffect(() => {
    if (!there) setSelected(first);
  }, [there, first]);
  // Other results: the keys start from the best of them, not from a row left over from the last.
  const found = results.map((r) => r.id).join(" ");
  // biome-ignore lint/correctness/useExhaustiveDependencies: what was found is what changes it
  useEffect(() => {
    setSelected(first);
  }, [found]);
  /** Whether Shift was down with the Enter that picks the row. */
  const more = useRef(false);
  const parts = (f: T) => partsOf?.(f) ?? [];
  const toggle = (id: string, to?: boolean) =>
    setOpen((was) => {
      const on = to ?? !was.includes(id);
      return on ? [...was.filter((x) => x !== id), id] : was.filter((x) => x !== id);
    });
  /** The top-level result a row belongs to: itself, or the one whose part it is. */
  const ownerOf = (value: string) => value.split("/")[0] ?? value;
  const row = (f: T, part: boolean) => {
    const inside = part ? [] : parts(f);
    const shown = open.includes(f.id);
    return (
      // The buttons sit on the row, not in it: an option has no controls of its own to a screen reader.
      <div key={f.id} className="relative" data-part={part || undefined}>
        <CommandItem
          value={f.id}
          className={cn(
            "h-9 cursor-pointer max-md:h-11",
            another ? "pr-20 max-md:pr-24" : "pr-11 max-md:pr-12",
            part ? "pl-9 max-md:pl-12" : inside.length ? "pl-8 max-md:pl-12" : null,
          )}
          onSelect={() => {
            onAdd(f, another && more.current);
            more.current = false;
          }}
        >
          <f.icon role="img" aria-label={f.kind} aria-hidden={false} />
          <span className="max-w-[70%] shrink-0 truncate font-medium">{f.name}</span>
          <span className="truncate text-muted-foreground">{f.about}</span>
        </CommandItem>
        {inside.length ? (
          <div className="absolute inset-y-0 left-1 flex items-center">
            <Button
              variant="ghost"
              size="icon-xs"
              tabIndex={-1}
              className="text-muted-foreground max-md:size-11"
              aria-label={shown ? words.hideParts(f.name) : words.showParts(f.name)}
              aria-expanded={shown}
              onClick={() => toggle(f.id)}
            >
              <ChevronRightIcon className={cn("transition-transform", shown && "rotate-90")} />
            </Button>
          </div>
        ) : null}
        <div className="absolute inset-y-0 right-1 flex items-center">
          <ResultButton
            icon={PlusIcon}
            says={words.add}
            keys="↵"
            label={words.addNamed(f.name)}
            onPress={() => onAdd(f, false)}
          />
          {another ? (
            <ResultButton
              icon={ListPlusIcon}
              says={words.addAnother}
              keys="⇧ ↵"
              label={words.addAnotherNamed(f.name)}
              onPress={() => onAdd(f, true)}
            />
          ) : null}
        </div>
      </div>
    );
  };
  const rows = (f: T) => [
    row(f, false),
    ...(open.includes(f.id) ? parts(f).map((p) => row(p, true)) : []),
  ];
  return (
    <TooltipProvider delayDuration={300}>
      <Command
        data-palette
        data-cos="part:programs.addPalette"
        label={label}
        shouldFilter={false}
        value={selected}
        onValueChange={setSelected}
        className="fixed inset-x-0 top-0 z-50 h-auto rounded-none border-b shadow-xl md:top-4 md:right-auto md:left-1/2 md:w-full md:max-w-xl md:-translate-x-1/2 md:rounded-lg md:border"
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
          if (e.key === "Enter" && pending && onEarlyEnter) {
            e.preventDefault();
            onEarlyEnter(another && e.shiftKey);
            return;
          }
          more.current = e.key === "Enter" && e.shiftKey;
          // The right arrow opens a session on its blocks and the left one closes it, once the
          // cursor is at the end of what is typed.
          const field = e.target instanceof HTMLInputElement ? e.target : null;
          const atEnd = !field || field.selectionStart === field.value.length;
          const owner = results.find((r) => r.id === ownerOf(selected));
          if (!owner || !parts(owner).length || !atEnd) return;
          if (e.key === "ArrowRight" && !open.includes(owner.id)) {
            e.preventDefault();
            toggle(owner.id, true);
          }
          if (e.key === "ArrowLeft" && open.includes(owner.id)) {
            e.preventDefault();
            toggle(owner.id, false);
            setSelected(owner.id);
          }
        }}
        // A press on a row or the box's edge keeps the cursor in the field.
        onMouseDown={(e) => {
          if (!(e.target instanceof HTMLInputElement)) e.preventDefault();
        }}
      >
        <CommandInput
          autoFocus
          aria-label={label}
          placeholder={placeholder}
          value={query}
          onValueChange={onQuery}
        />
        {children}
        <CommandList ref={list} className="max-h-[min(17rem,36dvh)]">
          {results.length ? <CommandGroup>{results.flatMap(rows)}</CommandGroup> : null}
          {results.length && typed ? <CommandSeparator alwaysRender /> : null}
          {typed ? <CommandGroup>{row(typed, false)}</CommandGroup> : null}
        </CommandList>
      </Command>
    </TooltipProvider>
  );
}
