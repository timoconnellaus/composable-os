// Cmd-K command palette: global search (via the SearchAdapter), create actions, navigation and
// preferences. Commands filter locally; search hits come from the adapter as you type, in the
// host's order (people named as typed first, each with what they hold), and once typing pauses
// hits related by meaning follow under their own group, only when words matched something. When
// no record matches, it says "Nobody called …" and offers to add them (U7, U34.6).
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@composable-os/ui/components/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@composable-os/ui/components/dialog";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import {
  BoxIcon,
  Building2Icon,
  CheckSquareIcon,
  KeyboardIcon,
  ListPlusIcon,
  type LucideIcon,
  MessageSquareTextIcon,
  MonitorIcon,
  MoonIcon,
  SunIcon,
  UploadIcon,
  UserIcon,
  UserPlusIcon,
} from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import {
  MAIN_NAV,
  type NavItem,
  NOTIFICATIONS_NAV,
  navItemShown,
  SETTINGS_NAV,
  STATUS_NAV,
} from "#/lib/nav";
import { placeCommands, placeIcon, splitRoute, useMyPlaces } from "#/lib/places";
import {
  type HighlightSegment,
  type SearchAdapter,
  type SearchHit,
  searchAdapter,
} from "#/lib/search-adapter";
import { useDebounced } from "#/lib/use-debounced";
import type { CreateKind, CreateOptions } from "./app-commands.tsx";
import { type Theme, useTheme } from "./theme.tsx";

export interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreate: (kind: CreateKind, options?: CreateOptions) => void;
  onShowShortcuts: () => void;
  isAdmin: boolean;
  /** The nav items' permissions the account holds (the session's): a section needing another is not offered. */
  navPermissions: readonly string[];
  /** Search backend (default: the app's adapter). */
  search?: SearchAdapter;
}

interface PaletteCommand {
  id: string;
  label: string;
  /** Where it is (a tab's place), shown beside the label. */
  hint?: string | null;
  icon: LucideIcon;
  keywords?: string[];
  shortcut?: string;
  run: () => void;
}

/** Hybrid (meaning) search waits for this pause in typing, and this many characters. */
const RELATED_DELAY_MS = 400;
const RELATED_MIN_CHARS = 3;

function matches(command: PaletteCommand, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [command.label, ...(command.keywords ?? [])].some((text) =>
    text.toLowerCase().includes(q),
  );
}

const HIT_ICON: Record<string, LucideIcon> = {
  person: UserIcon,
  organisation: Building2Icon,
  activity: MessageSquareTextIcon,
  task: CheckSquareIcon,
};

/** Highlighted text from search segments: matching words in <mark>, never raw HTML. */
export function Highlighted({ segments }: { segments: HighlightSegment[] }) {
  return (
    <>
      {segments.map((segment, i) =>
        segment.match ? (
          <mark
            // biome-ignore lint/suspicious/noArrayIndexKey: segments are positional and static
            key={i}
            className="rounded-sm bg-yellow-200/70 px-0.5 text-inherit dark:bg-yellow-500/30"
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

function SearchHitItem({ hit, onSelect }: { hit: SearchHit; onSelect: () => void }) {
  const Icon = HIT_ICON[hit.object] ?? BoxIcon;
  return (
    <CommandItem value={`${hit.object}:${hit.id}`} onSelect={onSelect} className="items-start">
      <Icon className="mt-0.5" />
      <div className="grid min-w-0 flex-1">
        <span className="truncate">
          {hit.titleHighlight?.length ? <Highlighted segments={hit.titleHighlight} /> : hit.title}
        </span>
        {hit.holds?.length ? (
          <span className="truncate text-xs text-muted-foreground" data-testid="search-holds">
            {hit.holds.map((h) => h.title ?? h.kind).join(" · ")}
          </span>
        ) : null}
        {hit.snippet?.length ? (
          <span className="truncate text-xs text-muted-foreground" data-testid="search-snippet">
            <Highlighted segments={hit.snippet} />
          </span>
        ) : null}
      </div>
      {hit.subtitle && (
        <span className="ml-auto max-w-[40%] truncate text-xs text-muted-foreground">
          {hit.subtitle}
        </span>
      )}
    </CommandItem>
  );
}

export function CommandPalette({
  open,
  onOpenChange,
  onCreate,
  onShowShortcuts,
  isAdmin,
  navPermissions,
  search = searchAdapter,
}: CommandPaletteProps) {
  const navigate = useNavigate();
  const { setTheme } = useTheme();
  const [query, setQuery] = useState("");
  const debounced = useDebounced(query.trim(), 200);

  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

  const hits = useQuery({
    queryKey: ["search", debounced],
    queryFn: () => search.search(debounced, { limit: 8 }),
    enabled: open && debounced.length > 0,
    staleTime: 10_000,
  });
  // The same search with hits related by meaning, once typing pauses (never per keystroke). The
  // host adds them after the word matches, and none when nothing matched.
  const paused = useDebounced(query.trim(), RELATED_DELAY_MS);
  const related = useQuery({
    queryKey: ["search-related", paused],
    queryFn: () => search.search(paused, { limit: 8, related: true }),
    enabled: open && paused.length >= RELATED_MIN_CHARS,
    staleTime: 30_000,
    retry: false,
  });

  const close = (then: () => void) => () => {
    onOpenChange(false);
    then();
  };
  const go = (item: NavItem): PaletteCommand => ({
    id: `nav:${item.to}`,
    label: item.to === "/" ? "Go to Home" : `Go to ${item.label}`,
    icon: item.icon,
    keywords: [item.label, ...(item.keywords ?? [])],
    run: close(() => navigate({ to: item.to })),
  });

  const create: PaletteCommand[] = [
    {
      id: "create:person",
      label: "New person",
      icon: UserPlusIcon,
      keywords: ["create", "add", "contact"],
      shortcut: "C",
      run: () => onCreate("person"),
    },
    {
      id: "create:organisation",
      label: "New organisation",
      icon: Building2Icon,
      keywords: ["create", "add", "company"],
      run: () => onCreate("organisation"),
    },
    {
      id: "create:task",
      label: "New task",
      icon: ListPlusIcon,
      keywords: ["create", "add", "todo", "follow up"],
      run: () => onCreate("task"),
    },
    {
      id: "import:csv",
      label: "Import CSV",
      icon: UploadIcon,
      keywords: ["import", "upload", "spreadsheet"],
      run: close(() => navigate({ to: "/import" })),
    },
  ];
  // The menu's places, their tabs and Settings → Your business, as the host gives them to this
  // person (`places.mine`, stage 79 step 7); then what no place holds: the machinery (Assistant,
  // Automations, Trash, System status), notifications and Settings' own pages (U16).
  const mine = useMyPlaces();
  const placed = placeCommands(mine.data ?? { places: [], settings: [] });
  const placedRoutes = new Set<string>([
    ...(mine.data?.places ?? []).flatMap((p) =>
      p.tabs.flatMap((t) => t.parts.map((part) => splitRoute(part.route).path)),
    ),
    ...placed.map((c) => splitRoute(c.route).path),
  ]);
  /**
   * A core page's older words (`MAIN_NAV`'s keywords: "contacts" for People), and a settings
   * page's older name and words (`SETTINGS_NAV`: "Notes" for Kinds of note, step 11), so each is
   * still found by the name it had before.
   */
  const olderWords = new Map<string, string[]>([
    ...MAIN_NAV.map((item): [string, string[]] => [item.to as string, item.keywords ?? []]),
    ...SETTINGS_NAV.map((item): [string, string[]] => [
      item.to as string,
      [item.label, ...(item.keywords ?? [])],
    ]),
  ]);
  const nav = [
    ...placed.map(
      (command): PaletteCommand => ({
        id: command.id,
        label: command.kind === "place" ? `Go to ${command.label}` : command.label,
        hint: command.hint,
        icon: placeIcon(command.icon),
        keywords: [
          command.label,
          ...command.keywords,
          ...(olderWords.get(splitRoute(command.route).path) ?? []),
        ],
        run: close(() => navigate({ href: command.route })),
      }),
    ),
    ...[
      ...MAIN_NAV.filter(
        (item) => navItemShown(item, navPermissions) && !placedRoutes.has(item.to),
      ),
      NOTIFICATIONS_NAV,
      ...SETTINGS_NAV.filter((item) => (isAdmin || !item.adminOnly) && !placedRoutes.has(item.to)),
      STATUS_NAV,
    ].map(go),
  ];
  const themeCommand = (theme: Theme, label: string, icon: LucideIcon): PaletteCommand => ({
    id: `theme:${theme}`,
    label,
    icon,
    keywords: ["theme", "appearance", "dark", "light"],
    run: close(() => setTheme(theme)),
  });
  const prefs: PaletteCommand[] = [
    themeCommand("light", "Light theme", SunIcon),
    themeCommand("dark", "Dark theme", MoonIcon),
    themeCommand("system", "System theme", MonitorIcon),
    {
      id: "shortcuts",
      label: "Keyboard shortcuts",
      icon: KeyboardIcon,
      keywords: ["help", "keys", "hotkeys"],
      shortcut: "?",
      run: close(onShowShortcuts),
    },
  ];

  const groups: [string, PaletteCommand[]][] = [
    ["Create", create.filter((c) => matches(c, query))],
    ["Navigate", nav.filter((c) => matches(c, query))],
    ["Preferences", prefs.filter((c) => matches(c, query))],
  ];
  const typed = query.trim();
  // The answer with meaning hits once it is in for what is typed now; the word answer till then.
  const withRelated =
    paused.length >= RELATED_MIN_CHARS && paused === typed && related.data ? related.data : null;
  const answer = debounced ? (withRelated ?? hits.data ?? []) : [];
  const searchHits = answer.filter((hit) => hit.match !== "meaning");
  const relatedHits = searchHits.length > 0 ? answer.filter((hit) => hit.match === "meaning") : [];
  // Searched, and no record has the name: say so in the searcher's words and offer to add them.
  const nobody =
    debounced.length > 0 &&
    debounced === typed &&
    hits.isSuccess &&
    !hits.isFetching &&
    searchHits.length === 0;
  const nothing =
    groups.every(([, list]) => list.length === 0) &&
    searchHits.length === 0 &&
    !nobody &&
    !hits.isFetching;

  const sections: ReactNode[] = [];
  if (searchHits.length > 0) {
    sections.push(
      <CommandGroup key="search" heading="Search results">
        {searchHits.map((hit) => (
          <SearchHitItem
            key={`${hit.object}:${hit.id}`}
            hit={hit}
            onSelect={close(() => navigate({ href: hit.href }))}
          />
        ))}
      </CommandGroup>,
    );
  }
  if (relatedHits.length > 0) {
    if (sections.length) sections.push(<CommandSeparator key="sep:related" />);
    sections.push(
      <CommandGroup key="related" heading="Related by meaning" data-testid="search-related">
        {relatedHits.map((hit) => (
          <SearchHitItem
            key={`related:${hit.object}:${hit.id}`}
            hit={hit}
            onSelect={close(() => navigate({ href: hit.href }))}
          />
        ))}
      </CommandGroup>,
    );
  }
  for (const [heading, list] of groups) {
    if (!list.length) continue;
    if (sections.length) sections.push(<CommandSeparator key={`sep:${heading}`} />);
    sections.push(
      <CommandGroup key={heading} heading={heading}>
        {list.map((command) => (
          <CommandItem key={command.id} value={command.id} onSelect={command.run}>
            <command.icon />
            {command.label}
            {command.hint && (
              <span className="ml-auto truncate text-xs text-muted-foreground">{command.hint}</span>
            )}
            {command.shortcut && <CommandShortcut>{command.shortcut}</CommandShortcut>}
          </CommandItem>
        ))}
      </CommandGroup>,
    );
  }
  // After any command the words matched (typing "settings" is looking for a page, not a person).
  if (nobody) {
    if (sections.length) sections.push(<CommandSeparator key="sep:nobody" />);
    sections.push(
      <CommandGroup key="nobody" heading={`Nobody called ${typed}`} data-testid="search-nobody">
        <CommandItem
          value="create:person-named"
          onSelect={() => onCreate("person", { name: typed })}
        >
          <UserPlusIcon />
          {`Add ${typed} as a new person`}
        </CommandItem>
      </CommandGroup>,
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="top-[20%] translate-y-0 overflow-hidden p-0 sm:max-w-lg"
        showCloseButton={false}
      >
        <DialogHeader className="sr-only">
          <DialogTitle>Command palette</DialogTitle>
          <DialogDescription>Search, or run a command</DialogDescription>
        </DialogHeader>
        <Command
          shouldFilter={false}
          className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-item]]:px-2 [&_[cmdk-item]]:py-2.5"
        >
          <CommandInput
            value={query}
            onValueChange={setQuery}
            placeholder="Search everything, or type a command…"
            aria-label="Search or run a command"
          />
          <CommandList className="max-h-[min(60svh,24rem)]">
            {nothing && <CommandEmpty>{`Nothing matches ${typed}.`}</CommandEmpty>}
            {hits.isFetching && searchHits.length === 0 && (
              <div className="px-4 py-3 text-sm text-muted-foreground">Searching…</div>
            )}
            {sections}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
