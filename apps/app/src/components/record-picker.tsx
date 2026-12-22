// Pick a record by searching for it: `RecordSearch` is the inline search list (used in the merge
// dialog and a record tab's "link one"), `RecordPicker` the same list in a popover behind a button
// (the parent-organisation field). A person or an organisation is searched by name, email or
// domain; any other object by its title field (`record.list`). A hit shows the record's name as
// record pages give it, never its id; two hits of the same name each say when they were added
// (COS-63).
import type { Filter } from "@composable-os/core/client";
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
import { useBusinessPlace } from "#/lib/business-place";
import { callOp } from "#/lib/operations";
import { namingFields, useRecordNames, type When, withRepeatDetails } from "#/lib/record-names";
import { useObjectInfo } from "#/lib/schema";
import { useDebounced } from "#/lib/use-debounced";

/** `person`, `organisation`, or a pack's object searched by its title field. */
export type PickableObject = string;

export interface PickedRecord {
  id: string;
  /** The record's name (never its id). */
  title: string;
  subtitle: string | null;
  /** "Added 3 Dec, 9:14 am", only when another hit has the same name. */
  detail: string | null;
}

/** What a person or organisation hit is read with: its name, its line, when it was added. */
export const PERSON_SEARCH_FIELDS = [
  "displayName",
  "primaryEmail",
  "organisationName",
  "createdAt",
];
export const ORGANISATION_SEARCH_FIELDS = ["name", "primaryDomain", "createdAt"];

/** A hit as read: its own title (null when it has none), the values it is named by, when added. */
export interface RecordHit {
  id: string;
  title: string | null;
  values: Record<string, unknown>;
  subtitle: string | null;
  createdAt: string | null;
}

/** Hits as a list shows them: each one's name (`names`, in order), and "Added …" on repeats. */
export function pickedRecords(
  hits: readonly RecordHit[],
  names: readonly string[],
  when: When = {},
): PickedRecord[] {
  return withRepeatDetails(
    hits.map((hit, i) => ({
      id: hit.id,
      name: names[i] ?? "",
      subtitle: hit.subtitle,
      createdAt: hit.createdAt,
    })),
    when,
  ).map((c) => ({ id: c.id, title: c.name, subtitle: c.subtitle, detail: c.detail }));
}

/**
 * Live records matching `query` (name, email or domain), at most `limit`. A pack's object is
 * searched by its title field and read with the relations an untitled one is named by (`naming`).
 */
export async function searchRecords(
  object: PickableObject,
  query: string,
  limit = 8,
  titleField?: string,
  naming: readonly string[] = [],
): Promise<RecordHit[]> {
  const q = query.trim();
  if (object !== "person" && object !== "organisation") {
    const page = await callOp("record.list", {
      object,
      limit,
      fields: [...(titleField ? [titleField] : []), ...naming],
      ...(q && titleField ? { filter: { field: titleField, op: "contains", value: q } } : {}),
    });
    return page.items.map((r) => ({
      id: r.id,
      title: r.title,
      values: r.values,
      subtitle: null,
      createdAt: r.createdAt,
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
      fields: PERSON_SEARCH_FIELDS,
    });
    return page.items.map((p) => ({
      id: p.id,
      title: p.displayName ?? null,
      values: {},
      subtitle: [p.primaryEmail, p.organisationName].filter(Boolean).join(" · ") || null,
      createdAt: p.createdAt ?? null,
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
    fields: ORGANISATION_SEARCH_FIELDS,
  });
  return page.items.map((o) => ({
    id: o.id,
    title: o.name ?? null,
    values: {},
    subtitle: o.primaryDomain ?? null,
    createdAt: o.createdAt ?? null,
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
  only?: (hits: RecordHit[]) => Promise<RecordHit[]>;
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
  const { object: info } = useObjectInfo(object);
  const { zone } = useBusinessPlace();
  const core = object === "person" || object === "organisation";
  const naming = info && !core ? namingFields(info) : [];
  const results = useQuery({
    queryKey: ["record-search", object, debounced, Boolean(only), naming],
    queryFn: async () => {
      const hits = await searchRecords(object, debounced, 10, titleField, naming);
      return only ? only(hits) : hits;
    },
    enabled: core || Boolean(info),
    staleTime: 5_000,
  });
  const found = (results.data ?? []).filter((r) => !exclude.includes(r.id));
  const names = useRecordNames(info, found);
  const hits = pickedRecords(found, names, { zone });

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
            <span className="grid min-w-0">
              <span className="truncate">{hit.title}</span>
              {hit.detail && (
                <span className="truncate text-xs text-muted-foreground">{hit.detail}</span>
              )}
            </span>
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
