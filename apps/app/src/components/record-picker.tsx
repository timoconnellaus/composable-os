// Pick a record by searching for it: `RecordSearch` is the inline search list (used in the merge
// dialog and a record tab's "link one"), `RecordPicker` the same list in a popover behind a button
// (the parent-organisation field). A person or an organisation is searched by name, email or
// domain; any other object by its title field (`record.list`).
import { type Filter, getObject } from "@composable-os/core/client";
import { Button } from "@composable-os/ui/components/button";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@composable-os/ui/components/command";
import { Popover, PopoverContent, PopoverTrigger } from "@composable-os/ui/components/popover";
import { useQuery } from "@tanstack/react-query";
import { ChevronsUpDownIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { callOp } from "#/lib/operations";
import { useDebounced } from "#/lib/use-debounced";

/** `person`, `organisation`, or a pack's object searched by its title field. */
export type PickableObject = string;

export interface PickedRecord {
  id: string;
  title: string;
  subtitle: string | null;
}

/** A record with no title, named by its kind ("Membership"), never by its id (U14). */
export function untitled(object: string): string {
  return getObject(object)?.label ?? "Record";
}

/** Live records matching `query` (name, email or domain), at most `limit`. */

export async function searchRecords(
  object: PickableObject,
  query: string,
  limit = 8,
  titleField?: string,
): Promise<PickedRecord[]> {
  const q = query.trim();
  if (object !== "person" && object !== "organisation") {
    const page = await callOp("record.list", {
      object,
      limit,
      fields: titleField ? [titleField] : [],
      ...(q && titleField ? { filter: { field: titleField, op: "contains", value: q } } : {}),
    });
    return page.items.map((r) => ({
      id: r.id,
      title: r.title ?? untitled(object),
      subtitle: null,
    }));
  }
  if (object === "person") {
    const filter: Filter | undefined = q
      ? {
          or: [
            { field: "displayName", op: "contains", value: q },
            { field: "emails", op: "contains", value: q },
          ],
        }
      : undefined;
    const page = await callOp("person.list", {
      ...(filter ? { filter } : {}),
      limit,
      fields: ["displayName", "primaryEmail", "organisationName"],
    });
    return page.items.map((p) => ({
      id: p.id,
      title: p.displayName ?? "A person",
      subtitle: [p.primaryEmail, p.organisationName].filter(Boolean).join(" · ") || null,
    }));
  }
  const filter: Filter | undefined = q
    ? {
        or: [
          { field: "name", op: "contains", value: q },
          { field: "domains", op: "contains", value: q },
        ],
      }
    : undefined;
  const page = await callOp("organisation.list", {
    ...(filter ? { filter } : {}),
    limit,
    fields: ["name", "primaryDomain"],
  });
  return page.items.map((o) => ({
    id: o.id,
    title: o.name ?? "An organisation",
    subtitle: o.primaryDomain ?? null,
  }));
}

export interface RecordSearchProps {
  object: PickableObject;
  onSelect: (record: PickedRecord) => void;
  /** Ids not offered (e.g. the record itself). */
  exclude?: readonly string[];
  placeholder?: string;
  label: string;
  autoFocus?: boolean;
  /** A pack's object: the field searched (its title field). */
  titleField?: string;
  /** Narrows the hits further, e.g. to the records the person may change (`access.mine`). */
  only?: (hits: PickedRecord[]) => Promise<PickedRecord[]>;
}

export function RecordSearch({
  object,
  onSelect,
  exclude = [],
  placeholder,
  label,
  autoFocus,
  titleField,
  only,
}: RecordSearchProps) {
  const [query, setQuery] = useState("");
  const debounced = useDebounced(query.trim(), 200);
  const results = useQuery({
    queryKey: ["record-search", object, debounced, Boolean(only)],
    queryFn: async () => {
      const hits = await searchRecords(object, debounced, 10, titleField);
      return only ? only(hits) : hits;
    },
    staleTime: 5_000,
  });
  const hits = (results.data ?? []).filter((r) => !exclude.includes(r.id));

  return (
    <Command shouldFilter={false} className="rounded-md border">
      <CommandInput
        value={query}
        onValueChange={setQuery}
        placeholder={
          placeholder ??
          (object === "person"
            ? "Search people…"
            : object === "organisation"
              ? "Search organisations…"
              : "Search…")
        }
        aria-label={label}
        autoFocus={autoFocus}
      />
      <CommandList className="max-h-60">
        {results.isFetching && hits.length === 0 ? (
          <div className="px-3 py-2 text-sm text-muted-foreground">Searching…</div>
        ) : (
          <CommandEmpty>No matches.</CommandEmpty>
        )}
        {hits.map((hit) => (
          <CommandItem key={hit.id} value={hit.id} onSelect={() => onSelect(hit)}>
            <span className="truncate">{hit.title}</span>
            {hit.subtitle && (
              <span className="ml-auto truncate text-xs text-muted-foreground">{hit.subtitle}</span>
            )}
          </CommandItem>
        ))}
      </CommandList>
    </Command>
  );
}

export interface RecordPickerProps {
  object: PickableObject;
  value: { id: string; name: string } | null;
  onChange: (value: { id: string; name: string } | null) => void;
  exclude?: readonly string[];
  id?: string;
  /** Shown when nothing is picked. */
  placeholder: string;
  label: string;
}

export function RecordPicker({
  object,
  value,
  onChange,
  exclude,
  id,
  placeholder,
  label,
}: RecordPickerProps) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex items-center gap-1">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            className="min-w-0 flex-1 justify-between font-normal"
            aria-label={`${label}: ${value?.name ?? "none"}`}
          >
            <span className={value ? "truncate" : "truncate text-muted-foreground"}>
              {value?.name ?? placeholder}
            </span>
            <ChevronsUpDownIcon className="opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[min(22rem,calc(100vw-2rem))] p-0" align="start">
          <RecordSearch
            object={object}
            exclude={exclude}
            label={`Search for ${label.toLowerCase()}`}
            autoFocus
            onSelect={(record) => {
              onChange({ id: record.id, name: record.title });
              setOpen(false);
            }}
          />
        </PopoverContent>
      </Popover>
      {value && (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`Clear ${label.toLowerCase()}`}
          onClick={() => onChange(null)}
        >
          <XIcon />
        </Button>
      )}
    </div>
  );
}
