// The one side menu's shell (ADR 2700): on a desktop the bar, the menu with an area open and a
// place's tabs over a page; on a phone the bar, the row of pages and the foot bar. `menu` draws the
// other menu: the settings one on a desktop, the phone's Menu open over the page.
import { Avatar, AvatarFallback } from "@composable-os/ui/components/avatar";
import { Button } from "@composable-os/ui/components/button";
import { Kbd } from "@composable-os/ui/components/kbd";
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
import {
  BellIcon,
  BriefcaseIcon,
  CalendarDaysIcon,
  CreditCardIcon,
  InboxIcon,
  type LucideIcon,
  MenuIcon,
  PackageIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  SparklesIcon,
  SunIcon,
  UsersIcon,
} from "lucide-react";
import { PageSample, TabsSample } from "./shell/samples.tsx";

interface Area {
  label: string;
  icon: LucideIcon;
  pages?: string[];
  count?: number;
  line?: boolean;
}

const AREAS: Area[] = [
  { label: "Today", icon: SunIcon },
  { label: "Inbox", icon: InboxIcon, count: 3 },
  { label: "Schedule", icon: CalendarDaysIcon },
  { label: "Jobs", icon: BriefcaseIcon, pages: ["All jobs", "Work orders", "Sites"] },
  { label: "Customers", icon: UsersIcon, pages: ["Everyone", "Agencies"] },
  { label: "Stock", icon: PackageIcon, pages: ["Stock levels", "Stocktakes"] },
  { label: "Money", icon: CreditCardIcon, pages: ["Invoices", "Payments"], line: true },
];
const HERE = "Work orders";
const SETTINGS = [
  ["Your business", ["Business details", "Opening hours"]],
  ["By area", ["Jobs", "Stock", "Money"]],
] as const;
const FOOT = [
  ["Today", SunIcon],
  ["Schedule", CalendarDaysIcon],
  ["Jobs", BriefcaseIcon],
  ["Inbox", InboxIcon],
] as const;

const here = (is: boolean) => (is ? ("page" as const) : undefined);
const settingsLink = (
  <SideItem href="#settings">
    <SettingsIcon aria-hidden />
    Settings
  </SideItem>
);

function Areas() {
  return (
    <SideMenuPanel aria-label="Menu" foot={settingsLink}>
      <ul>
        {AREAS.map(({ label, icon: Icon, pages, count, line }) => {
          const open = label === "Jobs";
          return (
            <SideArea
              key={label}
              line={line}
              item={
                <SideItem href="#area" open={open}>
                  <Icon aria-hidden />
                  <span className="flex-1">{label}</span>
                  {count && <SideCount aria-label={`${count} waiting`}>{count}</SideCount>}
                </SideItem>
              }
              toggle={
                pages &&
                !open && <SideToggle open={false} aria-label={`Show what is in ${label}`} />
              }
              pages={
                open && (
                  <SidePages>
                    {pages?.map((page) => (
                      <li key={page}>
                        <SidePage href="#page" aria-current={here(page === HERE)}>
                          {page}
                        </SidePage>
                      </li>
                    ))}
                  </SidePages>
                )
              }
            />
          );
        })}
      </ul>
    </SideMenuPanel>
  );
}

function Settings() {
  return (
    <SideMenuPanel aria-label="Settings">
      <SideBack href="#back">
        <SideBackMark />
        Back to work
      </SideBack>
      {SETTINGS.map(([group, lines]) => (
        <section key={group} aria-label={group}>
          <SideHeading>{group}</SideHeading>
          {lines.map((line) => (
            <SideItem key={line} href="#line" aria-current={here(line === "Opening hours")}>
              {line}
            </SideItem>
          ))}
        </section>
      ))}
    </SideMenuPanel>
  );
}

function Everything() {
  return (
    <SideMenuPanel aria-label="Everything" foot={settingsLink}>
      {AREAS.map(({ label, icon: Icon, pages }) =>
        pages ? (
          <section key={label} aria-label={label}>
            <SideHeading size="area">
              <Icon aria-hidden />
              {label}
            </SideHeading>
            <SidePages>
              {pages.map((page) => (
                <li key={page}>
                  <SidePage href="#page" aria-current={here(page === HERE)}>
                    {page}
                  </SidePage>
                </li>
              ))}
            </SidePages>
          </section>
        ) : (
          <SideItem key={label} href="#area">
            <Icon aria-hidden />
            {label}
          </SideItem>
        ),
      )}
    </SideMenuPanel>
  );
}

const TopBarSample = () => (
  <SideTopBar
    businessName="Marsh Plumbing & Gas"
    search={
      <Button
        variant="outline"
        className="relative justify-start border-topbar-field-border bg-topbar-field font-normal text-muted-foreground"
      >
        <SearchIcon />
        Search people, jobs and settings
        <Kbd className="absolute top-1/2 right-3 -translate-y-1/2 bg-topbar-muted">⌘K</Kbd>
      </Button>
    }
    searchIcon={
      <Button variant="ghost" size="icon" className="size-full" aria-label="Search">
        <SearchIcon />
      </Button>
    }
    add={
      <Button className="max-md:size-full max-md:bg-transparent max-md:text-topbar-foreground">
        <PlusIcon />
        <span className="max-md:sr-only">Add</span>
      </Button>
    }
    askAI={
      <Button variant="ghost" size="sm">
        <SparklesIcon />
        Ask AI
      </Button>
    }
    notificationBell={
      <Button variant="ghost" size="icon" className="size-full" aria-label="Notifications">
        <BellIcon />
      </Button>
    }
    userMenu={
      <Button variant="ghost" size="icon" className="size-full" aria-label="SR, your account">
        <Avatar className="size-7">
          <AvatarFallback className="text-xs">SR</AvatarFallback>
        </Avatar>
      </Button>
    }
  />
);

export default function SideShellPreview({ values }: { values: Record<string, string> }) {
  const other = values.menu === "open";
  const phone = values.breakpoint === "phone";
  return (
    <SideShell
      topBar={<TopBarSample />}
      menu={other && !phone ? <Settings /> : <Areas />}
      pageRow={
        <SidePageRow aria-label="Jobs">
          {["All jobs", "Work orders", "Sites"].map((page) => (
            <SidePageTab key={page} href="#page" aria-current={here(page === HERE)}>
              {page}
            </SidePageTab>
          ))}
        </SidePageRow>
      }
      phoneMenu={other && phone ? <Everything /> : undefined}
      placeTabs={other ? undefined : <TabsSample />}
      page={<PageSample />}
      footBar={
        <FootBar aria-label="Main">
          {FOOT.map(([label, Icon]) => (
            <FootBarItem
              key={label}
              icon={<Icon aria-hidden />}
              label={label}
              current={label === "Jobs" && !other}
              waiting={label === "Inbox"}
            >
              {/* biome-ignore lint/a11y/useAnchorContent: the part puts the words in it. */}
              <a href="#area" aria-current={here(label === "Jobs" && !other)} />
            </FootBarItem>
          ))}
          <FootBarItem
            icon={<MenuIcon aria-hidden />}
            label="Menu"
            current={other}
            aria-expanded={other}
          />
        </FootBar>
      }
    />
  );
}
