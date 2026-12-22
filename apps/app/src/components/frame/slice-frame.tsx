// The staff app's frame (stage 86 Part C, ADR 1080): the library's slice shell, drawn by the
// generated parts of design/library.figcraft (`SliceShell`, `TopBar`, `SliceLinks`, `SliceLink`,
// `SliceSidebar`: packages/ui/src/components/slice-shell.tsx), as the gym design draws it.
//
// - Across the top: the business's name, Today and the links to the person's slices in the
//   product's order, then search, Build, Ask AI, notices and the account menu. The open slice's
//   link is current; a slice where something waits has a dot, with the count in its name ("Classes,
//   3 waiting"), from `today.get`; Today has the count of what waits for the person's review.
//   When the links do not fit (a laptop narrower than the bar needs), the last go under "More".
// - The sidebar: the open slice's places and its settings link, then "Across the business". On
//   Today and the pages across, the places across only.
// - A person who sees one slice gets no links: Today, that slice's menu and the places across are
//   the sidebar (U29). A product without slices: its places, as before.
// - On a phone the links are one row under the bar that scrolls sideways, the open one in view,
//   each 44px tall (U10); the sidebar is a drawer, which also holds search, Ask AI and the account
//   menu, which the bar has no room for (docs/design/decisions.md, 2026-12-11).
//
// Navigation, not a screen kind. What a person sees is the host's answer (`places.mine`); nothing
// here decides it.
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@composable-os/ui/components/dropdown-menu";
import {
  Sidebar,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarTrigger,
  useSidebar,
} from "@composable-os/ui/components/sidebar";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import {
  SliceLink,
  SliceLinks,
  SliceShell,
  SliceSidebar,
  TopBar,
} from "@composable-os/ui/components/slice-shell";
import { COS_ATTRIBUTE } from "@composable-os/ui/lib/cos-name";
import { cn } from "@composable-os/ui/lib/utils";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { type Place, placeIcon } from "#/lib/places";
import { pointAt } from "#/lib/point";
import {
  type SidebarEntry,
  screenNameOf,
  sidebarModel,
  type TopLink,
  topLinks,
  useSliceWhere,
  useToday,
  waitingBySlice,
} from "#/lib/slices";
import { RouteLink } from "../places/route-link.tsx";
import { useProductName } from "../product-name.ts";

/** A count beside a sidebar entry: what waits on the page it opens. */
export interface Badge {
  count: number;
  label: string;
  testId: string;
}

/** A link's accessible name: its words, and what waits in it. */
function linkName(link: TopLink): string | undefined {
  if (link.waiting > 0) return `${link.label}, ${link.waiting} waiting`;
  if (link.count > 0) return `${link.label}, ${link.count} waiting for review`;
  return undefined;
}

/** One link across the top: the library's SliceLink, as a link to the slice's first place. */
function TopLinkTo({
  link,
  size,
  onClick,
}: {
  link: TopLink;
  size: "bar" | "phone";
  onClick?: () => void;
}) {
  return (
    <RouteLink
      route={link.route}
      aria-current={link.current ? "page" : undefined}
      aria-label={linkName(link)}
      data-testid={`slice-link-${link.key}`}
      data-waiting={link.waiting || undefined}
      data-count={link.count || undefined}
      className="flex shrink-0 self-stretch rounded-sm outline-none hover:[&_span]:text-topbar-foreground focus-visible:ring-2 focus-visible:ring-ring"
      onClick={onClick}
    >
      <SliceLink
        size={size}
        // The bar's own border is its last pixel: the link fills what is above it, so the open
        // one's line shows.
        className={size === "bar" ? "h-auto self-stretch" : undefined}
        current={link.current}
        label={link.label}
        waiting={link.waiting > 0}
        hasBadge={link.count > 0}
        count={link.count > 99 ? 99 : link.count}
      />
    </RouteLink>
  );
}

/**
 * The links across the top at laptop widths: as many as fit, the rest under "More". The room is
 * the bar's width less what else it holds, measured again whenever the bar's width changes.
 */
function WideLinks({ links }: { links: TopLink[] }) {
  const row = useRef<HTMLElement>(null);
  const copy = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(links.length);
  const signature = links.map((l) => `${l.key}:${l.label}:${l.waiting}:${l.count}`).join("|");

  // biome-ignore lint/correctness/useExhaustiveDependencies: measured again when the links change.
  useLayoutEffect(() => {
    const nav = row.current;
    const measure = copy.current;
    // The part's own boxes: the links' (SliceLinks) and the bar (TopBar) around it.
    const own = nav?.parentElement?.parentElement;
    const bar = own?.parentElement;
    if (!nav || !measure || !own || !bar) return;
    const update = () => {
      const widths = [...measure.children].map((c) => (c as HTMLElement).offsetWidth);
      const more = widths.pop() ?? 0;
      const style = getComputedStyle(bar);
      const gap = Number.parseFloat(style.columnGap) || 0;
      let others = 0;
      let shown = 0;
      for (const child of bar.children) {
        const box = child as HTMLElement;
        if (box === own || box.offsetParent === null) continue;
        shown++;
        // The spacer after the links takes what is left: it is room, not something to keep.
        if (box.previousElementSibling === own) continue;
        others += box.offsetWidth;
      }
      const room =
        bar.clientWidth -
        (Number.parseFloat(style.paddingLeft) || 0) -
        (Number.parseFloat(style.paddingRight) || 0) -
        others -
        gap * shown;
      const total = widths.reduce((sum, w) => sum + w, 0);
      if (total <= room) {
        setFit(widths.length);
        return;
      }
      let used = more;
      let n = 0;
      for (const width of widths) {
        if (used + width > room) break;
        used += width;
        n++;
      }
      setFit(n);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(bar);
    return () => observer.disconnect();
  }, [signature]);

  const shown = links.slice(0, fit);
  const hidden = links.slice(fit);
  const moreCurrent = hidden.some((l) => l.current);
  const moreWaits = hidden.some((l) => l.waiting > 0);
  return (
    <nav
      ref={row}
      aria-label="Slices"
      className="relative flex self-stretch"
      data-testid="slice-links"
    >
      {/* An unseen copy of every link and of More, only to measure what fits. */}
      <div
        ref={copy}
        aria-hidden
        className="pointer-events-none invisible absolute top-0 left-0 flex h-full"
      >
        {links.map((link) => (
          <SliceLink
            key={link.key}
            label={link.label}
            current={link.current}
            waiting={link.waiting > 0}
            hasBadge={link.count > 0}
            count={link.count}
          />
        ))}
        <SliceLink label="More" waiting />
      </div>
      {shown.map((link) => (
        <TopLinkTo key={link.key} link={link} size="bar" />
      ))}
      {hidden.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SliceLink
              role="button"
              tabIndex={0}
              label="More"
              current={moreCurrent}
              waiting={moreWaits}
              aria-label={moreWaits ? "More, something waiting" : "More"}
              data-testid="slice-links-more"
              className="h-auto cursor-pointer self-stretch rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {hidden.map((link) => (
              <DropdownMenuItem key={link.key} asChild>
                <RouteLink
                  route={link.route}
                  aria-current={link.current ? "page" : undefined}
                  aria-label={linkName(link)}
                  className="aria-[current=page]:font-semibold"
                  data-testid={`slice-link-${link.key}`}
                >
                  {link.label}
                  {link.waiting > 0 && (
                    <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-attention" />
                  )}
                </RouteLink>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </nav>
  );
}

/** On a phone: the links in one row under the bar, scrolling sideways, the open one in view. */
function PhoneLinks({ links }: { links: TopLink[] }) {
  const row = useRef<HTMLElement>(null);
  const current = links.find((l) => l.current)?.key;
  useEffect(() => {
    if (!current) return;
    row.current
      ?.querySelector<HTMLElement>('[aria-current="page"]')
      ?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [current]);
  return (
    <SliceLinks
      className="phone:overflow-x-auto [scrollbar-width:none]"
      data-testid="slice-links-phone"
      links={
        <nav ref={row} aria-label="Slices" className="flex">
          {links.map((link) => (
            <TopLinkTo key={link.key} link={link} size="phone" />
          ))}
        </nav>
      }
    />
  );
}

/** One entry of the sidebar: a SidebarMenuButton, as the design's menus draw it. */
function EntryLink({ entry, badge }: { entry: SidebarEntry; badge?: Badge | undefined }) {
  const { setOpenMobile } = useSidebar();
  const Icon = placeIcon(entry.icon);
  return (
    <SidebarMenuItem
      data-testid={entry.testId}
      {...(entry.place
        ? pointAt({ kind: "place", place: entry.place.key, label: `${entry.label} in the menu` })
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
          <Icon />
          <span>{entry.label}</span>
        </RouteLink>
      </SidebarMenuButton>
      {badge?.count ? (
        <SidebarMenuBadge
          className="rounded-full bg-primary text-primary-foreground peer-hover/menu-button:text-primary-foreground peer-data-[active=true]/menu-button:text-primary-foreground"
          aria-label={`${badge.count} ${badge.label}`}
          data-testid={badge.testId}
        >
          {badge.count > 99 ? "99+" : badge.count}
        </SidebarMenuBadge>
      ) : null}
    </SidebarMenuItem>
  );
}

/** The sidebar's own menu and the places across, as the library's SliceSidebar. */
function SliceMenu({
  badgeOf,
  foot,
  className,
}: {
  badgeOf: (place: Place) => Badge | undefined;
  foot?: ReactNode;
  className?: string;
}) {
  const { menu, where } = useSliceWhere();
  const model = menu ? sidebarModel(menu, where) : null;
  const list = (entries: SidebarEntry[], testId: string) => (
    <SidebarMenu className="w-full" data-testid={testId}>
      {entries.map((entry) => (
        <EntryLink
          key={entry.key}
          entry={entry}
          badge={entry.place ? badgeOf(entry.place) : undefined}
        />
      ))}
    </SidebarMenu>
  );
  const loading = (
    <SidebarMenu className="w-full" data-testid="places-nav">
      {Array.from({ length: 6 }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: placeholders have no identity.
        <SidebarMenuItem key={i}>
          <Skeleton className="h-8 w-full" />
        </SidebarMenuItem>
      ))}
    </SidebarMenu>
  );
  return (
    <div
      className={cn("flex h-full min-h-0 flex-col bg-sidebar text-sidebar-foreground", className)}
    >
      <SliceSidebar
        aria-label="Main navigation"
        role="navigation"
        // A menu without slices has nothing across: its list is the whole menu, with no line
        // under it and no heading over nothing.
        className={cn(
          "min-h-0 flex-1 overflow-y-auto border-r-0",
          model?.flat && "[&>:first-child>:last-child]:hidden [&>:last-child]:hidden",
        )}
        hasMenu={!model || model.own.length > 0}
        menu={model ? list(model.own, "places-nav") : loading}
        acrossLabel="Across the business"
        across={model && model.across.length > 0 ? list(model.across, "places-nav-across") : null}
      />
      {foot}
    </div>
  );
}

/** What the top bar holds after the links (the caller's), and the drawer's foot on a phone. */
export interface FrameEnd {
  search?: ReactNode;
  build?: ReactNode;
  askAI?: ReactNode;
  /** Review mode's button (stage 105), for whoever may review. */
  review?: ReactNode;
  notificationBell?: ReactNode;
  userMenu?: ReactNode;
  /** On a phone, under the drawer's menu: what the bar has no room for. */
  drawerFoot?: ReactNode;
}

/**
 * The whole frame around a page: the top bar, the phone's row of links, the sidebar (a drawer on
 * a phone), the open place's tabs and the page.
 */
export function SliceFrame({
  businessName,
  end,
  badgeOf = () => undefined,
  reviewCount = 0,
  banner,
  placeTabs,
  children,
  mainProps,
}: {
  /** The business's name (Settings' organisation name), when the person may read it. */
  businessName?: string | null | undefined;
  end: FrameEnd;
  badgeOf?: (place: Place) => Badge | undefined;
  /** What waits for the person's review: Today's count. */
  reviewCount?: number;
  banner?: ReactNode;
  placeTabs?: ReactNode;
  children: ReactNode;
  mainProps?: Record<string, unknown>;
}) {
  const productName = useProductName();
  const name = businessName?.trim() || productName;
  const { menu, where } = useSliceWhere();
  const today = useToday();
  const { open, isMobile } = useSidebar();
  const waiting = menu
    ? waitingBySlice(today.data?.items ?? [], menu.slices)
    : new Map<string, number>();
  const links = menu ? topLinks(menu, where, waiting, reviewCount) : [];
  // The page's element name (ADR 1331): the menu place it is at.
  const screen = screenNameOf(where);
  return (
    <>
      {isMobile && (
        // The drawer: the same menu, and what the phone's bar leaves out.
        <Sidebar aria-label="Main navigation">
          <SliceMenu badgeOf={badgeOf} foot={end.drawerFoot} />
        </Sidebar>
      )}
      <SliceShell
        className="h-dvh min-h-0 min-w-0 flex-1 phone:h-dvh desk:h-dvh"
        topBar={
          <TopBar
            // Narrower than the whole bar needs (a laptop with the assistant open), search is its icon.
            className="@container pt-[env(safe-area-inset-top)] pl-2 text-topbar-foreground phone:pl-1 desk:pl-4 [&>*]:max-h-full @max-[64rem]:[&>div:has(>[data-testid=open-palette])]:w-9 [&_[data-variant=ghost]]:hover:bg-topbar-muted [&_[data-variant=ghost]]:hover:text-topbar-foreground"
            data-testid="app-header"
            businessName={name}
            sidebarTrigger={
              <SidebarTrigger
                aria-label="Toggle navigation"
                className="size-full text-topbar-foreground hover:bg-topbar-muted hover:text-topbar-foreground"
              />
            }
            links={links.length > 0 ? <WideLinks links={links} /> : null}
            search={end.search}
            build={end.build}
            askAI={end.askAI}
            review={end.review}
            notificationBell={end.notificationBell}
            userMenu={end.userMenu}
          />
        }
        sliceLinks={links.length > 0 ? <PhoneLinks links={links} /> : undefined}
        sliceSidebar={
          !isMobile && open ? (
            <SliceMenu badgeOf={badgeOf} className="border-r border-sidebar-border" />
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
              {children}
            </div>
          </main>
        }
      />
    </>
  );
}
