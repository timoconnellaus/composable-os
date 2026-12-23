import { cn } from "@composable-os/ui/lib/utils";
import type { ComponentProps, ReactNode } from "react";

export interface PlaceTabsProps extends Omit<ComponentProps<"nav">, "children"> {
  tabs?: ReactNode;
  breakpoint?: "phone" | "desktop";
  className?: string;
}

export function PlaceTabs({ tabs, breakpoint, className, ...props }: PlaceTabsProps) {
  return (
    <nav
      data-breakpoint={breakpoint}
      className={cn(
        "flex desk:px-6 items-center desk:h-9.25 bg-background border-b border-border overflow-hidden phone:px-4 phone:h-11.25",
        className,
      )}
      {...props}
    >
      <div className="flex gap-4 items-center shrink-0">{tabs}</div>
    </nav>
  );
}

export interface AppSidebarProps extends Omit<ComponentProps<"div">, "children"> {
  productName: string;
  menu?: ReactNode;
  className?: string;
}

export function AppSidebar({ productName, menu, className, ...props }: AppSidebarProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-start h-200 bg-sidebar border-r border-sidebar-border overflow-hidden",
        className,
      )}
      {...props}
    >
      <div className="flex flex-col gap-2 p-2 items-start self-stretch">
        <div className="flex px-2 py-1.5 items-center self-stretch">
          <span className="shrink-0 text-lg font-semibold tracking-tight text-sidebar-foreground">
            {productName}
          </span>
        </div>
      </div>
      <div className="flex flex-col gap-2 items-start min-h-0 flex-1 self-stretch">
        <div className="flex flex-col p-2 items-start self-stretch">
          <div className="flex flex-col gap-1 items-start self-stretch">{menu}</div>
        </div>
      </div>
    </div>
  );
}

export interface AppSidebarPhoneProps extends Omit<ComponentProps<"div">, "children"> {
  productName: string;
  menu?: ReactNode;
  className?: string;
}

export function AppSidebarPhone({ productName, menu, className, ...props }: AppSidebarPhoneProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-start h-211 bg-sidebar border-r border-border shadow-lg overflow-hidden",
        className,
      )}
      {...props}
    >
      <div className="flex flex-col gap-2 p-2 items-start self-stretch">
        <div className="flex px-2 py-1.5 items-center self-stretch">
          <span className="shrink-0 text-lg font-semibold tracking-tight text-sidebar-foreground">
            {productName}
          </span>
        </div>
      </div>
      <div className="flex flex-col gap-2 items-start min-h-0 flex-1 self-stretch">
        <div className="flex flex-col p-2 items-start self-stretch">
          <div className="flex flex-col gap-1 items-start self-stretch">{menu}</div>
        </div>
      </div>
    </div>
  );
}

import { SidebarTrigger } from "@composable-os/ui/components/sidebar";

export interface AppHeaderProps extends Omit<ComponentProps<"header">, "children"> {
  search?: ReactNode;
  build?: ReactNode;
  askAI?: ReactNode;
  notificationBell?: ReactNode;
  userMenu?: ReactNode;
  breakpoint?: "phone" | "desktop";
  className?: string;
}

export function AppHeader({
  search,
  build,
  askAI,
  notificationBell,
  userMenu,
  breakpoint,
  className,
  ...props
}: AppHeaderProps) {
  return (
    <header
      data-breakpoint={breakpoint}
      className={cn(
        "flex gap-2 px-4 items-center h-14 bg-background border-b border-border",
        className,
      )}
      {...props}
    >
      <SidebarTrigger />
      {search && <div className="grid min-w-0 flex-1 h-9 desk:max-w-96">{search}</div>}
      <div className="min-w-0 flex-1 h-px phone:hidden" />
      {build && <div className="grid shrink-0 desk:h-8 phone:w-9 phone:h-11">{build}</div>}
      {askAI && <div className="grid shrink-0 desk:h-8 phone:w-9 phone:h-11">{askAI}</div>}
      {notificationBell && <div className="grid w-9 shrink-0 h-9">{notificationBell}</div>}
      {userMenu && <div className="grid shrink-0 h-9">{userMenu}</div>}
    </header>
  );
}

export interface AppShellProps extends Omit<ComponentProps<"div">, "children"> {
  appSidebar?: ReactNode;
  appHeader?: ReactNode;
  placeTabs?: ReactNode;
  page?: ReactNode;
  className?: string;
}

export function AppShell({
  appSidebar,
  appHeader,
  placeTabs,
  page,
  className,
  ...props
}: AppShellProps) {
  return (
    <div
      className={cn("flex items-start h-200 bg-background overflow-hidden", className)}
      {...props}
    >
      {appSidebar && <div className="grid w-64 shrink-0 self-stretch">{appSidebar}</div>}
      <div className="flex flex-col items-start min-w-0 flex-1 self-stretch">
        {appHeader && <div className="grid h-14 shrink-0 self-stretch">{appHeader}</div>}
        {placeTabs && <div className="grid h-9.25 shrink-0 self-stretch">{placeTabs}</div>}
        <div className="flex flex-col items-start min-h-0 flex-1 self-stretch overflow-hidden">
          {page}
        </div>
      </div>
    </div>
  );
}

export interface AppShellPhoneProps extends Omit<ComponentProps<"div">, "children"> {
  appHeader?: ReactNode;
  placeTabs?: ReactNode;
  page?: ReactNode;
  className?: string;
}

export function AppShellPhone({
  appHeader,
  placeTabs,
  page,
  className,
  ...props
}: AppShellPhoneProps) {
  return (
    <div
      className={cn("flex flex-col items-start h-211 bg-background overflow-hidden", className)}
      {...props}
    >
      {appHeader && <div className="grid h-14 shrink-0 self-stretch">{appHeader}</div>}
      {placeTabs && <div className="grid h-11.25 shrink-0 self-stretch">{placeTabs}</div>}
      <div className="flex flex-col items-start min-h-0 flex-1 self-stretch overflow-hidden">
        {page}
      </div>
    </div>
  );
}

/**
 * The phone's shell with its menu open (Shell / phone · menu open): the shell, a veil over it, and
 * the menu at the left edge. By hand: the three are placed over each other, which a design's auto
 * layout does not say. The sheet that opens and closes the menu is the caller's (Sidebar's own).
 */
export function AppShellPhoneMenuOpen({
  shell,
  menu,
  className,
}: {
  shell?: ReactNode;
  menu?: ReactNode;
  className?: string;
}) {
  return (
    <div
      data-slot="app-shell-phone-menu-open"
      className={cn("relative h-211 overflow-hidden bg-background", className)}
    >
      {shell}
      <div aria-hidden className="absolute inset-0 bg-black/50" />
      <div className="absolute inset-y-0 left-0 grid w-72">{menu}</div>
    </div>
  );
}
