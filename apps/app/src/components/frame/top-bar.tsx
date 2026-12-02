// The top bar (stage 86 Part C, ADR 1080 decision 3, U29): the business's name, Today, the links
// to the caller's slices in the product's order, then what the shell puts at its end (search, Ask
// AI, the account menu). The open slice's link is current (`aria-current`). A slice where
// something waits for the person has a dot, not a number, with the count in its name ("Shop, 6
// waiting"), from `today.get` (read once, shared with Today). When the links do not fit across the
// top (a tablet, a narrow laptop), the last ones go under "More", which has a dot when one of them
// does; the fit is measured as the bar's width changes. On a phone the links are one row under
// the bar that scrolls sideways, the open one scrolled into view, each 44px tall (U10). A person
// who sees one slice gets no links: its menu is the app (the sidebar). Navigation, not a screen
// kind; words from the app's message file (U32).
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@composable-os/ui/components/dropdown-menu";
import { SidebarTrigger } from "@composable-os/ui/components/sidebar";
import { cn } from "@composable-os/ui/lib/utils";
import { ChevronDownIcon } from "lucide-react";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useMessages } from "#/lib/messages";
import { useMyPlaces } from "#/lib/places";
import type { MySlice, SliceWhere } from "#/lib/slice-map";
import { useSliceWhere, useWaiting } from "#/lib/slices";
import { SHELL_HEADER_HEIGHT } from "../assistant/dock-state.ts";
import { RouteLink } from "../places/route-link.tsx";
import { useProductName } from "../product-name.ts";

/** A link across the top: Today, or a slice. */
interface TopLink {
  key: string;
  label: string;
  route: string;
  current: boolean;
  /** What waits in it (a slice's), for the dot. */
  waiting: number;
  testId: string;
  /** Beside the label: Today's count of what waits for review, and its words. */
  badge?: { count: number; label: string };
}

const LINK =
  "relative inline-flex h-full shrink-0 items-center gap-1.5 border-b-2 border-transparent px-3 text-sm whitespace-nowrap text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-[current=page]:border-foreground aria-[current=page]:font-semibold aria-[current=page]:text-foreground";

/** The dot on a slice where something waits: drawn only, its words are in the link's name. */
function Dot({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("size-1.5 shrink-0 rounded-full bg-amber-600 dark:bg-amber-400", className)}
      data-slice-dot
    />
  );
}

/** The links of the bar, for the caller's menu and where the page is. */
export function useTopLinks(approvals?: { count: number; label: string }): TopLink[] {
  const mine = useMyPlaces();
  const where = useSliceWhere();
  const waiting = useWaiting();
  const menu = mine.data;
  // One slice (a coach, the CRM): no links across the top; its menu is the sidebar.
  if (!menu || menu.slices.length < 2) return [];
  const links: TopLink[] = [];
  if (menu.landing) {
    links.push({
      key: menu.landing.key,
      label: menu.landing.label,
      route: menu.landing.tabs[0]?.parts[0]?.route ?? "/",
      current: where?.kind === "landing",
      waiting: 0,
      testId: "frame-today",
      ...(approvals?.count ? { badge: approvals } : {}),
    });
  }
  for (const slice of menu.slices) links.push(sliceLink(slice, where, waiting));
  return links;
}

function sliceLink(
  slice: MySlice,
  here: SliceWhere | null,
  counts: ReadonlyMap<string, number>,
): TopLink {
  return {
    key: slice.key,
    label: slice.label,
    route: slice.home.route,
    current: here?.kind === "slice" && here.slice.key === slice.key,
    waiting: counts.get(slice.key) ?? 0,
    testId: `slice-link-${slice.key}`,
  };
}

/** A link's words, dot and count. `measure`: the unseen copy, with no test ids or names. */
function LinkWords({ link, measure = false }: { link: TopLink; measure?: boolean }) {
  return (
    <>
      <span>{link.label}</span>
      {link.waiting > 0 && <Dot />}
      {link.badge && (
        <Badge
          className="h-4 min-w-4 rounded-full px-1 text-[10px] tabular-nums"
          {...(measure ? {} : { "aria-label": link.badge.label, "data-testid": "approvals-count" })}
        >
          {link.badge.count > 99 ? "99+" : link.badge.count}
        </Badge>
      )}
    </>
  );
}

/** One link across the top: its name says what waits ("Shop, 6 waiting"). */
function SliceLink({ link, className }: { link: TopLink; className?: string }) {
  const t = useMessages("app");
  return (
    <RouteLink
      route={link.route}
      className={cn(LINK, className)}
      aria-current={link.current ? "page" : undefined}
      aria-label={
        link.waiting > 0
          ? t("frame.waiting", { label: link.label, count: link.waiting })
          : undefined
      }
      data-testid={link.testId}
    >
      <LinkWords link={link} />
    </RouteLink>
  );
}

/**
 * The links across the top at laptop widths: as many as fit, the rest under "More". The widths
 * are measured from an unseen copy of the row, again whenever the bar's width changes.
 */
function WideLinks({ links }: { links: TopLink[] }) {
  const t = useMessages("app");
  const room = useRef<HTMLDivElement>(null);
  const measure = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(links.length);
  const signature = links.map((l) => `${l.key}:${l.label}:${l.waiting}`).join("|");

  // biome-ignore lint/correctness/useExhaustiveDependencies: measured again when the links change.
  useLayoutEffect(() => {
    const box = room.current;
    const copy = measure.current;
    if (!box || !copy) return;
    const update = () => {
      const widths = [...copy.children].map((c) => (c as HTMLElement).offsetWidth);
      const more = widths.pop() ?? 0;
      const available = box.clientWidth;
      const total = widths.reduce((sum, w) => sum + w, 0);
      if (total <= available) {
        setFit(widths.length);
        return;
      }
      let used = more;
      let n = 0;
      for (const width of widths) {
        if (used + width > available) break;
        used += width;
        n++;
      }
      setFit(n);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(box);
    return () => observer.disconnect();
  }, [signature]);

  const shown = links.slice(0, fit);
  const hidden = links.slice(fit);
  const moreCurrent = hidden.some((l) => l.current);
  const moreWaits = hidden.some((l) => l.waiting > 0);
  return (
    <div
      ref={room}
      className="relative hidden min-w-24 flex-1 self-stretch overflow-hidden md:block"
    >
      {/* An unseen copy of every link and of More, only to measure what fits. */}
      <div
        ref={measure}
        aria-hidden
        className="pointer-events-none invisible absolute top-0 left-0 flex h-full"
      >
        {links.map((link) => (
          <span key={link.key} className={LINK}>
            <LinkWords link={link} measure />
          </span>
        ))}
        <span className={LINK}>
          {t("frame.more")}
          <Dot />
          <ChevronDownIcon className="size-4" />
        </span>
      </div>
      <nav aria-label={t("frame.slices")} className="flex h-full" data-testid="slice-links">
        {shown.map((link) => (
          <SliceLink key={link.key} link={link} />
        ))}
        {hidden.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                className={cn(
                  LINK,
                  "rounded-none hover:bg-transparent",
                  moreCurrent && "border-foreground font-semibold text-foreground",
                )}
                aria-label={moreWaits ? t("frame.moreWaiting") : t("frame.more")}
                data-testid="slice-links-more"
              >
                {t("frame.more")}
                {moreWaits && <Dot />}
                <ChevronDownIcon className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              {hidden.map((link) => (
                <DropdownMenuItem key={link.key} asChild>
                  <RouteLink
                    route={link.route}
                    aria-current={link.current ? "page" : undefined}
                    aria-label={
                      link.waiting > 0
                        ? t("frame.waiting", { label: link.label, count: link.waiting })
                        : undefined
                    }
                    className="aria-[current=page]:font-semibold"
                    data-testid={link.testId}
                  >
                    <LinkWords link={link} />
                  </RouteLink>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </nav>
    </div>
  );
}

/** On a phone: the links in one row under the bar, scrolling sideways, the open one in view. */
export function PhoneSliceLinks({ links }: { links: TopLink[] }) {
  const t = useMessages("app");
  const row = useRef<HTMLElement>(null);
  const current = links.find((l) => l.current)?.key;
  useEffect(() => {
    if (!current) return;
    const link = row.current?.querySelector<HTMLElement>('[aria-current="page"]');
    link?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [current]);
  if (!links.length) return null;
  return (
    <nav
      ref={row}
      aria-label={t("frame.slices")}
      className="flex shrink-0 overflow-x-auto border-b bg-background px-2 [scrollbar-width:none] md:hidden"
      data-testid="slice-links-phone"
    >
      {links.map((link) => (
        <SliceLink key={link.key} link={link} className="h-11" />
      ))}
    </nav>
  );
}

/**
 * The bar itself: the menu button (the sidebar's drawer on a phone, hiding it on a laptop), the
 * business's name, the links that fit, and `end`.
 */
export function TopBar({ links, end }: { links: TopLink[]; end: ReactNode }) {
  const t = useMessages("app");
  const name = useProductName();
  return (
    <header
      className={cn(
        "@container z-20 flex shrink-0 items-center gap-2 border-b bg-background pr-4 pl-2 pt-[env(safe-area-inset-top)] md:pl-4",
        SHELL_HEADER_HEIGHT,
      )}
      data-testid="app-header"
    >
      <SidebarTrigger aria-label={t("frame.toggleNav")} className="max-md:size-11" />
      <div
        className="min-w-0 shrink truncate pr-2 font-semibold tracking-tight md:w-[14.5rem] md:shrink-0"
        data-testid="business-name"
      >
        {name}
      </div>
      {links.length > 0 ? <WideLinks links={links} /> : <div className="flex-1" />}
      <div className="ml-auto flex shrink-0 items-center gap-2">{end}</div>
    </header>
  );
}
