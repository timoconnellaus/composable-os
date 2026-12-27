// Search (ADR 2700, U16): one box over everything the person may open. What
// is found, in order: people and other records, pages, settings, then something to add and the
// app's own pages no menu holds. A page is found by its name, its area and the names it had before.
// Each result says where it lives. Empty, it lists what was opened lately on this page. Records
// related by meaning (search.hybrid) come last under their own heading, once typing pauses.
//
// The menu's own pages are the host's answer (`places.mine`), so nothing a role may not open is
// found. Records are asked of the host only in the full shell: a fixed role is refused search, so
// it finds its pages (`records: null`).
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@composable-os/ui/components/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@composable-os/ui/components/dialog";
import { named } from "@composable-os/ui/lib/cos-name";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import {
  BoxIcon,
  Building2Icon,
  CheckSquareIcon,
  type LucideIcon,
  MessageSquareTextIcon,
  PlusIcon,
  SettingsIcon,
  UserIcon,
} from "lucide-react";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { moveState, openedLately } from "#/lib/back-trail";
import { olderNames } from "#/lib/nav-unplaced";
import { placeIcon } from "#/lib/places";
import { usePreloadLit } from "#/lib/preload-href";
import type { HighlightSegment, SearchAdapter, SearchHit } from "#/lib/search-adapter";
import {
  areaAt,
  areaOfRecord,
  findResults,
  locationOf,
  type MySide,
  onePerAddress,
  type SideResult,
  sideAt,
  sideResults,
} from "#/lib/side";
import { useDebounced } from "#/lib/use-debounced";
import type { CreateKind } from "../app-commands.tsx";
import { Searching } from "../searching.tsx";

/** As many as are shown; records leave room for a page of the same name. */
const MAX_RESULTS = 8;
const MAX_RECORDS_BESIDE_PAGES = 5;
const RELATED_DELAY_MS = 400;
const RELATED_MIN_CHARS = 3;

const RECORD_ICON: Record<string, LucideIcon> = {
  person: UserIcon,
  organisation: Building2Icon,
  activity: MessageSquareTextIcon,
  task: CheckSquareIcon,
};

const people = (hits: readonly SearchHit[]) => [
  ...hits.filter((h) => h.object === "person"),
  ...hits.filter((h) => h.object !== "person"),
];

/** Highlighted text from search segments: matching words in <mark>, never raw HTML. */
function Highlighted({ segments }: { segments: HighlightSegment[] }) {
  return (
    <>
      {segments.map((segment, i) =>
        segment.match ? (
          <mark
            // biome-ignore lint/suspicious/noArrayIndexKey: segments are positional and static
            key={i}
            className="rounded-sm bg-warning-border/50 px-0.5 text-inherit"
          >
            {segment.text}
          </mark>
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: segments are positional and static
          <span key={i}>{segment.text}</span>
        ),
      )}
    </>
  );
}

function Row({
  value,
  icon: Icon,
  hint,
  onSelect,
  children,
}: {
  value: string;
  icon: LucideIcon;
  hint?: string | null | undefined;
  onSelect: () => void;
  children: ReactNode;
}) {
  return (
    <CommandItem
      value={value}
      onSelect={onSelect}
      className="min-h-11 gap-2.5 rounded-lg px-2.5 py-1.5"
      {...named("part", "side-search-result")}
    >
      <Icon />
      <span className="grid min-w-0 flex-1">{children}</span>
      {hint && (
        <span className="max-w-[45%] shrink-0 truncate text-xs text-muted-foreground">{hint}</span>
      )}
    </CommandItem>
  );
}

export function SideSearch({
  open,
  onOpenChange,
  side,
  records,
  others = [],
  placeholder,
  onCreate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Null while the menu is being read. */
  side: MySide | null;
  /** Where records are asked for; null for an account the host refuses search. */
  records: SearchAdapter | null;
  /** What no menu holds (Trash, System status), found last. */
  others?: readonly SideResult[];
  placeholder: string;
  /** Core's own dialogs, for what Add makes with one. */
  onCreate?: (kind: CreateKind) => void;
}) {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const typed = query.trim();
  const debounced = useDebounced(typed, 200);
  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

  const hits = useQuery({
    queryKey: ["search", debounced],
    queryFn: () => records?.search(debounced, { limit: MAX_RESULTS }) ?? [],
    enabled: open && records !== null && debounced.length > 0,
    staleTime: 10_000,
  });
  // Slower than the search by words, so asked for once typing pauses and never per keystroke.
  const paused = useDebounced(typed, RELATED_DELAY_MS);
  const related = useQuery({
    queryKey: ["search-related", paused],
    queryFn: () => records?.related?.(paused, { limit: MAX_RESULTS }) ?? [],
    enabled: open && Boolean(records?.related) && paused.length >= RELATED_MIN_CHARS,
    staleTime: 30_000,
    retry: false,
  });
  const known = useMemo(
    () => onePerAddress([...(side ? sideResults(side, olderNames) : []), ...others]),
    [side, others],
  );
  const order: Record<SideResult["kind"], number> = { page: 0, settings: 1, add: 2, other: 3 };
  const pages = findResults(known, typed).sort((a, b) => order[a.kind] - order[b.kind]);
  // While the next words are asked for, only what still answers them stays: Enter opens the first.
  const answers = (hit: SearchHit) =>
    debounced === typed || hit.title.toLowerCase().includes(typed.toLowerCase());
  const found = typed && debounced ? people(hits.data ?? []).filter(answers) : [];
  const failed = typed !== "" && ((hits.isError && !hits.isFetching) || hits.isPaused);
  const shownRecords = found.slice(
    0,
    Math.max(MAX_RECORDS_BESIDE_PAGES, MAX_RESULTS - pages.length),
  );
  const shownPages = pages.slice(0, MAX_RESULTS - shownRecords.length);
  const listed = new Set(found.map((hit) => `${hit.object}:${hit.id}`));
  const shownRelated =
    paused === typed && paused.length >= RELATED_MIN_CHARS
      ? (related.data ?? []).filter((hit) => !listed.has(`${hit.object}:${hit.id}`))
      : [];
  const lately = typed ? [] : openedLately();
  const waiting =
    records !== null &&
    typed !== "" &&
    (hits.isFetching ||
      related.isFetching ||
      debounced !== typed ||
      (Boolean(records.related) && typed.length >= RELATED_MIN_CHARS && paused !== typed));
  const count = shownRecords.length + shownPages.length;

  const lit = usePreloadLit((value) => {
    if (!open) return undefined;
    const hit = [...shownRecords, ...shownRelated].find((h) => `${h.object}:${h.id}` === value);
    if (hit) return hit.href;
    const page = shownPages.find((p) => p.id === value);
    // What Add makes in a dialog opens no page.
    if (page)
      return page.add?.create && onCreate
        ? undefined
        : (page.add?.route ?? page.route ?? undefined);
    return lately.find((step) => `lately:${step.href}` === value)?.href;
  });

  const go = (href: string) => {
    onOpenChange(false);
    void navigate({ href, state: moveState({ fresh: true }) });
  };
  const pick = ({ add, run, route }: SideResult) => {
    if (add?.create && onCreate) {
      onOpenChange(false);
      onCreate(add.create);
    } else if (add?.route) {
      onOpenChange(false);
      void navigate({ href: add.route, state: moveState({ fresh: true, add: add.form }) });
    } else if (run) {
      onOpenChange(false);
      run();
    } else if (route) go(route);
  };
  const hint = (href: string) => {
    if (!side) return null;
    const where = sideAt(side, locationOf(href));
    return where?.kind === "settings" ? "Settings" : areaOfRecord(side, href);
  };
  const iconAt = (href: string) => {
    if (!side) return BoxIcon;
    const at = locationOf(href);
    if (at.pathname.startsWith("/people/")) return UserIcon;
    if (sideAt(side, at)?.kind === "settings") return SettingsIcon;
    const area = areaAt(side, at)?.area;
    return area ? placeIcon(area.icon) : BoxIcon;
  };
  const record = (hit: SearchHit) => (
    <Row
      key={`${hit.object}:${hit.id}`}
      value={`${hit.object}:${hit.id}`}
      icon={RECORD_ICON[hit.object] ?? BoxIcon}
      hint={hit.subtitle ?? hint(hit.href)}
      onSelect={() => go(hit.href)}
    >
      <span className="truncate font-medium">
        {hit.titleHighlight?.length ? <Highlighted segments={hit.titleHighlight} /> : hit.title}
      </span>
      {hit.snippet?.length ? (
        <span
          className="truncate text-xs text-muted-foreground"
          {...named("part", "search-snippet")}
        >
          <Highlighted segments={hit.snippet} />
        </span>
      ) : null}
    </Row>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="block translate-y-0 overflow-hidden p-0 desk:top-16 desk:rounded-[0.875rem] desk:sm:max-w-150 phone:top-0 phone:max-w-full phone:rounded-t-none phone:rounded-b-2xl phone:pt-[env(safe-area-inset-top)]"
        showCloseButton={false}
      >
        <DialogHeader className="sr-only">
          <DialogTitle>Search</DialogTitle>
          <DialogDescription>{placeholder}</DialogDescription>
        </DialogHeader>
        <Command
          {...lit}
          shouldFilter={false}
          className="[&_[data-slot=command-input-wrapper]]:h-13 [&_[data-slot=command-input-wrapper]]:px-4 [&_[data-slot=command-input]]:h-13 [&_[data-slot=command-input]]:text-base"
        >
          <CommandInput
            value={query}
            onValueChange={setQuery}
            placeholder={placeholder}
            aria-label="Search"
          />
          <CommandList
            label="Results"
            className="max-h-[min(70svh,28rem)] [&_[data-slot=command-group]]:p-1.5"
          >
            {typed === "" && lately.length > 0 && (
              <CommandGroup heading="Opened lately">
                {lately.map((step) => (
                  <Row
                    key={step.href}
                    value={`lately:${step.href}`}
                    icon={iconAt(step.href)}
                    hint={hint(step.href)}
                    onSelect={() => go(step.href)}
                  >
                    <span className="truncate font-medium">{step.label}</span>
                  </Row>
                ))}
              </CommandGroup>
            )}
            {count > 0 && (
              <CommandGroup>
                {shownRecords.map(record)}
                {shownPages.map((result) => (
                  <Row
                    key={result.id}
                    value={result.id}
                    icon={
                      result.kind === "add"
                        ? PlusIcon
                        : result.icon === "settings"
                          ? SettingsIcon
                          : placeIcon(result.icon)
                    }
                    hint={result.hint}
                    onSelect={() => pick(result)}
                  >
                    <span className="truncate font-medium">{result.label}</span>
                  </Row>
                ))}
              </CommandGroup>
            )}
            {shownRelated.length > 0 && (
              <CommandGroup heading="Related by meaning" {...named("part", "search-related")}>
                {shownRelated.map(record)}
              </CommandGroup>
            )}
            {failed && (
              <p className="px-4 py-5 text-sm text-muted-foreground" role="status">
                Couldn't search people and records. Try again.
              </p>
            )}
            {typed !== "" && count === 0 && shownRelated.length === 0 && !failed && waiting && (
              <Searching />
            )}
            {typed !== "" && count === 0 && shownRelated.length === 0 && !failed && !waiting && (
              <p className="px-4 py-5 text-sm text-muted-foreground" role="status">
                {records
                  ? "Nothing by that name. Try part of the name or a phone number."
                  : "No page by that name."}
              </p>
            )}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
