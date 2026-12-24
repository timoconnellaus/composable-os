import { Button } from "@composable-os/ui/components/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@composable-os/ui/components/command";
import { useFieldControl } from "@composable-os/ui/components/field";
import { Popover, PopoverContent, PopoverTrigger } from "@composable-os/ui/components/popover";
import { cn } from "@composable-os/ui/lib/utils";
import { CheckIcon, ChevronsUpDownIcon } from "lucide-react";
import * as React from "react";

// Ours, not shadcn's: picking one from a long list that is known (UI rule U5), such as a time zone
// or a country. The button shows what is picked; pressing it opens a search, matched on every word
// typed against the option's label, detail and keywords. `pinned` options (the business's own)
// come first, under their own heading. A value that is not among the options (one typed before
// the field had a list) is still shown on the button, never lost.

interface SearchSelectOption {
  value: string;
  /** What the person reads: "Sydney". */
  label: string;
  /** Said after it, quieter: "Australia · GMT+11". */
  detail?: string;
  /** More words it is found by, not shown: the country's name, the zone's id. */
  keywords?: string;
}

/** The options whose words hold every word of `query`, in their order. */
function matchOptions(options: readonly SearchSelectOption[], query: string): SearchSelectOption[] {
  const words = query
    .toLowerCase()
    .split(/[\s,/_]+/)
    .filter(Boolean);
  if (!words.length) return [...options];
  return options.filter((option) => {
    const text =
      `${option.label} ${option.detail ?? ""} ${option.keywords ?? ""} ${option.value}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

function SearchSelect({
  id,
  label,
  options,
  value,
  onValueChange,
  pinned = [],
  pinnedLabel = "Suggested",
  placeholder = "None",
  allowEmpty = false,
  emptyLabel = "None",
  disabled,
  invalid,
  className,
  onQueryChange,
}: {
  id?: string | undefined;
  /** What is being picked, for the search box and a screen reader: "Time zone". */
  label: string;
  options: readonly SearchSelectOption[];
  value: string | null;
  onValueChange: (value: string | null) => void;
  /** Values listed first, under `pinnedLabel`: the business's own. */
  pinned?: readonly string[];
  pinnedLabel?: string;
  /** Shown on the button while nothing is picked. */
  placeholder?: string;
  /** Whether "nothing" may be picked, and what it is called. */
  allowEmpty?: boolean;
  emptyLabel?: string;
  disabled?: boolean | undefined;
  invalid?: boolean | undefined;
  className?: string;
  /**
   * What is typed in the search, for a list the host finds as it is typed (people on file): the
   * caller gives the options it finds.
   */
  onQueryChange?: (query: string) => void;
}) {
  // What its Field says of it: its id, that a choice is required, its missing words.
  const field = useFieldControl();
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const current = value === null ? undefined : options.find((o) => o.value === value);
  const matched = React.useMemo(() => matchOptions(options, query), [options, query]);
  const top = query.trim() ? [] : matched.filter((o) => pinned.includes(o.value));
  const rest = query.trim() ? matched : matched.filter((o) => !pinned.includes(o.value));
  const lower = label.toLowerCase();

  function pick(next: string | null) {
    onValueChange(next);
    setOpen(false);
    setQuery("");
  }

  const item = (option: SearchSelectOption) => (
    <CommandItem
      key={option.value}
      value={option.value}
      onSelect={() => pick(option.value)}
      aria-checked={option.value === value}
      className="max-sm:min-h-11 pointer-coarse:min-h-11"
    >
      <CheckIcon className={option.value === value ? "" : "opacity-0"} aria-hidden />
      <span className="truncate">{option.label}</span>
      {option.detail ? (
        <span className="ml-auto shrink-0 pl-2 text-xs text-muted-foreground">{option.detail}</span>
      ) : null}
    </CommandItem>
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <div
        data-slot="search-select"
        className={cn("flex w-full items-center rounded-md", className)}
      >
        <PopoverTrigger asChild>
          <Button
            {...field}
            id={id ?? field.id}
            type="button"
            variant="outline"
            role="combobox"
            data-empty={value === null ? "" : undefined}
            aria-expanded={open}
            aria-invalid={invalid || field["aria-invalid"] || undefined}
            aria-label={`${label}: ${current?.label ?? value ?? placeholder}`}
            disabled={disabled}
            className="w-full justify-between px-3 font-normal max-sm:min-h-11 pointer-coarse:min-h-11"
          >
            <span className={cn("truncate", value === null && "text-muted-foreground")}>
              {current ? current.label : (value ?? placeholder)}
              {current?.detail ? (
                <span className="pl-2 text-muted-foreground">{current.detail}</span>
              ) : null}
            </span>
            <ChevronsUpDownIcon className="opacity-50" aria-hidden />
          </Button>
        </PopoverTrigger>
      </div>
      <PopoverContent className="w-[min(24rem,calc(100vw-2rem))] p-0" align="start">
        <Command shouldFilter={false} loop>
          <CommandInput
            value={query}
            onValueChange={(next) => {
              setQuery(next);
              onQueryChange?.(next);
            }}
            placeholder={`Search ${lower}…`}
            aria-label={`Search ${lower}`}
            autoFocus
          />
          <CommandList className="max-h-72" aria-label={label}>
            <CommandEmpty>No matches.</CommandEmpty>
            {allowEmpty && !query.trim() ? (
              <CommandItem value="__none__" onSelect={() => pick(null)} aria-checked={!value}>
                <CheckIcon className={value ? "opacity-0" : ""} aria-hidden />
                {emptyLabel}
              </CommandItem>
            ) : null}
            {top.length ? <CommandGroup heading={pinnedLabel}>{top.map(item)}</CommandGroup> : null}
            {top.length ? (
              <CommandGroup heading="All">{rest.map(item)}</CommandGroup>
            ) : (
              rest.map(item)
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

export { matchOptions, SearchSelect, type SearchSelectOption };
