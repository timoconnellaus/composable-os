// The box everything is added from: a search field near the top with its results, the page still
// there under it. Enter, a press on a result or its plus adds it and closes the box. Where more
// than one can go in, Shift+Enter or the button after the plus adds it and keeps the box.
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@composable-os/ui/components/command";
import { TooltipProvider } from "@composable-os/ui/components/tooltip";
import { cn } from "@composable-os/ui/lib/utils";
import { ListPlusIcon, type LucideIcon, PlusIcon } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import { ResultButton } from "./result-button.tsx";

export interface Result {
  id: string;
  name: string;
  about: string;
  icon: LucideIcon;
  /** What the icon says: "Library". */
  kind: string;
}

export function PaletteBox<T extends Result>({
  label,
  placeholder,
  query,
  onQuery,
  results,
  typed,
  another = false,
  onAdd,
  onClose,
  children,
}: {
  label: string;
  placeholder: string;
  query: string;
  onQuery: (query: string) => void;
  results: T[];
  /** The last row, under a line: a new one with the name typed. */
  typed: T | null;
  /** Whether the box can stay open for another. */
  another?: boolean;
  onAdd: (found: T, more: boolean) => void;
  onClose: () => void;
  /** Set between the field and the results. */
  children?: ReactNode;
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
  const row = (f: T) => (
    // The buttons sit on the row, not in it: an option has no controls of its own to a screen reader.
    <div key={f.id} className="relative">
      <CommandItem
        value={f.id}
        className={cn(
          "h-9 cursor-pointer max-md:h-11",
          another ? "pr-20 max-md:pr-24" : "pr-11 max-md:pr-12",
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
      <div className="absolute inset-y-0 right-1 flex items-center">
        <ResultButton
          icon={PlusIcon}
          says="Add"
          keys="↵"
          label={`Add ${f.name}`}
          onPress={() => onAdd(f, false)}
        />
        {another ? (
          <ResultButton
            icon={ListPlusIcon}
            says="Add another"
            keys="⇧ ↵"
            label={`Add ${f.name}, then another`}
            onPress={() => onAdd(f, true)}
          />
        ) : null}
      </div>
    </div>
  );
  return (
    <TooltipProvider delayDuration={300}>
      <Command
        data-palette
        label={label}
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
        <CommandInput autoFocus placeholder={placeholder} value={query} onValueChange={onQuery} />
        {children}
        <CommandList ref={list} className="max-h-[min(17rem,36dvh)]">
          {results.length ? <CommandGroup>{results.map(row)}</CommandGroup> : null}
          {results.length && typed ? <CommandSeparator alwaysRender /> : null}
          {typed ? <CommandGroup>{row(typed)}</CommandGroup> : null}
        </CommandList>
      </Command>
    </TooltipProvider>
  );
}
