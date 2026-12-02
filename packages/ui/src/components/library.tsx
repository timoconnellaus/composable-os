// A library, and a catalogue (stage 86 Part G; the "library" and "catalogue" patterns of U35; L1
// to L3, L6): things kept and picked from. A search field and a filter for each attribute people
// choose by, each value with how many have it (L1); rows that say enough to pick the right one,
// with a thumbnail where the thing has a picture (L2); the one open beside the list marked, the
// list staying put (L3). A catalogue of things sold is the same library as tiles: the picture,
// the name, and a line for its price or state. Plain text throughout: colour is the caller's, for
// what needs attention only (U34.8). It fetches nothing and holds no words: every label comes in
// from the caller's message file (U32). What a library filters by and how its values are counted
// is the client package's (`facetsOf`, `libraryFilter`, `facetCounts`, `thumbnailOf`).
import { Button } from "@composable-os/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@composable-os/ui/components/dropdown-menu";
import { Input } from "@composable-os/ui/components/input";
import { cn } from "@composable-os/ui/lib/utils";
import { ChevronDownIcon, SearchIcon } from "lucide-react";
import type * as React from "react";

export interface LibraryToolbarProps extends React.ComponentProps<"div"> {
  /** The search field, over the filters: a `LibrarySearch`. */
  search?: React.ReactNode;
  /** At the filters' end: what else narrows the list (in use or archived). */
  end?: React.ReactNode;
}

/** What narrows a library: its search, then its filters (the children) in a row that wraps. */
function LibraryToolbar({ search, end, className, children, ...props }: LibraryToolbarProps) {
  return (
    <div data-slot="library-toolbar" className={cn("grid w-full gap-2", className)} {...props}>
      {search}
      <div className="flex flex-wrap items-center gap-2">
        {children}
        {end != null && <div className="ml-auto flex items-center gap-2">{end}</div>}
      </div>
    </div>
  );
}

export interface LibrarySearchProps
  extends Omit<React.ComponentProps<typeof Input>, "value" | "onChange" | "type"> {
  value: string;
  onValueChange: (value: string) => void;
  /** The field's name, and what it shows while empty: "Search exercises". */
  label: string;
}

/** The library's search, over what each row is named by. */
function LibrarySearch({ value, onValueChange, label, className, ...props }: LibrarySearchProps) {
  return (
    <div data-slot="library-search" className="relative">
      <SearchIcon
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        type="search"
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        placeholder={label}
        aria-label={label}
        className={cn("pl-8 max-sm:h-11", className)}
        {...props}
      />
    </div>
  );
}

/** Onto the button that opens a row or a tile: its own props, and a test id. */
type OpenProps = Omit<React.ComponentProps<typeof Button>, "onClick" | "children"> & {
  "data-testid"?: string;
};

/** One value a filter offers: its words and how many have it. */
export interface LibraryFilterOption {
  value: string;
  label: React.ReactNode;
  count?: number;
}

export interface LibraryFilterProps
  extends Omit<React.ComponentProps<typeof Button>, "onChange" | "value"> {
  /** The attribute, and how many of its values are chosen when any are: "Level", "Level · 2". */
  label: React.ReactNode;
  options: readonly LibraryFilterOption[];
  /** The values chosen. */
  chosen: readonly string[];
  onChange: (values: string[]) => void;
}

/**
 * One filter of a library: a chip naming the attribute, its values in a menu with how many have
 * each, any number chosen. Filled while it narrows the list. Nothing is drawn with no values.
 */
function LibraryFilter({
  label,
  options,
  chosen,
  onChange,
  className,
  ...props
}: LibraryFilterProps) {
  if (!options.length) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          data-slot="library-filter"
          variant={chosen.length ? "secondary" : "outline"}
          size="sm"
          className={cn("max-sm:h-11", className)}
          {...props}
        >
          {label}
          <ChevronDownIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-80 overflow-y-auto">
        {options.map((option) => (
          <DropdownMenuCheckboxItem
            key={option.value || "none"}
            checked={chosen.includes(option.value)}
            // The menu stays open: several values are chosen in one go.
            onSelect={(event) => event.preventDefault()}
            onCheckedChange={(on) =>
              onChange(
                on ? [...chosen, option.value] : chosen.filter((value) => value !== option.value),
              )
            }
          >
            <span className="flex-1 truncate">{option.label}</span>
            {option.count !== undefined && (
              <span className="ml-4 text-xs text-muted-foreground tabular-nums">
                {option.count}
              </span>
            )}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * A thing's picture, or the first letter of its name where it has none yet. `src` undefined: the
 * library's things have no picture, and nothing is drawn.
 */
function LibraryPicture({
  src,
  name,
  className,
}: {
  src: string | null | undefined;
  name: string;
  className?: string;
}) {
  if (src === undefined) return null;
  return (
    <span
      data-slot="library-picture"
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted text-xs text-muted-foreground",
        className,
      )}
    >
      {src ? (
        <img src={src} alt="" loading="lazy" className="size-full object-cover" />
      ) : (
        name.trim().slice(0, 1).toUpperCase()
      )}
    </span>
  );
}

/** The rows of a library, one card. */
function LibraryRows({ className, ...props }: React.ComponentProps<"ul">) {
  return (
    <ul
      data-slot="library-rows"
      className={cn("overflow-hidden rounded-lg border bg-card text-card-foreground", className)}
      {...props}
    />
  );
}

export interface LibraryRowProps extends Omit<React.ComponentProps<"li">, "title"> {
  /** What it is named by. */
  title: string;
  /** Enough to pick the right one without opening it: "Legs · Beginner · Kettlebell". */
  line?: React.ReactNode;
  /** Its thumbnail's address; null draws its first letter; leave out where none have a picture. */
  picture?: string | null;
  /** It is the one open beside the list. */
  selected?: boolean;
  onOpen: () => void;
  /** Onto the button that opens it (a test id, an `aria-label`). */
  openProps?: OpenProps;
  /** At the row's end: its menu (Duplicate, Archive). */
  menu?: React.ReactNode;
}

/** One thing of a library: its thumbnail, its name and a line, opened by a press on them. */
function LibraryRow({
  title,
  line,
  picture,
  selected = false,
  onOpen,
  openProps,
  menu,
  className,
  ...props
}: LibraryRowProps) {
  return (
    <li
      data-slot="library-row"
      data-selected={selected ? "" : undefined}
      className={cn(
        "flex min-h-14 items-center gap-2 border-t px-2 first:border-t-0 sm:px-3",
        selected && "bg-accent",
        className,
      )}
      {...props}
    >
      <Button
        variant="ghost"
        aria-current={selected ? "true" : undefined}
        {...openProps}
        className={cn(
          "h-auto min-h-11 min-w-0 flex-1 justify-start gap-3 px-1 py-2 text-left font-normal whitespace-normal hover:bg-transparent",
          openProps?.className,
        )}
        onClick={onOpen}
      >
        <LibraryPicture src={picture} name={title} className="size-10" />
        <span className="grid min-w-0 gap-0.5">
          <span className="text-sm font-medium break-words">{title}</span>
          {line != null && line !== "" && (
            <span className="text-xs text-muted-foreground">{line}</span>
          )}
        </span>
      </Button>
      {menu}
    </li>
  );
}

/** A catalogue's tiles: two across on a phone, more as the screen widens. */
function LibraryGrid({ className, ...props }: React.ComponentProps<"ul">) {
  return (
    <ul
      data-slot="library-grid"
      className={cn(
        "grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(11rem,1fr))]",
        className,
      )}
      {...props}
    />
  );
}

export interface LibraryTileProps extends Omit<React.ComponentProps<"li">, "title"> {
  /** What it is named by. */
  title: string;
  /** Its price, or what it is: "$45.00". */
  line?: React.ReactNode;
  /** What needs attention about it, beside the line: "2 left", "Draft". The caller's colour. */
  flag?: React.ReactNode;
  /** Its picture's address; null draws its first letter. */
  picture: string | null;
  /** It is the one open beside the catalogue. */
  selected?: boolean;
  onOpen: () => void;
  /** Onto the button that opens it (a test id, an `aria-label`). */
  openProps?: OpenProps;
}

/** One thing of a catalogue: its picture over its name and its price or state. */
function LibraryTile({
  title,
  line,
  flag,
  picture,
  selected = false,
  onOpen,
  openProps,
  className,
  ...props
}: LibraryTileProps) {
  return (
    <li
      data-slot="library-tile"
      data-selected={selected ? "" : undefined}
      className={cn("flex", className)}
      {...props}
    >
      <Button
        variant="ghost"
        aria-current={selected ? "true" : undefined}
        {...openProps}
        className={cn(
          "h-auto w-full flex-col items-stretch justify-start gap-2 rounded-lg border bg-card p-2 text-left font-normal whitespace-normal text-card-foreground",
          selected && "border-primary bg-accent",
          openProps?.className,
        )}
        onClick={onOpen}
      >
        <LibraryPicture src={picture} name={title} className="aspect-square w-full text-2xl" />
        <span className="grid gap-0.5 px-1 pb-1">
          <span className="text-sm font-medium break-words">{title}</span>
          {(line != null || flag != null) && (
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
              {line}
              {flag}
            </span>
          )}
        </span>
      </Button>
    </li>
  );
}

export {
  LibraryFilter,
  LibraryGrid,
  LibraryPicture,
  LibraryRow,
  LibraryRows,
  LibrarySearch,
  LibraryTile,
  LibraryToolbar,
};
