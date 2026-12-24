// What a caller gives the app's own parts, as the design library draws them: the sidebar's menu, a
// place's tabs, a task list's rows. The parts checks' previews draw the parts with these.
import { Avatar, AvatarFallback } from "@composable-os/ui/components/avatar";
import { Button } from "@composable-os/ui/components/button";
import {
  DataTableCell,
  DataTableHead,
  DataTableRow,
} from "@composable-os/ui/components/data-table";
import { Kbd } from "@composable-os/ui/components/kbd";
import { PageLayout } from "@composable-os/ui/components/page-layout";
import {
  DetailItem,
  DetailList,
  RecordHeader,
  RecordSection,
  RecordTab,
  RecordTabsBar,
} from "@composable-os/ui/components/record";
import {
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@composable-os/ui/components/sidebar";
import { Tabs, TabsList, TabsTrigger } from "@composable-os/ui/components/tabs";
import { TaskRow } from "@composable-os/ui/components/tasks";
import {
  BellIcon,
  Building2Icon,
  CalendarDaysIcon,
  ChartColumnIcon,
  ContactIcon,
  CreditCardIcon,
  EllipsisIcon,
  HammerIcon,
  InboxIcon,
  PackageIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  SparklesIcon,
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

/** What the app puts in its header: the search, Build, Ask AI, the bell and who is signed in. */
export function HeaderSamples(phone: boolean) {
  return {
    search: phone ? (
      <Button
        variant="outline"
        size="touch"
        className="h-9 justify-start px-3 text-muted-foreground"
      >
        <SearchIcon />
        <span className="truncate">Search</span>
      </Button>
    ) : (
      <Button variant="outline" className="relative justify-start px-3 text-muted-foreground">
        <SearchIcon />
        <span className="truncate">Search or jump to…</span>
        <Kbd className="absolute top-2 right-3">⌘K</Kbd>
      </Button>
    ),
    build: phone ? (
      <Button variant="ghost" size="icon-touch" className="w-9" aria-label="Build">
        <HammerIcon />
      </Button>
    ) : (
      <Button variant="ghost" size="sm">
        <HammerIcon />
        Build
      </Button>
    ),
    askAI: phone ? (
      <Button variant="ghost" size="icon-touch" className="w-9" aria-label="Ask AI">
        <SparklesIcon />
      </Button>
    ) : (
      <Button variant="ghost" size="sm" className="gap-1.5 px-2.5 font-normal">
        <SparklesIcon />
        <span className="font-medium">Ask AI</span>
        <Kbd>⌘J</Kbd>
      </Button>
    ),
    notificationBell: (
      <div className="relative">
        <Button
          variant="ghost"
          size={phone ? "icon-touch" : "icon"}
          className={phone ? "absolute top-0 left-0" : "size-full"}
          aria-label="Notifications"
        >
          <BellIcon />
        </Button>
        <span className="absolute -top-0.5 left-4.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-medium text-primary-foreground">
          3
        </span>
      </div>
    ),
    userMenu: (
      <div className="flex items-center gap-2 rounded-md px-2">
        <Avatar className="size-7">
          <AvatarFallback>SR</AvatarFallback>
        </Avatar>
        {phone ? null : <span className="text-sm font-medium">User name</span>}
      </div>
    ),
  };
}

/** The page the shells are drawn with: Today, and nothing under its header. */
export function PageSample() {
  return (
    <PageLayout
      className="self-stretch"
      title="Today"
      width="standard"
      description="Tuesday 8 December"
      scroll="none"
    >
      {null}
    </PageLayout>
  );
}

const STOCK = [
  ["15 mm copper pipe, 3 m", "Van 2", "24 lengths"],
  ["Flexi hose 450 mm", "Workshop", "3 left"],
  ["Isolation valve 15 mm", "Van 1", "18"],
  ["PTFE tape 12 mm", "Van 2", "40 rolls"],
  ["Basin waste 32 mm", "Workshop", "6"],
] as const;

/** A sample table's heads: five columns, the first sorted. */
export function HeadsSample() {
  return (
    <>
      <DataTableHead className="w-75 shrink-0" sort="asc" label="Item" />
      <DataTableHead className="min-w-0 flex-1" label="Kept in" />
      <DataTableHead className="min-w-0 flex-1" label="On hand" />
      <DataTableHead className="min-w-0 flex-1" sort="off" label="Used for" />
      <DataTableHead className="min-w-0 flex-1" label="Supplier" />
    </>
  );
}

/** A sample table's rows, each of the cell parts. */
export function RowsSample() {
  return (
    <>
      {STOCK.map(([name, place, amount]) => (
        <DataTableRow
          key={name}
          className="self-stretch"
          checkboxProps={{ "aria-label": `Select ${name}` }}
          cells={
            <>
              <DataTableCell
                className="w-75 shrink-0"
                content="strong"
                value={name}
                firstTag=""
                secondTag=""
              />
              <DataTableCell className="min-w-0 flex-1" value={place} firstTag="" secondTag="" />
              <DataTableCell className="min-w-0 flex-1" value={amount} firstTag="" secondTag="" />
              <DataTableCell
                className="min-w-0 flex-1"
                content="tags"
                value=""
                firstTag="Plumbing"
                secondTag="Urgent"
              />
              <DataTableCell
                className="min-w-0 flex-1"
                content="empty"
                value=""
                firstTag=""
                secondTag=""
              />
            </>
          }
        />
      ))}
    </>
  );
}

/** A record's four tabs, the first the one shown and the second with a count; on a phone, at touch size. */
export function RecordTabsSample({ phone = false }: { phone?: boolean }) {
  const size = phone ? "touch" : "default";
  return (
    <Tabs value="Overview" className="contents">
      <TabsList variant="line" className="contents">
        <RecordTab active size={size} label="Overview" tabsTriggerValue="Overview" />
        <RecordTab
          active={false}
          size={size}
          label="Jobs"
          tabsTriggerValue="Jobs"
          hasCount
          count="3"
        />
        <RecordTab active={false} size={size} label="Quotes" tabsTriggerValue="Quotes" />
        <RecordTab active={false} size={size} label="History" tabsTriggerValue="History" />
      </TabsList>
    </Tabs>
  );
}

/** A record page's parts, as RecordLayout's design holds them: a property; on a phone, its buttons and tabs at touch size. */
export function recordSample(phone: boolean) {
  return {
    header: (
      <RecordHeader
        avatar="square"
        back
        backLabel="Properties"
        title="14 Kent Street"
        hasSubtitle
        subtitle="Harbour Strata · 6 units"
        avatarChildren="KS"
        actions={
          <>
            <Button variant="outline" size={phone ? "touch" : "sm"}>
              <PlusIcon />
              Task
            </Button>
            <Button
              variant="outline"
              size={phone ? "icon-touch" : "icon"}
              className={phone ? undefined : "size-8"}
              aria-label="More"
            >
              <EllipsisIcon />
            </Button>
          </>
        }
      />
    ),
    tabs: <RecordTabsBar tabs={<RecordTabsSample phone={phone} />} />,
    main: <RecordSection className="self-stretch" label="Open jobs" />,
    side: (
      <DetailList className="flex flex-col gap-4 self-stretch">
        <DetailItem className="self-stretch" label="Getting in" value="Key safe by the side gate" />
        <DetailItem className="self-stretch" label="Owner" value="Harbour Strata" />
      </DetailList>
    ),
  };
}
