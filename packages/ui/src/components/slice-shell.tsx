// The frame of a product with slices (ADR 1080): the top bar with the slices across it, the sidebar
// with the open slice's menu and the places across the business, and the shell that holds them over
// the page.
//
// The parts draw; the app gives them what reads the host. A SliceLink is the look of a link: the
// app wraps it in its router's link and says which is current. The top bar's search, Build, Ask AI,
// bell and user menu, and the shell's bars and tabs, are the caller's (the design draws a sample of
// each). The design draws the shell at a screen's size (1280 by 800, 390 by 844); the app gives it
// the window's: className="md:h-dvh max-md:h-dvh".
import { Badge } from "@composable-os/ui/components/badge";
import { SidebarGroupLabel, SidebarSeparator } from "@composable-os/ui/components/sidebar";
import { cn } from "@composable-os/ui/lib/utils";
import type { ComponentProps, ReactNode } from "react";

export interface SliceLinkProps extends Omit<ComponentProps<"div">, "children"> {
  size?: "bar" | "phone";
  current?: boolean;
  label: string;
  waiting?: boolean;
  hasBadge?: boolean;
  count?: number;
  className?: string;
}

export function SliceLink({
  size = "bar",
  current = false,
  label,
  waiting = false,
  hasBadge = false,
  count,
  className,
  ...props
}: SliceLinkProps) {
  return (
    <div
      className={cn(
        "flex gap-1.5 items-center w-fit border-b",
        size === "bar" && "px-3 h-14",
        !current && "border-transparent",
        current && "border-slice-current",
        size === "phone" && "px-2 h-11",
        className,
      )}
      {...props}
    >
      <span
        className={cn(
          "shrink-0 text-sm",
          !current && "text-topbar-muted-foreground",
          current && "font-semibold text-topbar-foreground",
        )}
      >
        {label}
      </span>
      {waiting && <div className="w-1.5 shrink-0 h-1.5 bg-attention rounded-full" />}
      {hasBadge && (
        <div className="flex items-start shrink-0">
          <Badge
            className="h-4 min-w-4 bg-topbar-primary px-1 text-topbar-primary-foreground"
            variant="default"
          >
            {count}
          </Badge>
        </div>
      )}
    </div>
  );
}

export interface SliceLinksProps extends Omit<ComponentProps<"div">, "children"> {
  links?: ReactNode;
  breakpoint?: "phone" | "desktop";
  className?: string;
}

export function SliceLinks({ links, breakpoint, className, ...props }: SliceLinksProps) {
  return (
    <div
      data-breakpoint={breakpoint}
      className={cn(
        "flex items-center desk:w-fit desk:h-14 phone:px-2 phone:h-11.25 phone:bg-topbar phone:border-b phone:border-topbar-border phone:overflow-hidden",
        className,
      )}
      {...props}
    >
      <div className="flex items-start shrink-0 desk:self-stretch">{links}</div>
    </div>
  );
}

export interface TopBarProps extends Omit<ComponentProps<"div">, "children"> {
  sidebarTrigger?: ReactNode;
  businessName: string;
  links?: ReactNode;
  search?: ReactNode;
  build?: ReactNode;
  askAI?: ReactNode;
  review?: ReactNode;
  notificationBell?: ReactNode;
  userMenu?: ReactNode;
  breakpoint?: "phone" | "desktop";
  className?: string;
}

export function TopBar({
  sidebarTrigger,
  businessName,
  links,
  search,
  build,
  askAI,
  review,
  notificationBell,
  userMenu,
  breakpoint,
  className,
  ...props
}: TopBarProps) {
  return (
    <div
      data-breakpoint={breakpoint}
      className={cn(
        "flex desk:gap-2 desk:px-4 items-center h-14 bg-topbar border-b border-topbar-border overflow-hidden phone:pr-3",
        className,
      )}
      {...props}
    >
      {sidebarTrigger && (
        <div className="grid desk:w-7 shrink-0 desk:h-7 phone:w-11 phone:h-11">
          {sidebarTrigger}
        </div>
      )}
      <div className="flex items-center desk:w-58 desk:shrink-0 h-7 overflow-hidden phone:min-w-0 phone:flex-1">
        <span className="min-w-0 flex-1 text-base font-semibold tracking-tight text-topbar-foreground truncate">
          {businessName}
        </span>
      </div>
      <SliceLinks className="self-stretch phone:hidden" links={links} />
      <div className="min-w-0 flex-1 h-px phone:hidden" />
      {search && <div className="grid w-64 shrink-0 h-9 max-w-96 phone:hidden">{search}</div>}
      {build && <div className="grid shrink-0 h-8 phone:hidden">{build}</div>}
      {askAI && <div className="grid shrink-0 h-8 phone:hidden">{askAI}</div>}
      {review && (
        <div className="grid desk:w-9 shrink-0 desk:h-9 phone:w-11 phone:h-11">{review}</div>
      )}
      {notificationBell && (
        <div className="grid desk:w-9 shrink-0 desk:h-9 phone:w-11 phone:h-11">
          {notificationBell}
        </div>
      )}
      {userMenu && <div className="grid shrink-0 h-9 phone:hidden">{userMenu}</div>}
    </div>
  );
}

export interface SliceSidebarProps extends Omit<ComponentProps<"div">, "children"> {
  hasMenu?: boolean;
  menu?: ReactNode;
  acrossLabel: string;
  across?: ReactNode;
  className?: string;
}

export function SliceSidebar({
  hasMenu = true,
  menu,
  acrossLabel,
  across,
  className,
  ...props
}: SliceSidebarProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-start bg-sidebar border-r border-sidebar-border",
        className,
      )}
      {...props}
    >
      {hasMenu && (
        <div className="flex flex-col items-start self-stretch">
          <div className="flex flex-col gap-1 p-2 items-start self-stretch">{menu}</div>
          <div className="flex flex-col px-2 items-start self-stretch">
            <SidebarSeparator className="self-stretch" />
          </div>
        </div>
      )}
      <div className="flex flex-col p-2 items-start self-stretch">
        <SidebarGroupLabel className="h-8 self-stretch">{acrossLabel}</SidebarGroupLabel>
        <div className="flex flex-col gap-1 items-start self-stretch">{across}</div>
      </div>
    </div>
  );
}

export interface SliceShellProps extends Omit<ComponentProps<"div">, "children"> {
  topBar?: ReactNode;
  sliceSidebar?: ReactNode;
  placeTabs?: ReactNode;
  page?: ReactNode;
  sliceLinks?: ReactNode;
  breakpoint?: "phone" | "desktop";
  className?: string;
}

export function SliceShell({
  topBar,
  sliceSidebar,
  placeTabs,
  page,
  sliceLinks,
  breakpoint,
  className,
  ...props
}: SliceShellProps) {
  return (
    <div
      data-breakpoint={breakpoint}
      className={cn(
        "flex flex-col items-start desk:h-200 bg-background overflow-hidden phone:h-211",
        className,
      )}
      {...props}
    >
      {topBar && <div className="grid h-14 shrink-0 self-stretch">{topBar}</div>}
      {sliceLinks && (
        <div className="grid h-11.25 shrink-0 self-stretch desk:hidden">{sliceLinks}</div>
      )}
      <div className="flex items-start min-h-0 flex-1 self-stretch">
        {sliceSidebar && (
          <div className="grid w-64 shrink-0 self-stretch phone:hidden">{sliceSidebar}</div>
        )}
        <div className="flex flex-col items-start min-w-0 flex-1 self-stretch">
          {placeTabs && (
            <div className="flex flex-col items-start self-stretch">
              <div className="grid desk:h-9.25 shrink-0 self-stretch phone:h-11.25">
                {placeTabs}
              </div>
            </div>
          )}
          <div className="flex flex-col items-start min-h-0 flex-1 self-stretch">{page}</div>
        </div>
      </div>
    </div>
  );
}
