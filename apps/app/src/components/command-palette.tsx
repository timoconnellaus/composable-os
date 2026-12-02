// Cmd-K command palette, the one search across the top (stage 86 Part E, owner's answer 5, U16):
// global search (via the SearchAdapter), create actions, preferences and the places to go to.
// Search hits are grouped by slice: People first, then the person's slices in the product's
// order, each hit saying where it opens ("To pack · opens in Orders", "Opens the event at Who's
// coming"); a pack record opens in its slice (lib/search-slices.ts). "Go to" (slices, places,
// tabs, settings) comes last. Commands filter locally; search hits come from the adapter as you
// type, and hits related by meaning (search.hybrid) are merged in under their own group once
// typing pauses. Words from the app's message file (U32).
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
import { useMessages } from "#/lib/messages";
import {
  MAIN_NAV,
  type NavItem,
  NOTIFICATIONS_NAV,
  navItemShown,
  SETTINGS_NAV,
  STATUS_NAV,
} from "#/lib/nav";
import { placeCommands, placeIcon, splitRoute, useMyPlaces } from "#/lib/places";
import { useSchemaObjects } from "#/lib/schema";
import {
  type HighlightSegment,
  type SearchAdapter,
  type SearchHit,
  searchAdapter,
} from "#/lib/search-adapter";
import { hitGroups, type PlacedHit, placeHits } from "#/lib/search-slices";
import { useDebounced } from "#/lib/use-debounced";
import type { CreateKind } from "./app-commands.tsx";
import { type Theme, useTheme } from "./theme.tsx";

export interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreate: (kind: CreateKind) => void;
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

function SearchHitItem({
  hit,
  hint,
  onSelect,
}: {
  hit: SearchHit;
  /** Where it opens, in words; else the host's subtitle. */
  hint?: string | null;
  onSelect: () => void;
}) {
  const Icon = HIT_ICON[hit.object] ?? BoxIcon;
  const side = hint ?? hit.subtitle;
  return (
    <CommandItem value={`${hit.object}:${hit.id}`} onSelect={onSelect} className="items-start">
      <Icon className="mt-0.5" />
      <div className="grid min-w-0 flex-1">
        <span className="truncate">
          {hit.titleHighlight?.length ? <Highlighted segments={hit.titleHighlight} /> : hit.title}
        </span>
        {hit.snippet?.length ? (
          <span className="truncate text-xs text-muted-foreground" data-testid="search-snippet">
            <Highlighted segments={hit.snippet} />
          </span>
        ) : null}
      </div>
      {side && (
        <span
          className="ml-auto max-w-[45%] truncate text-xs text-muted-foreground"
          data-testid="search-hint"
        >
          {side}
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
  const t = useMessages("app");
  const navigate = useNavigate();
  const { setTheme } = useTheme();
  const [query, setQuery] = useState("");
  const debounced = useDebounced(query.trim(), 200);
  const mine = useMyPlaces();
  const schema = useSchemaObjects();

  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

  const menu = mine.data;
  const objects = schema.data?.objects;
  const hits = useQuery({
    queryKey: ["search", debounced, Boolean(menu), Boolean(objects)],
    queryFn: async () => {
      const found = await search.search(debounced, { limit: 8 });
      // Each hit in its slice, saying where it opens (Part E); as the host answered until the
      // menu and the objects have loaded.
      return menu && objects
        ? placeHits(found, menu, objects)
        : found.map((hit): PlacedHit => ({ ...hit, group: "across", hint: null }));
    },
    enabled: open && debounced.length > 0,
    staleTime: 10_000,
  });
  // Related by meaning: once typing pauses, never per keystroke.
  const paused = useDebounced(query.trim(), RELATED_DELAY_MS);
  const relatedSearch = search.related?.bind(search);
  const related = useQuery({
    queryKey: ["search-related", paused],
    queryFn: () => relatedSearch?.(paused, { limit: 8 }) ?? Promise.resolve([]),
    enabled: open && Boolean(relatedSearch) && paused.length >= RELATED_MIN_CHARS,
    staleTime: 30_000,
    retry: false,
  });

  const close = (then: () => void) => () => {
    onOpenChange(false);
    then();
  };
  const go = (item: NavItem): PaletteCommand => ({
    id: `nav:${item.to}`,
    label: item.to === "/" ? t("search.goToHome") : t("search.goToPlace", { place: item.label }),
    icon: item.icon,
    keywords: [item.label, ...(item.keywords ?? [])],
    run: close(() => navigate({ to: item.to })),
  });

  const create: PaletteCommand[] = [
    {
      id: "create:person",
      label: t("search.newPerson"),
      icon: UserPlusIcon,
      keywords: ["create", "add", "contact"],
      shortcut: "C",
      run: () => onCreate("person"),
    },
    {
      id: "create:organisation",
      label: t("search.newOrganisation"),
      icon: Building2Icon,
      keywords: ["create", "add", "company"],
      run: () => onCreate("organisation"),
    },
    {
      id: "create:task",
      label: t("search.newTask"),
      icon: ListPlusIcon,
      keywords: ["create", "add", "todo", "follow up"],
      run: () => onCreate("task"),
    },
    {
      id: "import:csv",
      label: t("search.importCsv"),
      icon: UploadIcon,
      keywords: ["import", "upload", "spreadsheet"],
      run: close(() => navigate({ to: "/import" })),
    },
  ];
  // The slices, their places and tabs and Settings → Your business, as the host gives them to
  // this person (`places.mine`, stage 79 step 7, stage 86 Part E); then what no place holds: the
  // machinery (Assistant, Automations, Trash, System status), notifications and Settings' own
  // pages (U16).
  const placed = placeCommands(menu ?? { places: [], settings: [] }, {
    settingsOf: (label) => t("search.settingsOf", { label }),
    settingsHint: (group) => t("search.settingsHint", { group }),
    settingsKeywords: [t("search.settingsWord"), t("search.setUpWord")],
  });
  const placedRoutes = new Set<string>([
    ...(menu?.places ?? []).flatMap((p) =>
      p.tabs.flatMap((tab) => tab.parts.map((part) => splitRoute(part.route).path)),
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
        label:
          command.kind === "place"
            ? t("search.goToPlace", { place: command.label })
            : command.label,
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
    themeCommand("light", t("search.lightTheme"), SunIcon),
    themeCommand("dark", t("search.darkTheme"), MoonIcon),
    themeCommand("system", t("search.systemTheme"), MonitorIcon),
    {
      id: "shortcuts",
      label: t("search.shortcuts"),
      icon: KeyboardIcon,
      keywords: ["help", "keys", "hotkeys"],
      shortcut: "?",
      run: close(onShowShortcuts),
    },
  ];

  // "Go to" last (owner's answer 5).
  const groups: [string, PaletteCommand[]][] = [
    [t("search.create"), create.filter((c) => matches(c, query))],
    [t("search.preferences"), prefs.filter((c) => matches(c, query))],
    [t("search.goTo"), nav.filter((c) => matches(c, query))],
  ];
  const searchHits = debounced ? (hits.data ?? []) : [];
  const shown = new Set(searchHits.map((hit) => `${hit.object}:${hit.id}`));
  const relatedHits =
    paused.length >= RELATED_MIN_CHARS && paused === query.trim()
      ? (related.data ?? []).filter((hit) => !shown.has(`${hit.object}:${hit.id}`))
      : [];
  const nothing =
    groups.every(([, list]) => list.length === 0) &&
    searchHits.length === 0 &&
    relatedHits.length === 0 &&
    !hits.isFetching;

  const hintWords = (hit: PlacedHit) =>
    hit.hint ? t(hit.hint.key as Parameters<typeof t>[0], hit.hint.params) : null;
  const sections: ReactNode[] = [];
  for (const group of hitGroups(searchHits, menu ?? { slices: [] })) {
    if (sections.length) sections.push(<CommandSeparator key={`sep:hits:${group.key}`} />);
    const heading =
      group.key === "people" ? t("search.people") : (group.label ?? t("search.across"));
    sections.push(
      <CommandGroup
        key={`hits:${group.key}`}
        heading={heading}
        data-testid={`search-group-${group.key}`}
      >
        {group.hits.map((hit) => (
          <SearchHitItem
            key={`${hit.object}:${hit.id}`}
            hit={hit}
            hint={hintWords(hit)}
            onSelect={close(() => navigate({ href: hit.href }))}
          />
        ))}
      </CommandGroup>,
    );
  }
  if (relatedHits.length > 0) {
    if (sections.length) sections.push(<CommandSeparator key="sep:related" />);
    sections.push(
      <CommandGroup key="related" heading={t("search.related")} data-testid="search-related">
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="top-[20%] translate-y-0 overflow-hidden p-0 sm:max-w-lg"
        showCloseButton={false}
      >
        <DialogHeader className="sr-only">
          <DialogTitle>{t("search.dialog")}</DialogTitle>
          <DialogDescription>{t("search.dialogHelp")}</DialogDescription>
        </DialogHeader>
        <Command
          shouldFilter={false}
          className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-item]]:px-2 [&_[cmdk-item]]:py-2.5"
        >
          <CommandInput
            value={query}
            onValueChange={setQuery}
            placeholder={t("search.placeholder")}
            aria-label={t("search.inputLabel")}
          />
          <CommandList className="max-h-[min(60svh,24rem)]">
            {nothing && <CommandEmpty>{t("search.none")}</CommandEmpty>}
            {hits.isFetching && searchHits.length === 0 && (
              <div className="px-4 py-3 text-sm text-muted-foreground">{t("search.searching")}</div>
            )}
            {sections}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
