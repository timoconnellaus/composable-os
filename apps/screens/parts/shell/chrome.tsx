// The staff shell around a mockup's page (design/tools/mockups.mjs, shellOf): the shell's own
// parts (SliceShell, TopBar, SliceLinks, SliceSidebar, PlaceTabs), filled with what the design's
// frame says: the business, who is signed in, the slices, the menus, the tabs. The app fills the
// same parts from the product's menu (apps/app/src/components/frame/slice-frame.tsx).
import { PlaceTabs } from "@composable-os/ui/components/app-shell";
import { Avatar, AvatarFallback } from "@composable-os/ui/components/avatar";
import { Button } from "@composable-os/ui/components/button";
import { Kbd } from "@composable-os/ui/components/kbd";
import { ReviewToggle } from "@composable-os/ui/components/review";
import { SidebarMenuButton, SidebarProvider } from "@composable-os/ui/components/sidebar";
import {
  SliceLink,
  SliceLinks,
  SliceShell,
  SliceSidebar,
  TopBar,
} from "@composable-os/ui/components/slice-shell";
import { Tabs, TabsList, TabsTrigger } from "@composable-os/ui/components/tabs";
import {
  BellIcon,
  CircleIcon,
  HammerIcon,
  icons,
  type LucideIcon,
  PanelLeftIcon,
  SearchIcon,
  SparklesIcon,
} from "lucide-react";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";

interface Row {
  label: string;
  /** The design's icon, by its lucide name ("house", "panel-left"). */
  icon: string;
  current: boolean;
  /** For a drawing that goes from one page to another. */
  onPick?: () => void;
}

export interface Chrome {
  /** The frame's size: the shell with the page in it. */
  width: number;
  height: number;
  businessName: string;
  unread: string;
  userName: string;
  initials: string;
  search: string;
  slices: { label: string; current: boolean; waiting: boolean; count?: number }[];
  sidebar?: { menu: Row[]; acrossLabel: string; across: Row[] } | null;
  tabs?: { label: string; current: boolean }[] | null;
  /** The button that opens the menu on a phone. */
  onMenu?: () => void;
  /** Review mode's button in the top bar (stage 105): on or off, and the comments waiting for you. */
  review?: { on: boolean; waiting?: number };
}

function iconOf(name: string): LucideIcon {
  const pascal = name.replace(/(^|-)([a-z0-9])/g, (_, __, letter: string) => letter.toUpperCase());
  return (icons as Record<string, LucideIcon>)[pascal] ?? CircleIcon;
}

function Rows({ rows }: { rows: Row[] }) {
  return rows.map((row) => {
    const Icon = iconOf(row.icon);
    return (
      <SidebarMenuButton key={row.label} isActive={row.current} {...(row.onPick ? { onClick: row.onPick } : {})}>
        <Icon />
        <span>{row.label}</span>
      </SidebarMenuButton>
    );
  });
}

/** The bar (TopBar) around its links: the part has two boxes of its own between (SliceLinks). */
const barOf = (row: HTMLElement | null) => row?.parentElement?.parentElement?.parentElement;

/** The bar's links, and "More" for those the bar has no room for, as the app's do (WideLinks). */
function BarLinks({ slices }: { slices: Chrome["slices"] }) {
  const row = useRef<HTMLDivElement>(null);
  const all = slices.length;
  const [{ fit, width }, setRoom] = useState({ fit: all, width: 0 });
  // Another width, or other links: every link again, then one fewer until the bar holds them.
  useLayoutEffect(() => {
    const bar = barOf(row.current);
    if (!bar) return;
    const seen = new ResizeObserver(() =>
      setRoom((was) =>
        was.width === bar.clientWidth ? was : { fit: all, width: bar.clientWidth },
      ),
    );
    setRoom({ fit: all, width: bar.clientWidth });
    seen.observe(bar);
    return () => seen.disconnect();
  }, [all]);
  useLayoutEffect(() => {
    const bar = barOf(row.current);
    if (bar && width > 0 && fit > 0 && bar.scrollWidth > bar.clientWidth) {
      setRoom({ fit: fit - 1, width });
    }
  }, [fit, width]);
  const hidden = slices.slice(fit);
  return (
    <div ref={row} className="contents">
      <SliceLinkRow slices={slices.slice(0, fit)} size="bar" />
      {hidden.length > 0 && (
        <SliceLink
          label="More"
          current={hidden.some((slice) => slice.current)}
          waiting={hidden.some((slice) => slice.waiting)}
        />
      )}
    </div>
  );
}

function SliceLinkRow({ slices, size }: { slices: Chrome["slices"]; size: "bar" | "phone" }) {
  return slices.map((slice) => (
    <SliceLink
      key={slice.label}
      size={size}
      label={slice.label}
      current={slice.current}
      waiting={slice.waiting}
      hasBadge={slice.count !== undefined}
      count={slice.count}
    />
  ));
}

export function ChromeShell({ chrome, children }: { chrome: Chrome; children: ReactNode }) {
  const phone = chrome.width < 768;
  const tab = chrome.tabs?.find((t) => t.current)?.label ?? "";
  return (
    <SliceShell
      // The frame's height, not the part's own (a window's 800): the design's frame is as tall as
      // its page.
      className="w-full"
      style={{ height: "100%" }}
      topBar={
        <TopBar
          // As the app's frame colours them: what the bar and the sidebar hold takes their ink.
          className="text-topbar-foreground [&_[data-variant=ghost]]:hover:bg-topbar-muted [&_[data-variant=ghost]]:hover:text-topbar-foreground"
          businessName={chrome.businessName}
          sidebarTrigger={
            <Button variant="ghost" size="icon" className="size-full" aria-label="Menu" {...(chrome.onMenu ? { onClick: chrome.onMenu } : {})}>
              <PanelLeftIcon />
            </Button>
          }
          links={<BarLinks slices={chrome.slices} />}
          search={
            <Button
              variant="outline"
              className="relative justify-start border-topbar-field-border bg-topbar-field px-3 text-topbar-muted-foreground"
            >
              <SearchIcon />
              {chrome.search}
            </Button>
          }
          build={
            <Button variant="ghost" size="sm">
              <HammerIcon />
              Build
            </Button>
          }
          askAI={
            <Button variant="ghost" size="sm">
              <SparklesIcon />
              Ask AI
              <Kbd>⌘J</Kbd>
            </Button>
          }
          review={
            chrome.review && <ReviewToggle on={chrome.review.on} waiting={chrome.review.waiting} />
          }
          notificationBell={
            <div className="relative">
              <Button variant="ghost" size="icon" className="size-full" aria-label="Notifications">
                <BellIcon />
              </Button>
              {chrome.unread && (
                <span
                  className={`absolute flex h-4 min-w-4 items-center justify-center rounded-full bg-topbar-primary px-1 text-[10px] font-medium text-topbar-primary-foreground ${phone ? "top-0.5 left-5.5" : "-top-0.5 left-4.5"}`}
                >
                  {chrome.unread}
                </span>
              )}
            </div>
          }
          userMenu={
            chrome.userName ? (
              <Button variant="ghost" className="gap-2 px-2">
                <Avatar className="size-7">
                  <AvatarFallback className="text-xs">{chrome.initials}</AvatarFallback>
                </Avatar>
                {chrome.userName}
              </Button>
            ) : undefined
          }
        />
      }
      sliceLinks={
        phone ? (
          <SliceLinks links={<SliceLinkRow slices={chrome.slices} size="phone" />} />
        ) : undefined
      }
      sliceSidebar={
        chrome.sidebar ? (
          // The sidebar's buttons read the sidebar's state: a provider that draws no box itself.
          <SidebarProvider className="contents">
            <SliceSidebar
              className="text-sidebar-foreground"
              hasMenu={chrome.sidebar.menu.length > 0}
              menu={<Rows rows={chrome.sidebar.menu} />}
              acrossLabel={chrome.sidebar.acrossLabel}
              across={<Rows rows={chrome.sidebar.across} />}
            />
          </SidebarProvider>
        ) : undefined
      }
      placeTabs={
        chrome.tabs?.length ? (
          <PlaceTabs
            // As the app's: more tabs than the window is wide scroll sideways.
            className="shrink-0 overflow-x-auto"
            tabs={
              <Tabs value={tab} className="contents">
                <TabsList variant="line" className="contents">
                  {chrome.tabs.map((t) => (
                    <TabsTrigger key={t.label} value={t.label} size={phone ? "touch" : "default"}>
                      {t.label}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
            }
          />
        ) : undefined
      }
      page={
        // data-shell-page: design/tools/screens-check.mjs tells the shell's faults from the page's by it.
        <div
          data-shell-page
          className="flex min-h-0 w-full flex-1 flex-col self-stretch overflow-hidden"
        >
          {children}
        </div>
      }
    />
  );
}
