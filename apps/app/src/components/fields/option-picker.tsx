// Pickers over a select or multi-select field's options (UI rules U4, U5, U23). Up to seven
// options are shown whole: a multi-select as checkboxes, a select as its dropdown. More are a
// search box: the chosen ones as removable chips (multi) or the one chosen on the button (single).
// With `onAdd` (an admin on a field whose options the business keeps), typing a value that is not
// there offers "Add “<value>” to <label>" in the search, and a short list gets an "Add" button
// that opens the same search. No data hooks here: the field widgets pass the options and `onAdd`.
import { Button } from "@composable-os/ui/components/button";
import { Checkbox } from "@composable-os/ui/components/checkbox";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@composable-os/ui/components/command";
import { Popover, PopoverContent, PopoverTrigger } from "@composable-os/ui/components/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { CheckIcon, ChevronsUpDownIcon, PlusIcon, XIcon } from "lucide-react";
import { useState } from "react";
import {
  matchOptions,
  optionToAdd,
  type PickerOption,
  pickerLayout,
  toggled,
} from "./option-picker-model.ts";

const NONE = "__none__";
const ADD = "__add__";

/** Adds an option made from what was typed; resolves once it is saved (and picked). */
export type AddOption = (option: { value: string; label: string }) => Promise<void>;

interface OptionSearchProps {
  label: string;
  options: readonly PickerOption[];
  chosen: readonly string[];
  onPick: (value: string | null) => void;
  onAdd?: AddOption | undefined;
  /** A "None" item first (a single select that may be empty). */
  none?: boolean;
}

/** The search list: matching options, then the add item when what was typed is new. */
export function OptionSearch({ label, options, chosen, onPick, onAdd, none }: OptionSearchProps) {
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const hits = matchOptions(options, query);
  const add = onAdd ? optionToAdd(options, query) : null;
  const lower = label.toLowerCase();

  async function addTyped() {
    if (!add || !onAdd || adding) return;
    setAdding(true);
    try {
      await onAdd(add);
      setQuery("");
    } finally {
      setAdding(false);
    }
  }

  return (
    <Command shouldFilter={false} loop>
      <CommandInput
        value={query}
        onValueChange={setQuery}
        placeholder={onAdd ? `Search or add ${lower}…` : `Search ${lower}…`}
        aria-label={`Search ${lower}`}
        autoFocus
      />
      <CommandList className="max-h-60" aria-label={label}>
        <CommandEmpty>No matches.</CommandEmpty>
        {none && !query.trim() && (
          <CommandItem value={NONE} onSelect={() => onPick(null)} aria-checked={!chosen.length}>
            <CheckIcon className={chosen.length ? "opacity-0" : ""} aria-hidden />
            None
          </CommandItem>
        )}
        {hits.map((option) => {
          const on = chosen.includes(option.value);
          return (
            <CommandItem
              key={option.value}
              value={option.value}
              onSelect={() => onPick(option.value)}
              aria-checked={on}
            >
              <CheckIcon className={on ? "" : "opacity-0"} aria-hidden />
              {option.label}
            </CommandItem>
          );
        })}
        {add && (
          <CommandItem value={ADD} disabled={adding} onSelect={() => void addTyped()}>
            <PlusIcon aria-hidden />
            Add “{add.label}” to {label}
          </CommandItem>
        )}
      </CommandList>
    </Command>
  );
}

const popoverClass = "w-[min(22rem,calc(100vw-2rem))] p-0";

/** A short list's "Add" button: the search, for adding an option the list lacks. */
function AddButton({
  label,
  options,
  chosen,
  onPick,
  onAdd,
  closeOnPick,
}: {
  label: string;
  options: readonly PickerOption[];
  chosen: readonly string[];
  onPick: (value: string | null) => void;
  onAdd: AddOption;
  closeOnPick: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="sm" aria-label={`Add to ${label}`}>
          <PlusIcon aria-hidden />
          Add
        </Button>
      </PopoverTrigger>
      <PopoverContent className={popoverClass} align="start">
        <OptionSearch
          label={label}
          options={options}
          chosen={chosen}
          onPick={(value) => {
            onPick(value);
            if (closeOnPick) setOpen(false);
          }}
          onAdd={async (option) => {
            await onAdd(option);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

export interface MultiOptionPickerProps {
  id?: string | undefined;
  label: string;
  options: readonly PickerOption[];
  value: readonly string[];
  onChange: (value: string[] | null) => void;
  onAdd?: AddOption | undefined;
}

export function MultiOptionPicker({
  id,
  label,
  options,
  value,
  onChange,
  onAdd,
}: MultiOptionPickerProps) {
  const [open, setOpen] = useState(false);
  const toggle = (v: string | null) => v !== null && onChange(toggled(value, v));
  const labelOf = (v: string) => options.find((o) => o.value === v)?.label ?? v;

  if (pickerLayout(options.length) === "all") {
    return (
      <fieldset className="flex flex-wrap items-center gap-3" id={id} aria-label={label}>
        {options.map((option) => (
          <div key={option.value} className="flex items-center gap-1.5 text-sm">
            <Checkbox
              aria-label={option.label}
              checked={value.includes(option.value)}
              onCheckedChange={() => toggle(option.value)}
            />
            <span aria-hidden>{option.label}</span>
          </div>
        ))}
        {onAdd && (
          <AddButton
            label={label}
            options={options}
            chosen={value}
            onPick={toggle}
            onAdd={onAdd}
            closeOnPick={false}
          />
        )}
      </fieldset>
    );
  }

  return (
    <div className="grid gap-2">
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-1" aria-label={`${label} chosen`}>
          {value.map((v) => (
            <li
              key={v}
              className="inline-flex items-center gap-0.5 rounded-full bg-secondary py-0.5 pr-0.5 pl-2 text-xs font-medium text-secondary-foreground"
            >
              {labelOf(v)}
              <button
                type="button"
                className="inline-flex size-5 items-center justify-center rounded-full opacity-70 hover:bg-background/60 hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                aria-label={`Remove ${labelOf(v)}`}
                onClick={() => toggle(v)}
              >
                <XIcon className="size-3" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            className="w-full justify-between font-normal"
          >
            <span className="truncate text-muted-foreground">
              {onAdd ? `Search or add ${label.toLowerCase()}…` : `Search ${label.toLowerCase()}…`}
            </span>
            <ChevronsUpDownIcon className="opacity-50" aria-hidden />
          </Button>
        </PopoverTrigger>
        <PopoverContent className={popoverClass} align="start">
          <OptionSearch
            label={label}
            options={options}
            chosen={value}
            onPick={toggle}
            onAdd={onAdd}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}

export interface SingleOptionPickerProps {
  id?: string | undefined;
  label: string;
  options: readonly PickerOption[];
  value: string | null;
  onChange: (value: string | null) => void;
  onAdd?: AddOption | undefined;
}

export function SingleOptionPicker({
  id,
  label,
  options,
  value,
  onChange,
  onAdd,
}: SingleOptionPickerProps) {
  const [open, setOpen] = useState(false);
  const chosen = value === null ? [] : [value];

  if (pickerLayout(options.length) === "all") {
    const select = (
      <Select value={value ?? NONE} onValueChange={(v) => onChange(v === NONE ? null : v)}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue placeholder="None" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE}>None</SelectItem>
          {options.map((c) => (
            <SelectItem key={c.value} value={c.value}>
              {c.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
    if (!onAdd) return select;
    return (
      <div className="flex items-center gap-1">
        <div className="min-w-0 flex-1">{select}</div>
        <AddButton
          label={label}
          options={options}
          chosen={chosen}
          onPick={onChange}
          onAdd={onAdd}
          closeOnPick
        />
      </div>
    );
  }

  const current = options.find((o) => o.value === value)?.label ?? value;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-label={`${label}: ${current ?? "none"}`}
          className="w-full justify-between font-normal"
        >
          <span className={current ? "truncate" : "truncate text-muted-foreground"}>
            {current ?? "None"}
          </span>
          <ChevronsUpDownIcon className="opacity-50" aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent className={popoverClass} align="start">
        <OptionSearch
          label={label}
          options={options}
          chosen={chosen}
          none
          onPick={(v) => {
            onChange(v);
            setOpen(false);
          }}
          onAdd={
            onAdd &&
            (async (option) => {
              await onAdd(option);
              setOpen(false);
            })
          }
        />
      </PopoverContent>
    </Popover>
  );
}
