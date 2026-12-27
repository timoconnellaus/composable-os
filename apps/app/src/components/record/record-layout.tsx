// Record page layout B (stage 1 interview, docs/stages/assets/01-record-page-layout-b.html): a
// compact header (avatar, name, primary title/org, actions), underline tabs, a main column, and a
// right side panel of cards. The tabs are the page's questions, named by key (ADR 1000, U26,
// record-tabs.tsx), the first answering what people most often open the page for.
//
// Desktop (md and up): the header and tabs stay fixed; the main column and the side panel scroll
// independently. Narrower: one scroll for the whole page. The header scrolls away and the tab bar
// sticks to the top, showing the record's name once the header is out of view (it collapses to
// name + tabs). The side panel shows first on Overview and is hidden on the other tabs.

import { pageWidthClass, pageWidthStyle } from "@composable-os/ui/components/page-layout";
import {
  RecordHeader,
  RecordLayout as RecordLayoutPart,
  RecordTab as RecordTabPart,
  RecordTabsBar,
} from "@composable-os/ui/components/record";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { Tabs, TabsContent, TabsList } from "@composable-os/ui/components/tabs";
import { useIsMobile } from "@composable-os/ui/hooks/use-mobile";
import { named } from "@composable-os/ui/lib/cos-name";
import { cn } from "@composable-os/ui/lib/utils";
import { type LinkProps, useRouter } from "@tanstack/react-router";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useWayBack } from "#/lib/back-trail";
import { initials } from "#/lib/format";
import { pointAt } from "#/lib/point";
import { useScrollMemory } from "#/lib/scroll-memory";
import { HrefLink } from "../href-link.tsx";

export interface RecordTab {
  value: string;
  label: string;
  /** Badge text after the label, e.g. a count. */
  count?: number;
  content: ReactNode;
}

export interface RecordLayoutProps {
  /** The record's name. */
  title: string;
  /** Primary title/org line under the name. */
  subtitle?: ReactNode;
  /** Shown next to the name, e.g. the pending-changes badge. */
  badge?: ReactNode;
  avatarUrl?: string | null;
  /** Square avatar (organisations, extension records). */
  squareAvatar?: boolean;
  /** The list this record belongs to, linked above the name. */
  back?:
    | { to: LinkProps["to"]; label: string; params?: LinkProps["params"] }
    | { href: string; label: string };
  /** Header actions (buttons, menus), right-aligned. */
  actions?: ReactNode;
  /** A banner above the tabs (e.g. "In Trash"). */
  banner?: ReactNode;
  /** The page's tabs, each a question about the record (U26; the host names them, ADR 1000). */
  tabs: RecordTab[];
  /** The tabs are still loading: the bar and the main column show their outline. */
  tabsPending?: boolean;
  /** Selected tab (controlled, e.g. from the URL). */
  tab: string;
  onTabChange: (tab: string) => void;
  /** Right side panel cards, shown next to the Overview tab. */
  side: ReactNode;
  /** The record's object and id: what pointing at this page in Build's preview names. */
  record?: { object: string; id: string };
}

// A record page is a Standard page (docs/screen-standards.md, "Page widths"; ADR 1316): the one
// constant the page frame uses, never a width written here.
const MAX = pageWidthClass("standard");

export function RecordLayout({
  title,
  subtitle,
  badge,
  avatarUrl,
  squareAvatar,
  back,
  actions,
  banner,
  tabs,
  tabsPending,
  tab,
  onTabChange,
  side,
  record,
}: RecordLayoutProps) {
  const overview = tab === tabs[0]?.value;
  const pageRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLDivElement>(null);
  const sideRef = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  useScrollMemory(pageRef, "record");
  useScrollMemory(mainRef, `record-main:${tab}`);
  useScrollMemory(sideRef, "record-side");

  // On narrow screens the tab bar shows the name once the header has scrolled out of view.
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    const heading = titleRef.current;
    const root = pageRef.current;
    if (!heading || !root || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => setCollapsed(entry ? !entry.isIntersecting : false),
      { root, threshold: 0 },
    );
    observer.observe(heading);
    return () => observer.disconnect();
  }, []);

  const router = useRouter();
  // On a phone the tabs are as tall as a finger needs (the design's touch size).
  const phone = useIsMobile();
  // The list the record belongs to, as an address the header's link goes to.
  const backHref = !back
    ? undefined
    : "href" in back
      ? back.href
      : router.buildLocation({ to: back.to, params: back.params } as never).href;
  // With the one side menu, where the person came from (ADR 2700).
  const wayBack = useWayBack(() =>
    back && backHref ? { href: backHref, label: back.label } : null,
  );
  // A picture that does not load gives way to the initials.
  const [pictureFailed, setPictureFailed] = useState(false);
  const picture = avatarUrl && !pictureFailed ? avatarUrl : null;

  return (
    <Tabs
      ref={pageRef}
      value={tab}
      onValueChange={onTabChange}
      className="h-full min-h-0 gap-0 overflow-y-auto overscroll-y-contain md:overflow-hidden"
      style={pageWidthStyle("standard")}
      data-testid="record-page"
      {...(record
        ? {
            ...named("record", `${record.object}/${record.id}`),
            ...pointAt({ kind: "record", object: record.object, record: record.id, label: title }),
          }
        : {})}
    >
      {/* The page is packages/ui's RecordLayout, RecordHeader, RecordTabsBar and RecordTab.
          This file gives them the record, the tabs' state and where each region scrolls: on a
          phone the page is one scroll and the tab bar sticks to its top. */}
      <RecordLayoutPart
        className="w-full max-md:shrink-0 max-md:overflow-visible md:h-full md:min-h-0"
        recordHeader={
          <RecordHeader
            // A long name is cut to the page, never the page widened to the name.
            className={cn(MAX, "min-w-0")}
            data-testid="record-header"
            avatar={squareAvatar ? "square" : "round"}
            avatarChildren={
              picture ? (
                <img
                  src={picture}
                  alt=""
                  className="size-full object-cover"
                  onError={() => setPictureFailed(true)}
                />
              ) : (
                initials(title)
              )
            }
            back={Boolean(wayBack ?? back)}
            backHref={wayBack?.href ?? backHref}
            backLabel={wayBack?.label ?? back?.label ?? ""}
            link={HrefLink}
            title={title}
            titleProps={{
              ref: titleRef,
              tabIndex: -1,
              "data-page-title": "",
              className: "min-w-0 shrink truncate outline-none",
            }}
            hasBadge={Boolean(badge)}
            badge={badge}
            hasSubtitle={Boolean(subtitle)}
            subtitle={<span className="block truncate">{subtitle}</span>}
            actions={actions}
            actionsProps={{ className: actions ? "flex-wrap max-md:w-full" : "hidden" }}
            hasBanner={Boolean(banner)}
            banner={banner}
          />
        }
        recordTabsBarProps={{ className: "sticky top-0 z-10 md:static" }}
        recordTabsBar={
          <RecordTabsBar
            className="overflow-x-auto max-md:bg-background/95 max-md:backdrop-blur"
            data-testid="record-tabs-bar"
            data-collapsed={collapsed || undefined}
            hasTitle={collapsed}
            title={title}
            titleProps={{ "data-testid": "record-compact-title", "aria-hidden": true }}
            // The tabs start where the header's and the columns' content does: the page's width less
            // their padding.
            tabsProps={{ className: "mx-auto w-full max-w-[calc(var(--page-max)-3rem)]" }}
            tabs={
              <TabsList variant="line" className="h-10 w-full justify-start gap-4 p-0 max-md:h-11">
                {tabsPending && (
                  <>
                    <Skeleton className="h-4 w-16" />
                    <Skeleton className="h-4 w-16" />
                    <Skeleton className="h-4 w-14" />
                  </>
                )}
                {tabs.map((t) => (
                  <RecordTabPart
                    key={t.value}
                    className="flex-none"
                    active={t.value === tab}
                    size={phone ? "touch" : "default"}
                    tabsTriggerValue={t.value}
                    label={t.label}
                    hasCount={t.count !== undefined && t.count > 0}
                    count={String(t.count ?? "")}
                    // The count sits beside the tab: the tab is named with it, and a press on it
                    // opens the tab.
                    tabsTriggerProps={t.count ? { "aria-label": `${t.label} ${t.count}` } : {}}
                    onClick={() => onTabChange(t.value)}
                  />
                ))}
              </TabsList>
            }
          />
        }
        columnsProps={{ className: MAX }}
        mainProps={{
          ref: mainRef,
          className: "items-stretch md:overflow-y-auto md:overscroll-contain",
          "data-testid": "record-main",
        }}
        main={
          <>
            {tabsPending && <Skeleton className="h-64" data-testid="record-tabs-pending" />}
            {tabs.map((t) => (
              <TabsContent key={t.value} value={t.value} className="mt-0 grid gap-4">
                {t.content}
              </TabsContent>
            ))}
          </>
        }
        sideProps={{
          ref: sideRef,
          "aria-label": "Record details",
          className: cn(
            "min-w-0 items-stretch md:overflow-y-auto md:overscroll-contain",
            !overview && "max-md:hidden",
          ),
          "data-testid": "record-side",
        }}
        side={side}
      />
    </Tabs>
  );
}

/** The record page while the record loads: the same frame, so nothing jumps when it arrives. */
export function RecordLayoutSkeleton() {
  return (
    <div className="h-full" aria-busy="true" data-testid="record-skeleton">
      <div className={cn(MAX, "grid gap-3 px-4 pt-3 pb-3 sm:px-6")}>
        <Skeleton className="h-4 w-16" />
        <div className="flex items-center gap-3">
          <Skeleton className="size-10 rounded-full" />
          <div className="grid gap-1.5">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-32" />
          </div>
        </div>
      </div>
      <div className="border-b">
        <div className={cn(MAX, "flex h-10 items-center gap-4 px-4 sm:px-6")}>
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-4 w-12" />
          <Skeleton className="h-4 w-14" />
        </div>
      </div>
      <div className={cn(MAX, "grid gap-4 p-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_22rem]")}>
        <Skeleton className="h-64" />
        <Skeleton className="hidden h-64 lg:block" />
      </div>
    </div>
  );
}
