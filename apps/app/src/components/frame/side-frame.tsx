// The one side menu's frame (ADR 2700), for a business whose product has one: packages/ui's side shell
// (packages/ui/src/components/side-shell.tsx) with the person's menu in it.
//
// - Down the side: the areas. Pressing one opens its first page and shows its pages under it; its
//   arrow shows them and goes nowhere. The area you are in is always open. Two levels, never a
//   third: a page of several things has them as tabs over it. Settings is at the foot, and has a
//   menu of its own in the same place, with the way back over it.
// - Across the top: the business's name, search, Add, then Build, Ask AI, notices and the account.
// - On a phone: the open area's pages in a row under the bar, and up to five places along the foot,
//   the last of them Menu, which holds everything else.
// - Over a page: its area's settings, beside its own actions, and the way back to where you were.
//
// Navigation, not a screen kind. What is in it is the host's answer (`places.mine`'s `side`);
// nothing here decides it.
import { Button } from "@composable-os/ui/components/button";
import { PageBack, PageFrameContext } from "@composable-os/ui/components/page-layout";
import {
  FootBar,
  FootBarItem,
  SideArea,
  SideBack,
  SideBackMark,
  SideCount,
  SideHeading,
  SideItem,
  SideMenuPanel,
  SidePage,
  SidePageRow,
  SidePages,
  SidePageTab,
  SideShell,
  SideToggle,
  SideTopBar,
} from "@composable-os/ui/components/side-shell";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { COS_ATTRIBUTE, cosName, named } from "@composable-os/ui/lib/cos-name";
import { useMatches, useRouterState } from "@tanstack/react-router";
import { MenuIcon, SearchIcon, SettingsIcon } from "lucide-react";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { sameAddress, useKeepTrail, useTrail, useWayBack } from "#/lib/back-trail";
import { olderNames } from "#/lib/nav-unplaced";
import { type Place, placeIcon, useWhere } from "#/lib/places";
import {
  areaAt,
  areaRoute,
  locationOf,
  type MySide,
  type MySideArea,
  pageName,
  pageRoute,
  type SideWhere,
  sideAt,
} from "#/lib/side";
import { screenNameOf, useSliceWhere, useToday, waitingByArea } from "#/lib/slices";
// A pack's screen draws its head from the base layer's own copy of the page parts, which has its
// own context: the frame's words reach both.
import { PageFrameContext as BlockPageFrameContext } from "../../../../../blocks/ui-page-layout/page-layout.tsx";
import { HrefLink } from "../href-link.tsx";
import type { Badge } from "../places/place-badges.ts";
import { useProductName } from "../product-name.ts";
import { MenuLink } from "./menu-link.tsx";
import { PageViews } from "./page-views.tsx";

const MENU_ID = "phone-menu";
const FOOT_MENU = cosName("part", "foot-menu");

/** Where the open page is in the menu: its own place, else the one the person came from. */
export function useSideWhere(side: MySide | null): SideWhere | null {
  const href = useRouterState({ select: (s) => s.location.href });
  const beside = useWhere();
  const trail = useTrail();
  if (!side) return null;
  const own = sideAt(side, locationOf(href));
  if (own) return own;
  // A screen on a record is where the screens beside it are (a class's levels, ADR 2071).
  const area = side.areas.find((a) => a.pages.some((p) => p.key === beside?.place.key));
  const page = area?.pages.find((p) => p.key === beside?.place.key);
  const tab = page?.tabs.find((t) => t.key === beside?.tab.key);
  if (beside && !beside.exact && area && page && tab) {
    return { kind: "area", area, page, tab, exact: false };
  }
  for (const step of [...trail].reverse()) {
    const from = areaAt(side, locationOf(step.href));
    if (from) return { ...from, exact: false };
  }
  return null;
}

/** What waits in an area: a number where it is the rows found there, else only that something does. */
interface Waits {
  count: number;
  some: boolean;
}

const countShown = (count: number): string => (count > 99 ? "99+" : `${count}`);

/** An area's accessible name: its words, and what waits in it. */
function nameOf(area: MySideArea, waits: Waits): string | undefined {
  if (waits.count > 0) return `${area.label}, ${countShown(waits.count)} waiting`;
  return waits.some ? `${area.label}, something waiting` : undefined;
}

function Waiting({ waits }: { waits: Waits }) {
  if (waits.count > 0) {
    return (
      <SideCount className="ml-auto" aria-hidden>
        {countShown(waits.count)}
      </SideCount>
    );
  }
  return waits.some ? (
    <span aria-hidden className="ml-auto size-1.75 shrink-0 rounded-full bg-attention" />
  ) : null;
}

interface MenuProps {
  side: MySide;
  where: SideWhere | null;
  waitsIn: (area: MySideArea) => Waits;
  /** The test ids' start: the menu down the side and the phone's are both in the page. */
  id: "side" | "menu";
}

function AreaLink({
  area,
  where,
  waits,
  id,
  arrow = false,
}: {
  area: MySideArea;
  where: SideWhere | null;
  waits: Waits;
  id: MenuProps["id"];
  /** Room for the arrow over its end. */
  arrow?: boolean;
}) {
  const Icon = placeIcon(area.icon);
  const here = where?.kind === "area" && where.area.key === area.key;
  return (
    <SideItem asChild open={here} className={arrow ? "pr-9" : undefined}>
      <MenuLink
        route={areaRoute(area)}
        current={here && area.pages.length === 1}
        aria-label={nameOf(area, waits)}
        {...named("part", `${id}-area-${area.key}`)}
      >
        <Icon aria-hidden />
        <span className="min-w-0 truncate">{area.label}</span>
        {/* A space, so what is read by eye ("Today 3") starts the accessible name. */}{" "}
        <Waiting waits={waits} />
      </MenuLink>
    </SideItem>
  );
}

function PageLinks({ area, where, id }: Pick<MenuProps, "where" | "id"> & { area: MySideArea }) {
  return (
    <SidePages aria-label={area.label}>
      {area.pages.map((page) => (
        <li key={page.key}>
          <SidePage asChild>
            <MenuLink
              route={pageRoute(page)}
              current={where?.kind === "area" && where.page.key === page.key}
              {...named("part", `${id}-page-${page.key}`)}
            >
              {page.label}
            </MenuLink>
          </SidePage>
        </li>
      ))}
    </SidePages>
  );
}

/** The areas down the side of a desk, their pages under each that is open. */
function DeskAreas({
  side,
  where,
  waitsIn,
  id,
  shown,
  toggle,
}: MenuProps & {
  /** The areas an arrow opened: the frame's, so they are as they were after the settings menu. */
  shown: ReadonlySet<string>;
  toggle: (key: string) => void;
}) {
  const here = where?.kind === "area" ? where.area.key : null;
  return (
    <ul {...named("part", "side-areas")}>
      {side.areas.map((area) => {
        const many = area.pages.length > 1;
        const current = here === area.key;
        const open = many && (current || shown.has(area.key));
        return (
          <SideArea
            key={area.key}
            line={area.line}
            item={
              <AreaLink
                area={area}
                where={where}
                waits={waitsIn(area)}
                id={id}
                arrow={many && !current}
              />
            }
            toggle={
              many && !current ? (
                <SideToggle
                  open={open}
                  aria-label={`Show what is in ${area.label}`}
                  {...named("part", `side-toggle-${area.key}`)}
                  onClick={() => toggle(area.key)}
                />
              ) : undefined
            }
            pages={open ? <PageLinks area={area} where={where} id={id} /> : undefined}
          />
        );
      })}
    </ul>
  );
}

function SettingsLink({ side, id }: { side: MySide; id: MenuProps["id"] }) {
  if (!side.settings) return null;
  return (
    <SideItem asChild>
      <MenuLink route={side.settings.route} {...named("part", `${id}-settings`)}>
        <SettingsIcon aria-hidden />
        Settings
      </MenuLink>
    </SideItem>
  );
}

/** The settings menu, in the menu's place: the way back, then its groups. */
function SettingsLines({ side, where, id }: Omit<MenuProps, "waitsIn">) {
  const { settings } = side;
  if (!settings) return null;
  const first = side.areas[0];
  return (
    <>
      <SideBack asChild>
        <MenuLink route={first ? areaRoute(first) : "/"} {...named("part", `${id}-back`)}>
          <SideBackMark />
          {settings.back}
        </MenuLink>
      </SideBack>
      {settings.groups.map((group) => (
        <section key={group.label} aria-label={group.label}>
          <SideHeading>{group.label}</SideHeading>
          <ul>
            {group.entries.map((entry) => (
              <li key={entry.route}>
                <SideItem asChild className="font-normal">
                  <MenuLink
                    route={entry.route}
                    current={where?.kind === "settings" && where.route === entry.route}
                  >
                    {entry.label}
                  </MenuLink>
                </SideItem>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

/** Everything, in a phone's Menu: the areas with their pages, Settings, and the bar's own tools. */
function PhoneMenu({
  side,
  where,
  waitsIn,
  tools,
  onGone,
  onEscape,
}: Omit<MenuProps, "id"> & {
  tools?: ReactNode;
  /** Something in it was pressed: it goes, and what was opened takes the focus. */
  onGone: (pathname?: string) => void;
  onEscape: () => void;
}) {
  const box = useRef<HTMLElement>(null);
  useEffect(() => box.current?.focus({ preventScroll: true }), []);
  const settings = where?.kind === "settings";
  return (
    <SideMenuPanel
      ref={box}
      id={MENU_ID}
      tabIndex={-1}
      aria-label={settings ? "Settings" : "Everything"}
      className="outline-none"
      {...named("part", "phone-menu")}
      onKeyDown={(event) => {
        if (event.key === "Escape") onEscape();
      }}
      // A link to the page that is open changes no address: the menu closes all the same.
      onClick={(event) => {
        const link = (event.target as HTMLElement).closest("a");
        if (link) onGone(link.pathname);
      }}
    >
      {settings ? (
        <SettingsLines side={side} where={where} id="menu" />
      ) : (
        <>
          <ul>
            {side.areas.map((area) => {
              const Icon = placeIcon(area.icon);
              const waits = waitsIn(area);
              return (
                <SideArea
                  key={area.key}
                  line={area.line}
                  item={
                    area.pages.length > 1 ? (
                      <SideHeading size="area" aria-label={nameOf(area, waits)}>
                        <Icon aria-hidden />
                        {area.label} <Waiting waits={waits} />
                      </SideHeading>
                    ) : (
                      <AreaLink area={area} where={where} waits={waits} id="menu" />
                    )
                  }
                  pages={
                    area.pages.length > 1 ? (
                      <PageLinks area={area} where={where} id="menu" />
                    ) : undefined
                  }
                />
              );
            })}
          </ul>
          {side.settings && (
            <div className="mt-2 border-t border-topbar-foreground/10 pt-2">
              <SettingsLink side={side} id="menu" />
            </div>
          )}
          {tools && (
            // biome-ignore lint/a11y/noStaticElementInteractions: the buttons inside are what is pressed.
            // biome-ignore lint/a11y/useKeyWithClickEvents: the buttons inside handle their own keys.
            <div
              className="mt-2 flex flex-wrap gap-2 border-t border-topbar-foreground/10 pt-2 empty:hidden [&_[data-variant=ghost]]:hover:bg-topbar-muted [&_[data-variant=ghost]]:hover:text-topbar-foreground [&>*]:min-h-11"
              onClick={() => onGone()}
            >
              {tools}
            </div>
          )}
        </>
      )}
    </SideMenuPanel>
  );
}

/** On a phone, the open area's pages in a row, the open one in view; in Settings, the way to its menu. */
function PageRow({ where, onMenu }: { where: SideWhere | null; onMenu: () => void }) {
  const row = useRef<HTMLElement>(null);
  const current = where?.kind === "area" ? where.page.key : null;
  useEffect(() => {
    if (!current) return;
    row.current
      ?.querySelector<HTMLElement>('[aria-current="page"]')
      ?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [current]);
  if (where?.kind === "settings") {
    return (
      <SidePageRow aria-label="Settings">
        <SidePageTab onClick={onMenu} {...named("part", "settings-row")}>
          <SideBackMark />
          Settings
        </SidePageTab>
      </SidePageRow>
    );
  }
  if (where?.kind !== "area" || !where.exact || where.area.pages.length < 2) return null;
  return (
    <SidePageRow ref={row} aria-label={where.area.label} {...named("part", "page-row")}>
      {where.area.pages.map((page) => (
        <SidePageTab key={page.key} asChild>
          <MenuLink
            route={pageRoute(page)}
            current={page.key === where.page.key}
            {...named("part", `row-page-${page.key}`)}
          >
            {page.label}
          </MenuLink>
        </SidePageTab>
      ))}
    </SidePageRow>
  );
}

/** Along the foot of a phone: the role's four or five, the last Menu when there is more. */
function PhoneFoot({
  side,
  where,
  waitsIn,
  open,
  onMenu,
}: Omit<MenuProps, "id"> & { open: boolean; onMenu: () => void }) {
  const areas = side.bar.flatMap((key) => side.areas.find((a) => a.key === key) ?? []);
  const here = where?.kind === "area" ? where.area.key : null;
  const elsewhere = where !== null && !areas.some((a) => a.key === here);
  const more = side.areas.some((a) => {
    const waits = waitsIn(a);
    return !areas.includes(a) && (waits.some || waits.count > 0);
  });
  return (
    <FootBar aria-label="Main" {...named("part", "foot-bar")}>
      {areas.map((area) => {
        const Icon = placeIcon(area.icon);
        const waits = waitsIn(area);
        const current = !open && area.key === here;
        return (
          <FootBarItem
            key={area.key}
            icon={<Icon aria-hidden />}
            label={area.label}
            current={current}
            waiting={waits.some || waits.count > 0}
          >
            <MenuLink
              route={areaRoute(area)}
              current={current}
              aria-label={nameOf(area, waits)}
              {...named("part", `foot-${area.key}`)}
            />
          </FootBarItem>
        );
      })}
      {side.more && (
        <FootBarItem
          icon={<MenuIcon aria-hidden />}
          label="Menu"
          current={open || elsewhere}
          waiting={more}
          aria-expanded={open}
          aria-controls={open ? MENU_ID : undefined}
          aria-label={more ? "Menu, something waiting" : undefined}
          onClick={onMenu}
          data-cos={FOOT_MENU}
        />
      )}
    </FootBar>
  );
}

/** What the frame's page heads show: the menu's name, its area's settings, the way back (page-layout.tsx). */
function PageFrame({ where, children }: { where: SideWhere | null; children: ReactNode }) {
  const settings = where?.kind === "area" && where.exact ? where.area.settings : null;
  const wayBack = useWayBack(() => null);
  const href = wayBack?.href;
  const label = wayBack?.label;
  const route = settings?.route;
  const words = settings?.label;
  const page = where?.kind === "area" && where.exact ? where.page : null;
  const tab = where?.kind === "area" ? where.tab : null;
  const at = useRouterState({ select: (s) => s.location.href });
  const drawn = useMatches({ select: (matches) => matches.at(-1)?.pathname });
  const next = useMemo(
    () => ({
      name: page && tab ? pageName(page, tab, locationOf(at), olderNames) : null,
      views: page?.views && tab ? <PageViews page={page} open={tab} at={locationOf(at)} /> : null,
    }),
    [at, page, tab],
  );
  // The address changes before the page does: the page that is leaving keeps its name and views.
  const kept = useRef(next);
  if (drawn && sameAddress(drawn, locationOf(at).pathname)) kept.current = next;
  const { name, views } = kept.current;
  const value = useMemo(
    () => ({
      ...(name ? { name } : {}),
      ...(views ? { views } : {}),
      ...(route && words
        ? {
            settings: (
              <Button
                asChild
                variant="ghost"
                className="desk:px-2 text-muted-foreground phone:size-11 phone:px-0"
              >
                <MenuLink route={route} aria-label={words} {...named("part", "area-settings")}>
                  <SettingsIcon />
                  <span className="phone:hidden">{words}</span>
                </MenuLink>
              </Button>
            ),
          }
        : {}),
      ...(href && label
        ? {
            back: (
              <PageBack asChild>
                <HrefLink href={href}>{label}</HrefLink>
              </PageBack>
            ),
          }
        : {}),
    }),
    [href, label, name, route, views, words],
  );
  return (
    <PageFrameContext.Provider value={value}>
      <BlockPageFrameContext.Provider value={value}>{children}</BlockPageFrameContext.Provider>
    </PageFrameContext.Provider>
  );
}

/** What the search box says: what it finds for this person. */
export function searchWords(side: MySide | null, records: boolean): string {
  if (!records) return "Search pages";
  return side?.settings ? "Search people, pages and settings" : "Search people and pages";
}

export interface SideFrameProps {
  /** Null while the menu is being read: the frame draws its own placeholders. */
  side: MySide | null;
  /** The business's name (Settings' organisation name), when the person may read it. */
  businessName?: string | null | undefined;
  searchPlaceholder: string;
  onSearch: () => void;
  add?: ReactNode;
  build?: ReactNode;
  askAI?: ReactNode;
  review?: ReactNode;
  notificationBell?: ReactNode;
  userMenu: ReactNode;
  /** In a phone's Menu: what its bar has no room for. */
  tools?: ReactNode;
  badgeOf?: (place: Place) => Badge | undefined;
  banner?: ReactNode;
  placeTabs?: ReactNode;
  children: ReactNode;
  mainProps?: Record<string, unknown>;
}

const NOTHING: Waits = { count: 0, some: false };

export function SideFrame({
  side,
  businessName,
  searchPlaceholder,
  onSearch,
  add,
  build,
  askAI,
  review,
  notificationBell,
  userMenu,
  tools,
  badgeOf = () => undefined,
  banner,
  placeTabs,
  children,
  mainProps,
}: SideFrameProps) {
  const productName = useProductName();
  useKeepTrail(side);
  const where = useSideWhere(side);
  const today = useToday();
  const waiting = waitingByArea(today.data?.items ?? [], side?.areas ?? []);
  const waitsIn = (area: MySideArea): Waits => {
    const counted = area.pages.map((page) => badgeOf(page)).find((badge) => badge?.count);
    if (counted) return { count: counted.count, some: true };
    return waiting.get(area.key) ? { count: 0, some: true } : NOTHING;
  };
  // The page's element name (ADR 1331) is its place's, whichever menu is drawn.
  const screen = screenNameOf(useSliceWhere().where);

  const [menu, setMenu] = useState(false);
  const href = useRouterState({ select: (s) => s.location.href });
  // biome-ignore lint/correctness/useExhaustiveDependencies: closed by every move.
  useEffect(() => setMenu(false), [href]);
  const closeMenu = () => {
    setMenu(false);
    document.querySelector<HTMLElement>(`[${COS_ATTRIBUTE}="${FOOT_MENU}"]`)?.focus();
  };

  // Another tab of the same page is no change of page (`useFocusOnNavigate`): its title is focused.
  const gone = (pathname?: string) => {
    setMenu(false);
    if (pathname !== window.location.pathname) return;
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>("[data-page-title]")?.focus({ preventScroll: true }),
    );
  };
  const [shown, setShown] = useState<ReadonlySet<string>>(new Set());
  const toggle = (key: string) =>
    setShown((was) => {
      const next = new Set(was);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  const settings = where?.kind === "settings";
  const panel = !side ? (
    <SideMenuPanel aria-label="Main" aria-busy {...named("part", "side-menu")}>
      <div className="grid gap-1.5 p-1">
        {Array.from({ length: 7 }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: placeholders have no identity.
          <Skeleton key={i} className="h-7 w-full bg-topbar-foreground/10" />
        ))}
      </div>
    </SideMenuPanel>
  ) : settings ? (
    <SideMenuPanel key="settings" aria-label="Settings" {...named("part", "side-menu")}>
      <SettingsLines side={side} where={where} id="side" />
    </SideMenuPanel>
  ) : (
    <SideMenuPanel
      key="main"
      aria-label="Main"
      {...named("part", "side-menu")}
      foot={side.settings ? <SettingsLink side={side} id="side" /> : undefined}
    >
      <DeskAreas
        side={side}
        where={where}
        waitsIn={waitsIn}
        id="side"
        shown={shown}
        toggle={toggle}
      />
    </SideMenuPanel>
  );

  return (
    <SideShell
      className="min-h-0 min-w-0 flex-1 phone:h-dvh desk:h-dvh"
      topBar={
        <SideTopBar
          className="@container box-content pt-[env(safe-area-inset-top)] [&_[data-variant=ghost]]:hover:bg-topbar-muted [&_[data-variant=ghost]]:hover:text-topbar-foreground"
          {...named("part", "app-header")}
          businessName={businessName?.trim() || productName}
          search={
            <Button
              variant="outline"
              className="w-full min-w-0 justify-start rounded-full border-topbar-foreground/16 bg-transparent px-3.5 font-normal text-topbar-muted-foreground shadow-none hover:border-topbar-foreground/30 hover:bg-transparent hover:text-topbar-muted-foreground focus-visible:ring-2 focus-visible:ring-slice-current focus-visible:ring-offset-1 focus-visible:ring-offset-topbar dark:bg-transparent dark:hover:bg-transparent"
              onClick={onSearch}
              aria-keyshortcuts="Meta+K Control+K"
              {...named("part", "open-palette")}
            >
              <SearchIcon aria-hidden />
              <span className="min-w-0 flex-1 truncate text-left">{searchPlaceholder}</span>
              <kbd className="shrink-0 font-sans text-xs" aria-hidden>
                ⌘K
              </kbd>
            </Button>
          }
          searchIcon={
            <Button
              variant="ghost"
              className="size-11 px-0"
              aria-label="Search"
              onClick={onSearch}
              {...named("part", "open-search")}
            >
              <SearchIcon className="size-5" />
            </Button>
          }
          add={add}
          build={build}
          askAI={askAI}
          review={review}
          notificationBell={notificationBell}
          userMenu={userMenu}
        />
      }
      menu={panel}
      pageRow={<PageRow where={where} onMenu={() => setMenu(true)} />}
      phoneMenu={
        menu && side ? (
          <PhoneMenu
            side={side}
            where={where}
            waitsIn={waitsIn}
            tools={tools}
            onGone={gone}
            onEscape={closeMenu}
          />
        ) : undefined
      }
      placeTabs={placeTabs}
      page={
        <main
          id="main"
          tabIndex={-1}
          className="flex min-h-0 min-w-0 flex-1 flex-col self-stretch overflow-hidden pr-[env(safe-area-inset-right)] outline-none"
          {...(screen ? { [COS_ATTRIBUTE]: screen } : {})}
          {...mainProps}
        >
          {banner}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto [view-transition-name:page]">
            <PageFrame where={where}>{children}</PageFrame>
          </div>
        </main>
      }
      footBar={
        side ? (
          <PhoneFoot
            side={side}
            where={where}
            waitsIn={waitsIn}
            open={menu}
            onMenu={() => (menu ? closeMenu() : setMenu(true))}
          />
        ) : undefined
      }
    />
  );
}
