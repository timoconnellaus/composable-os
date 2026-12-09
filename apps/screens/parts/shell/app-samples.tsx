// What a caller gives the app's own parts, as the design library draws them: the sidebar's menu, a
// place's tabs, a task list's rows. The parts checks' previews draw the parts with these.
import {
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@composable-os/ui/components/sidebar";
import { Tabs, TabsList, TabsTrigger } from "@composable-os/ui/components/tabs";
import { TaskRow } from "@composable-os/ui/components/tasks";
import {
  Building2Icon,
  CalendarDaysIcon,
  ChartColumnIcon,
  ContactIcon,
  CreditCardIcon,
  InboxIcon,
  PackageIcon,
  SettingsIcon,
  SunIcon,
  UsersIcon,
  WrenchIcon,
} from "lucide-react";
import type { ReactNode } from "react";

const MENU = [
  ["Today", SunIcon],
  ["Jobs", WrenchIcon],
  ["Schedule", CalendarDaysIcon],
  ["Customers", UsersIcon],
  ["Properties", Building2Icon],
  ["Stock", PackageIcon],
  ["Inbox", InboxIcon],
  ["Payments", CreditCardIcon],
  ["Team", ContactIcon],
  ["Reports", ChartColumnIcon],
  ["Settings", SettingsIcon],
] as const;

export function MenuSample({ touch = false }: { touch?: boolean }) {
  return (
    <>
      {MENU.map(([label, Icon]) => (
        <SidebarMenuItem key={label} className="w-full list-none">
          <SidebarMenuButton isActive={label === "Today"} className={touch ? "h-11" : undefined}>
            <Icon />
            <span>{label}</span>
          </SidebarMenuButton>
          {label === "Today" ? <SidebarMenuBadge>2</SidebarMenuBadge> : null}
        </SidebarMenuItem>
      ))}
    </>
  );
}

/** Line tabs as a bar of them holds them: the first is the one shown. */
export function LineTabs({ labels, touch = false }: { labels: string[]; touch?: boolean }) {
  return (
    <Tabs value={labels[0] ?? ""} className="contents">
      <TabsList variant="line" className="contents">
        {labels.map((label) => (
          <TabsTrigger key={label} value={label} size={touch ? "touch" : "default"}>
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}

export function InLineTabs({ value, children }: { value: string; children: ReactNode }) {
  return (
    <Tabs value={value} className="contents">
      <TabsList variant="line" className="contents">
        {children}
      </TabsList>
    </Tabs>
  );
}

export function TaskRowsSample({ touch = false }: { touch?: boolean }) {
  return (
    <>
      <TaskRow
        className="self-stretch"
        touch={touch}
        state="overdue"
        title="Call back about the blocked drain"
        due="Due 5 Dec 2026"
        about="Nina Turner"
      />
      <TaskRow
        className="self-stretch"
        touch={touch}
        title="Send the quote for the bathroom refit"
        due="Due 8 Dec 2026"
        about="Nina Turner"
      />
      <TaskRow
        className="self-stretch"
        touch={touch}
        title="Check stock of 15 mm copper before Thursday"
        due="Due 8 Dec 2026"
        about="Nina Turner"
      />
    </>
  );
}
