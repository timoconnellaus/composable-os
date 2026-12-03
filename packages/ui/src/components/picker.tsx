import { Button } from "@composable-os/ui/components/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@composable-os/ui/components/command";
import { Popover, PopoverAnchor, PopoverContent } from "@composable-os/ui/components/popover";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@composable-os/ui/components/sheet";
import { ToggleGroup, ToggleGroupItem } from "@composable-os/ui/components/toggle-group";
import { useIsMobile } from "@composable-os/ui/hooks/use-mobile";
import { cn } from "@composable-os/ui/lib/utils";
import { CheckIcon, ChevronsUpDownIcon, XIcon } from "lucide-react";
import * as React from "react";

// Ours, not shadcn's: picking several from a list, at any length (UI rule U5). Up to seven short
// options are all shown, to press on and off. Beyond that (or when a label is too long to sit in a
// row of buttons) it is one line, like an input: what is chosen as compact chips, then "+N" for
// those that don't fit, never wrapping into a block. Pressing it opens a list (a popover on a
// wide screen, a sheet from the bottom on a phone): a search at the top, one option per row with a
// check mark, what was chosen pinned first. Every match is listed up to SHOWN_AT_MOST, and a line
// says how many more there are, never a silent cut. Shadcn's combobox recipe: Popover + Command.
const SHOWN_WHOLE = 7;
/** The longest label shown whole as a button; a longer one makes it a list. */
const SHORT_LABEL = 24;
/** The most rows the list draws; past that it says how many more match. */
const SHOWN_AT_MOST = 100;

interface PickerOption {
  value: string;
  label: string;
}

/** The options whose label holds every word of `query`. */
function matching(options: readonly PickerOption[], query: string): PickerOption[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [...options];
  return options.filter((option) => {
    const text = option.label.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

/** How many of the chips (their widths in `widths`) fit in `room`, leaving space for "+N". */
function chipsThatFit(widths: number[], room: number, plusWidth: number, gap: number): number {
  let used = 0;
  for (let i = 0; i < widths.length; i++) {
    const next = used + (i ? gap : 0) + (widths[i] ?? 0);
    const after = i < widths.length - 1 ? gap + plusWidth : 0;
    if (next + after > room) return Math.max(i, 1);
    used = next;
  }
  return widths.length;
}

function Chip({
  option,
  removeLabel,
  onRemove,
  disabled,
}: {
  option: PickerOption;
  removeLabel?: string | undefined;
  onRemove?: (() => void) | undefined;
  disabled?: boolean | undefined;
}) {
  return (
    <span
      data-slot="picker-chip"
      className="inline-flex h-6 min-w-0 max-w-48 shrink-0 items-center gap-0.5 rounded-sm bg-secondary pl-2 text-secondary-foreground text-xs last:shrink"
    >
      <span className="truncate" title={option.label}>
        {option.label}
      </span>
      {onRemove ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          disabled={disabled}
          aria-label={removeLabel}
          className="pointer-events-auto relative size-6 rounded-sm after:absolute after:-inset-1.5 hover:bg-secondary-foreground/10"
          onClick={(event) => {
            event.stopPropagation();
            onRemove();
          }}
        >
          <XIcon />
        </Button>
      ) : (
        <span className="w-2" />
      )}
    </span>
  );
}

function Picker({
  id,
  label,
  options,
  value,
  onValueChange,
  placeholder = "Choose…",
  searchPlaceholder = "Search",
  noMatches = "No matches.",
  done = "Done",
  chosenHeading = "Chosen",
  more = (count) => `+${count}`,
  moreMatches = (count) => `${count} more — keep typing to narrow it down.`,
  remove = (label) => `Remove ${label}`,
  disabled,
  invalid,
  "aria-invalid": ariaInvalid,
  className,
}: {
  /** The id a `FieldLabel htmlFor` points at: the field you press to open the list. */
  id?: string | undefined;
  /** What is being picked, for a screen reader and the sheet's title: "Easier versions". */
  label: string;
  options: PickerOption[];
  value: string[];
  onValueChange: (value: string[]) => void;
  /** Shown in the field while nothing is chosen. */
  placeholder?: string;
  /** Shown in the list's search box. */
  searchPlaceholder?: string;
  /** Said in the list when nothing matches the search. */
  noMatches?: string;
  /** The button that closes the sheet on a phone. */
  done?: string;
  /** The heading over what was chosen, pinned first in the list. */
  chosenHeading?: string;
  /** The count after the chips that fit: "+3". */
  more?: (count: number) => string;
  /** The line under the list when more match than it draws. */
  moreMatches?: (count: number) => string;
  /** A chip's remove button, for a screen reader: "Remove Back squat". */
  remove?: (label: string) => string;
  disabled?: boolean | undefined;
  invalid?: boolean | undefined;
  "aria-invalid"?: React.AriaAttributes["aria-invalid"] | undefined;
  className?: string;
}) {
  const bad = invalid || ariaInvalid === true || ariaInvalid === "true";
  const whole =
    options.length <= SHOWN_WHOLE && options.every((option) => option.label.length <= SHORT_LABEL);
  if (whole) {
    return (
      <ToggleGroup
        id={id}
        data-slot="picker"
        type="multiple"
        variant="outline"
        size="sm"
        spacing={1}
        aria-label={label}
        aria-invalid={bad || undefined}
        disabled={disabled}
        className={cn("flex-wrap", className)}
        value={value}
        onValueChange={onValueChange}
      >
        {options.map((option) => (
          <ToggleGroupItem
            key={option.value}
            value={option.value}
            className="max-sm:min-h-11 pointer-coarse:min-h-11 aria-invalid:border-destructive"
            aria-invalid={bad || undefined}
          >
            {option.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    );
  }
  return (
    <PickerList
      id={id}
      label={label}
      options={options}
      value={value}
      onValueChange={onValueChange}
      placeholder={placeholder}
      searchPlaceholder={searchPlaceholder}
      noMatches={noMatches}
      done={done}
      chosenHeading={chosenHeading}
      more={more}
      moreMatches={moreMatches}
      remove={remove}
      disabled={disabled}
      invalid={bad}
      className={className}
    />
  );
}

function PickerList({
  id,
  label,
  options,
  value,
  onValueChange,
  placeholder,
  searchPlaceholder,
  noMatches,
  done,
  chosenHeading,
  more,
  moreMatches,
  remove,
  disabled,
  invalid,
  className,
}: {
  id?: string | undefined;
  label: string;
  options: PickerOption[];
  value: string[];
  onValueChange: (value: string[]) => void;
  placeholder: string;
  searchPlaceholder: string;
  noMatches: string;
  done: string;
  chosenHeading: string;
  more: (count: number) => string;
  moreMatches: (count: number) => string;
  remove: (label: string) => string;
  disabled?: boolean | undefined;
  invalid: boolean;
  className?: string | undefined;
}) {
  const phone = useIsMobile();
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  // What was chosen when the list opened: pinned first, and kept there while it is open, so a row
  // doesn't jump away from under the finger that pressed it.
  const [pinned, setPinned] = React.useState<string[]>([]);
  const chosen = React.useMemo(() => {
    const byValue = new Map(options.map((option) => [option.value, option]));
    return value.flatMap((v) => byValue.get(v) ?? []);
  }, [options, value]);

  function show(next: boolean) {
    if (disabled) return;
    if (next) setPinned(value);
    else setQuery("");
    setOpen(next);
  }

  function toggle(option: string) {
    onValueChange(value.includes(option) ? value.filter((v) => v !== option) : [...value, option]);
  }

  // How many chips fit on the line: measured from a hidden copy of them all.
  const field = React.useRef<HTMLDivElement>(null);
  const ruler = React.useRef<HTMLDivElement>(null);
  const plus = React.useRef<HTMLSpanElement>(null);
  const [fits, setFits] = React.useState(3);
  React.useLayoutEffect(() => {
    const box = field.current;
    const copy = ruler.current;
    if (!box || !copy) return;
    const measure = () => {
      // Not drawn (hidden, or in a closed parent): keep what was measured last.
      if (!box.clientWidth) return;
      const widths = [...copy.children].map((chip) => (chip as HTMLElement).offsetWidth);
      // The field's own padding and the chevron at its end are not room for chips.
      const room = box.clientWidth - 12 - 28;
      setFits(chipsThatFit(widths, room, plus.current?.offsetWidth ?? 32, 4));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(box);
    // The chips' own widths change too, when the font arrives.
    watch.observe(copy);
    return () => watch.disconnect();
  }, [chosen]);
  const shown = chosen.slice(0, fits);
  const hidden = chosen.length - shown.length;

  const trigger = (
    <div
      ref={field}
      data-slot="picker"
      data-disabled={disabled || undefined}
      className={cn(
        "relative flex h-9 w-full min-w-0 items-center gap-1 overflow-hidden rounded-md border border-input bg-transparent pr-8 pl-1.5 text-base shadow-xs transition-[color,box-shadow] md:text-sm dark:bg-input/30",
        "pointer-coarse:h-11 max-sm:h-11",
        "has-[[data-slot=picker-trigger]:focus-visible]:border-ring has-[[data-slot=picker-trigger]:focus-visible]:ring-[3px] has-[[data-slot=picker-trigger]:focus-visible]:ring-ring/50",
        invalid &&
          "border-destructive ring-destructive/20 has-[[data-slot=picker-trigger]:focus-visible]:border-destructive has-[[data-slot=picker-trigger]:focus-visible]:ring-destructive/20 dark:ring-destructive/40",
        disabled && "cursor-not-allowed opacity-50",
        className,
      )}
    >
      {/* The whole field is the button that opens the list; the chips sit over it. */}
      <Button
        id={id}
        type="button"
        variant="ghost"
        data-slot="picker-trigger"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-invalid={invalid || undefined}
        aria-label={
          chosen.length
            ? `${label}: ${chosen.map((option) => option.label).join(", ")}`
            : `${label}: ${placeholder}`
        }
        disabled={disabled}
        onClick={() => show(!open)}
        className="absolute inset-0 size-full justify-end rounded-md px-2.5 hover:bg-transparent focus-visible:ring-0 aria-invalid:ring-0 dark:hover:bg-transparent"
      >
        <ChevronsUpDownIcon className="opacity-50" aria-hidden />
      </Button>
      {chosen.length ? (
        <div className="pointer-events-none relative flex min-w-0 items-center gap-1">
          {shown.map((option) => (
            <Chip
              key={option.value}
              option={option}
              removeLabel={remove(option.label)}
              disabled={disabled}
              onRemove={() => onValueChange(value.filter((v) => v !== option.value))}
            />
          ))}
          {hidden > 0 ? (
            <span className="shrink-0 px-1 text-muted-foreground text-xs" aria-hidden>
              {more(hidden)}
            </span>
          ) : null}
        </div>
      ) : (
        <span className="pointer-events-none relative truncate px-1.5 text-muted-foreground">
          {placeholder}
        </span>
      )}
      {/* The ruler: every chip, unseen, to measure how many fit. */}
      <div
        ref={ruler}
        aria-hidden
        inert
        className="invisible absolute top-0 left-0 flex w-max items-center gap-1"
      >
        {chosen.map((option) => (
          <Chip key={option.value} option={option} onRemove={() => {}} />
        ))}
      </div>
      <span ref={plus} aria-hidden className="invisible absolute top-0 left-0 px-1 text-xs">
        {more(Math.max(chosen.length, 10))}
      </span>
    </div>
  );

  const list = (
    <PickerCommand
      label={label}
      options={options}
      value={value}
      pinned={pinned}
      query={query}
      setQuery={setQuery}
      toggle={toggle}
      onBackspace={() => {
        const last = value[value.length - 1];
        if (last !== undefined) onValueChange(value.slice(0, -1));
      }}
      searchPlaceholder={searchPlaceholder}
      noMatches={noMatches}
      chosenHeading={chosenHeading}
      moreMatches={moreMatches}
      phone={phone}
    />
  );

  if (phone) {
    return (
      <>
        {trigger}
        <Sheet open={open} onOpenChange={show}>
          <SheetContent
            side="bottom"
            showCloseButton={false}
            className="max-h-[85dvh] gap-0 rounded-t-xl"
          >
            <SheetHeader className="pb-2">
              <SheetTitle>{label}</SheetTitle>
              <SheetDescription className="sr-only">{searchPlaceholder}</SheetDescription>
            </SheetHeader>
            {list}
            <SheetFooter className="border-t">
              <Button type="button" className="h-11" onClick={() => show(false)}>
                {done}
              </Button>
            </SheetFooter>
          </SheetContent>
        </Sheet>
      </>
    );
  }
  return (
    <Popover open={open} onOpenChange={show}>
      <PopoverAnchor asChild>{trigger}</PopoverAnchor>
      <PopoverContent
        align="start"
        className="w-(--radix-popover-trigger-width) min-w-72 max-w-[calc(100vw-2rem)] p-0"
        onInteractOutside={(event) => {
          // Pressing the field itself toggles the list; don't close it first only to reopen it.
          if (field.current?.contains(event.target as Node)) event.preventDefault();
        }}
      >
        {list}
      </PopoverContent>
    </Popover>
  );
}

function PickerCommand({
  label,
  options,
  value,
  pinned,
  query,
  setQuery,
  toggle,
  onBackspace,
  searchPlaceholder,
  noMatches,
  chosenHeading,
  moreMatches,
  phone,
}: {
  label: string;
  options: PickerOption[];
  value: string[];
  pinned: string[];
  query: string;
  setQuery: (query: string) => void;
  toggle: (value: string) => void;
  onBackspace: () => void;
  searchPlaceholder: string;
  noMatches: string;
  chosenHeading: string;
  moreMatches: (count: number) => string;
  phone: boolean;
}) {
  const matches = React.useMemo(() => matching(options, query), [options, query]);
  const top = matches.filter((option) => pinned.includes(option.value));
  const rest = matches.filter((option) => !pinned.includes(option.value));
  const drawn = rest.slice(0, Math.max(0, SHOWN_AT_MOST - top.length));
  const unseen = rest.length - drawn.length;

  const row = (option: PickerOption) => {
    const on = value.includes(option.value);
    return (
      <CommandItem
        key={option.value}
        value={option.value}
        onSelect={() => toggle(option.value)}
        aria-checked={on}
        data-checked={on || undefined}
        title={option.label}
        className="min-h-9 max-sm:min-h-11 pointer-coarse:min-h-11"
      >
        <CheckIcon className={on ? "" : "opacity-0"} aria-hidden />
        <span className="min-w-0 flex-1 break-words">{option.label}</span>
      </CommandItem>
    );
  };

  return (
    <Command
      shouldFilter={false}
      loop
      className={cn(
        phone && "min-h-0 flex-1 bg-background **:data-[slot=command-input-wrapper]:h-11",
      )}
    >
      <CommandInput
        value={query}
        onValueChange={setQuery}
        placeholder={searchPlaceholder}
        aria-label={`${label}: ${searchPlaceholder}`}
        autoFocus={!phone}
        onKeyDown={(event) => {
          if (event.key === "Backspace" && !query) onBackspace();
        }}
        className={cn(phone && "h-11 text-base")}
      />
      <CommandList
        aria-label={label}
        aria-multiselectable
        className={cn(phone ? "max-h-none min-h-0 flex-1" : "max-h-80")}
      >
        <CommandEmpty>{noMatches}</CommandEmpty>
        {top.length ? <CommandGroup heading={chosenHeading}>{top.map(row)}</CommandGroup> : null}
        {drawn.length ? <CommandGroup>{drawn.map(row)}</CommandGroup> : null}
        {unseen > 0 ? (
          <p className="px-3 py-2 text-muted-foreground text-xs">{moreMatches(unseen)}</p>
        ) : null}
      </CommandList>
    </Command>
  );
}

export { Picker, type PickerOption };
