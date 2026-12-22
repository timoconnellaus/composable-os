// What the app gives the slice shell's parts, as the design library draws it: a sample of each
// place a caller fills (the top bar's search, Build, Ask AI, bell and user menu, the slices, the
// sidebar's menus, a place's tabs, a page). The parts checks' previews draw the parts with these;
// Build, Ask AI and the user menu are as wide as the design draws them, where its words round up
// to whole pixels.
import { Avatar, AvatarFallback } from "@composable-os/ui/components/avatar";
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import { Kbd } from "@composable-os/ui/components/kbd";
import { SidebarMenuButton, SidebarProvider } from "@composable-os/ui/components/sidebar";
import {
  SliceLink,
  SliceLinks,
  SliceSidebar,
  TopBar,
} from "@composable-os/ui/components/slice-shell";
import {
  BellIcon,
  BuildingIcon,
  CalendarDaysIcon,
  ChartColumnIcon,
  CreditCardIcon,
  HammerIcon,
  HouseIcon,
  PanelLeftIcon,
  PlusIcon,
  ReceiptIcon,
  SearchIcon,
  SettingsIcon,
  SparklesIcon,
  UsersIcon,
  WrenchIcon,
} from "lucide-react";
import type { ReactNode } from "react";

export function LinksSample({ size }: { size: "bar" | "phone" }) {
  return (
    <>
      <SliceLink size={size} label="Today" hasBadge count={2} />
      <SliceLink size={size} label="Jobs" current waiting />
      <SliceLink size={size} label="Stock" />
      <SliceLink size={size} label="Team" />
    </>
  );
}

function Bell({ phone }: { phone: boolean }) {
  return (
    <div className="relative">
      <Button variant="ghost" size="icon" className="size-full" aria-label="Notifications">
        <BellIcon />
      </Button>
      <span
        className={`absolute flex h-4 min-w-4 items-center justify-center rounded-full bg-topbar-primary px-1 text-[10px] font-medium text-topbar-primary-foreground ${phone ? "top-0.5 left-5.5" : "-top-0.5 left-4.5"}`}
      >
        3
      </span>
    </div>
  );
}

export function TopBarSample({
  phone,
  businessName,
  userName,
}: {
  phone: boolean;
  businessName: string;
  userName: string;
}) {
  return (
    <TopBar
      businessName={businessName}
      sidebarTrigger={
        <Button variant="ghost" size="icon" className="size-full" aria-label="Menu">
          <PanelLeftIcon />
        </Button>
      }
      links={<LinksSample size="bar" />}
      search={
        <Button
          variant="outline"
          className="relative justify-start border-topbar-field-border bg-topbar-field font-normal text-muted-foreground"
        >
          <SearchIcon />
          Search or jump to…
          <Kbd className="absolute top-1/2 right-3 -translate-y-1/2 bg-topbar-muted">⌘K</Kbd>
        </Button>
      }
      build={
        <Button variant="ghost" size="sm" className="w-19">
          <HammerIcon />
          Build
        </Button>
      }
      askAI={
        <Button variant="ghost" size="sm" className="w-29.5">
          <SparklesIcon />
          Ask AI
          <Kbd className="bg-topbar-muted">⌘J</Kbd>
        </Button>
      }
      notificationBell={<Bell phone={phone} />}
      userMenu={
        <Button variant="ghost" className="w-31.25 gap-2 px-2">
          <Avatar className="size-7">
            <AvatarFallback className="text-xs">SR</AvatarFallback>
          </Avatar>
          {userName}
        </Button>
      }
    />
  );
}

/** The sidebar's own buttons read the sidebar's state: a provider that draws no box of its own. */
export function InSidebar({ children }: { children: ReactNode }) {
  return <SidebarProvider className="contents">{children}</SidebarProvider>;
}

const MENU = [
  ["Home", HouseIcon],
  ["Work orders", WrenchIcon],
  ["Schedule", CalendarDaysIcon],
  ["Invoices", ReceiptIcon],
  ["Properties", BuildingIcon],
  ["Jobs settings", SettingsIcon],
] as const;
const ACROSS = [
  ["People", UsersIcon],
  ["Payments", CreditCardIcon],
  ["Reports", ChartColumnIcon],
  ["Settings", SettingsIcon],
] as const;

export function SidebarSample({ className }: { className?: string }) {
  return (
    <SliceSidebar
      className={className}
      acrossLabel="ACROSS THE BUSINESS"
      menu={MENU.map(([label, Icon]) => (
        <SidebarMenuButton key={label} isActive={label === "Work orders"}>
          <Icon />
          <span>{label}</span>
        </SidebarMenuButton>
      ))}
      across={ACROSS.map(([label, Icon]) => (
        <SidebarMenuButton key={label}>
          <Icon />
          <span>{label}</span>
        </SidebarMenuButton>
      ))}
    />
  );
}

export function PhoneLinksSample() {
  return <SliceLinks links={<LinksSample size="phone" />} />;
}

export function TabsSample() {
  return (
    <div className="flex items-center gap-4 border-b px-6 text-sm text-muted-foreground max-md:px-4">
      <span className="font-medium text-foreground">Today</span>
      <span>Tasks</span>
      <span>Waiting for you</span>
    </div>
  );
}

export function PageSample() {
  return (
    <div className="flex items-center gap-2 self-stretch border-b px-6 py-4 max-md:px-4 max-md:py-3">
      <h1 className="font-semibold text-2xl tracking-tight max-md:text-xl">Work orders</h1>
      <Badge variant="secondary">7</Badge>
      <Button className="ml-auto max-md:size-11" aria-label="New job">
        <PlusIcon />
        <span className="max-md:hidden">New job</span>
      </Button>
    </div>
  );
}
