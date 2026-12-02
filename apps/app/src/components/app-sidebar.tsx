// The sidebar (stage 86 Part C, ADR 1080 decision 3; places since stage 79, ADR 1000): the open
// slice's menu, its Home, its places and "<Slice> settings" last, then, under "Across the
// business", the places across every slice the person's role sees (People, Payments, Reports,
// Settings). On Today, and on a page across the business, it is the places across only. A person
// who sees one slice (a coach, the CRM) has no links across the top: their sidebar is that slice's
// menu with Today first. A place opens its first tab; its other tabs are the strip over the page
// (place-tabs.tsx). Each entry is a job (U1), nothing appears twice (U2), each role sees its own
// (U3), and the machinery is in no entry (U14). A person sees five places of a slice at most (U29,
// per role); anything over is under "More", which opens in place.
//
// On phone widths the sidebar is a drawer; following a link closes it, and each entry is a 44px
// target (U10). Navigation, not a screen kind; its words are the app's message file's (U32).

import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarSeparator,
  useSidebar,
} from "@composable-os/ui/components/sidebar";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { cn } from "@composable-os/ui/lib/utils";
import {
  ChevronDownIcon,
  EllipsisIcon,
  HouseIcon,
  type LucideIcon,
  SettingsIcon,
} from "lucide-react";
import { useState } from "react";
import { useMessages } from "#/lib/messages";
import { type Place, placeIcon, useMyPlaces } from "#/lib/places";
import { pointAt } from "#/lib/point";
import { type MySlice, menuPlaces, type SliceMenu, type SliceWhere } from "#/lib/slice-map";
import { useSliceWhere } from "#/lib/slices";
import { usePendingCount } from "./approvals/hooks.ts";
import { useDuplicateCount } from "./duplicates/hooks.ts";
import { RouteLink } from "./places/route-link.tsx";

/** A count beside an entry: what waits on the page it opens. */
export interface Badge {
  count: number;
  label: string;
  testId: string;
}

/** One entry of the sidebar. */
interface Entry {
  key: string;
  label: string;
  icon: LucideIcon;
  route: string;
  active: boolean;
  testId: string;
  badge?: Badge | undefined;
  /** The place's key when the entry is a place: what Build's preview points at (stage 87). */
  place?: string | undefined;
  /** "More": the slice's places over the five a menu lists (U29), opened in place. */
  more?: Entry[] | undefined;
}

/** "More": the places over the cap, shown under it when opened (open when one is the page). */
function MoreEntries({ entry }: { entry: Entry & { more: Entry[] } }) {
  const { setOpenMobile } = useSidebar();
  const [open, setOpen] = useState(entry.active);
  const shown = open || entry.active;
  return (
    <SidebarMenuItem data-testid={entry.testId}>
      <SidebarMenuButton
        tooltip={entry.label}
        className="max-md:h-11 max-md:text-base"
        aria-expanded={shown}
        onClick={() => setOpen(!shown)}
      >
        <entry.icon />
        <span>{entry.label}</span>
        <ChevronDownIcon
          className={cn("ml-auto transition-transform", shown && "rotate-180")}
          aria-hidden
        />
      </SidebarMenuButton>
      {shown && (
        <SidebarMenuSub>
          {entry.more.map((child) => (
            <SidebarMenuSubItem key={child.key} data-testid={child.testId}>
              <SidebarMenuSubButton asChild isActive={child.active} className="max-md:h-11">
                <RouteLink
                  route={child.route}
                  aria-current={child.active ? "page" : undefined}
                  onClick={() => setOpenMobile(false)}
                >
                  <span>{child.label}</span>
                </RouteLink>
              </SidebarMenuSubButton>
            </SidebarMenuSubItem>
          ))}
        </SidebarMenuSub>
      )}
    </SidebarMenuItem>
  );
}

function EntryLink({ entry }: { entry: Entry }) {
  const { setOpenMobile } = useSidebar();
  const t = useMessages("app");
  if (entry.more) return <MoreEntries entry={{ ...entry, more: entry.more }} />;
  return (
    <SidebarMenuItem
      data-testid={entry.testId}
      {...(entry.place
        ? pointAt({
            kind: "place",
            place: entry.place,
            label: t("frame.inTheMenu", { place: entry.label }),
          })
        : {})}
    >
      <SidebarMenuButton
        asChild
        tooltip={entry.label}
        isActive={entry.active}
        className="max-md:h-11 max-md:text-base"
      >
        <RouteLink
          route={entry.route}
          aria-current={entry.active ? "page" : undefined}
          onClick={() => setOpenMobile(false)}
        >
          <entry.icon />
          <span>{entry.label}</span>
        </RouteLink>
      </SidebarMenuButton>
      {entry.badge?.count ? (
        <SidebarMenuBadge
          className="rounded-full bg-primary text-primary-foreground peer-hover/menu-button:text-primary-foreground peer-data-[active=true]/menu-button:text-primary-foreground"
          aria-label={entry.badge.label}
          data-testid={entry.badge.testId}
        >
          {entry.badge.count > 99 ? "99+" : entry.badge.count}
        </SidebarMenuBadge>
      ) : null}
    </SidebarMenuItem>
  );
}

const holds = (place: Place, ref: string) =>
  place.tabs.some((t) => t.parts.some((p) => p.ref === ref));

/** What the sidebar lists: the slice's own menu (if any) and the places across. */
export interface SidebarMenuModel {
  /** The slice's entries (Home, its places, its settings), or Today and the one slice's. */
  own: Entry[];
  across: Entry[];
}

type BadgeOf = (place: Place) => Badge | undefined;

/**
 * The sidebar's entries for `menu` with the page at `where`: pure, so both shells and the tests
 * read one rule. `words` gives the entries the app names (Home, "<Slice> settings").
 */
export function sidebarModel(
  menu: SliceMenu,
  where: SliceWhere | null,
  words: { home: string; more: string; settingsOf: (slice: string) => string },
  badgeOf: BadgeOf = () => undefined,
): SidebarMenuModel {
  const placeEntry = (place: Place, active: boolean): Entry => ({
    key: place.key,
    label: place.label,
    icon: placeIcon(place.icon),
    route: place.tabs[0]?.parts[0]?.route ?? "/",
    active,
    testId: `place-nav-${place.key}`,
    badge: badgeOf(place),
    place: place.key,
  });
  const placeActive = (place: Place) => where?.place?.key === place.key;
  const settingsEntry = (slice: MySlice): Entry[] =>
    slice.settingsRoute
      ? [
          {
            key: `${slice.key}:settings`,
            label: words.settingsOf(slice.label),
            icon: SettingsIcon,
            route: slice.settingsRoute,
            active:
              where?.kind === "slice" && where.slice.key === slice.key && where.at === "settings",
            testId: `slice-settings-${slice.key}`,
          },
        ]
      : [];
  /** A slice's places as its menu lists them: five at most, the rest under "More" (U29). */
  const placesOf = (slice: MySlice): Entry[] => {
    const { shown, more } = menuPlaces(slice.places);
    const rest = more.map((p) => placeEntry(p, placeActive(p)));
    return [
      ...shown.map((p) => placeEntry(p, placeActive(p))),
      ...(rest.length
        ? [
            {
              key: `${slice.key}:more`,
              label: words.more,
              icon: EllipsisIcon,
              route: rest[0]?.route ?? "/",
              active: rest.some((e) => e.active),
              testId: `slice-more-${slice.key}`,
              more: rest,
            },
          ]
        : []),
    ];
  };
  const across = menu.across.map((p) => placeEntry(p, placeActive(p)));

  // One slice: no links across the top, so Today and the slice's menu are the sidebar.
  if (menu.slices.length < 2) {
    const slice = menu.slices[0];
    const own: Entry[] = [
      ...(menu.landing ? [placeEntry(menu.landing, where?.kind === "landing")] : []),
      ...(slice ? placesOf(slice) : []),
      ...(slice ? settingsEntry(slice) : []),
    ];
    return { own, across };
  }
  if (where?.kind !== "slice") return { own: [], across };
  const { slice } = where;
  const own: Entry[] = [
    {
      key: `${slice.key}:home`,
      label: words.home,
      icon: HouseIcon,
      route: slice.home.route,
      active: where.at === "home",
      testId: `slice-home-${slice.key}`,
    },
    ...placesOf(slice),
    ...settingsEntry(slice),
  ];
  return { own, across };
}

/**
 * A place's count: what waits for the person's OK on the place holding Approvals, else the
 * possible duplicates on the place holding Duplicates.
 */
function badgeOf(
  place: Place,
  pending: number | undefined,
  duplicates: number | undefined,
  words: { approvals: (n: number) => string; duplicates: (n: number) => string },
): Badge | undefined {
  if (holds(place, "approvals")) {
    const count = pending ?? 0;
    return { count, label: words.approvals(count), testId: "approvals-count" };
  }
  if (holds(place, "duplicates")) {
    const count = duplicates ?? 0;
    return { count, label: words.duplicates(count), testId: "duplicates-count" };
  }
  return undefined;
}

/** The full shell's menu, with the counts waiting on Approvals and Duplicates. */
export function AppSidebar({ className }: { className?: string }) {
  const t = useMessages("app");
  const pendingCount = usePendingCount();
  const duplicateCount = useDuplicateCount();
  return (
    <PlacesSidebar
      className={className}
      badgeOf={(place) =>
        badgeOf(place, pendingCount, duplicateCount, {
          approvals: (count) => t("frame.approvalsWaiting", { count }),
          duplicates: (count) => t("frame.duplicatesWaiting", { count }),
        })
      }
    />
  );
}

/**
 * The menu as a sidebar. A fixed-role account's small shell (ADR 0660, stage 79 step 12) shows
 * the same menu with no counts: it reads neither approvals nor duplicates.
 */
export function PlacesSidebar({
  badgeOf: badge = () => undefined,
  className,
}: {
  badgeOf?: BadgeOf;
  className?: string | undefined;
}) {
  const t = useMessages("app");
  const mine = useMyPlaces();
  const where = useSliceWhere();
  const model = mine.data
    ? sidebarModel(
        mine.data,
        where,
        {
          home: t("frame.home"),
          more: t("frame.more"),
          settingsOf: (slice) => t("frame.settingsOf", { slice }),
        },
        badge,
      )
    : null;
  return (
    <Sidebar
      aria-label={t("frame.mainNav")}
      className={cn("pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]", className)}
    >
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu data-testid="places-nav">
              {!model
                ? Array.from({ length: 6 }, (_, i) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: placeholders have no identity.
                    <SidebarMenuItem key={i}>
                      <Skeleton className="h-8 w-full" />
                    </SidebarMenuItem>
                  ))
                : model.own.map((entry) => <EntryLink key={entry.key} entry={entry} />)}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        {model && model.across.length > 0 && (
          <>
            {model.own.length > 0 && <SidebarSeparator className="mx-2" />}
            <SidebarGroup>
              <SidebarGroupLabel className="uppercase tracking-wide">
                {t("frame.across")}
              </SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu data-testid="places-nav-across">
                  {model.across.map((entry) => (
                    <EntryLink key={entry.key} entry={entry} />
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </>
        )}
      </SidebarContent>
    </Sidebar>
  );
}
