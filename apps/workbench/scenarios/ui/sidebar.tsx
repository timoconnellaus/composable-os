import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
  SidebarSeparator,
  SidebarTrigger,
} from "@composable-os/ui/components/sidebar";
import {
  BarChart3Icon,
  CalendarIcon,
  CreditCardIcon,
  DumbbellIcon,
  HomeIcon,
  InboxIcon,
  type LucideIcon,
  SettingsIcon,
  UsersIcon,
} from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import { definePart } from "../../src/define.ts";

const PLACES: { label: string; icon: LucideIcon; badge?: string }[] = [
  { label: "Home", icon: HomeIcon },
  { label: "Inbox", icon: InboxIcon, badge: "12" },
  { label: "Members", icon: UsersIcon },
  { label: "Timetable", icon: CalendarIcon },
  { label: "Programs", icon: DumbbellIcon },
  { label: "Payments", icon: CreditCardIcon, badge: "3" },
  { label: "Reports", icon: BarChart3Icon },
];
const ICONS = [UsersIcon, CalendarIcon, DumbbellIcon, CreditCardIcon, BarChart3Icon, InboxIcon];
const MANY = [
  "Members",
  "Leads",
  "Trials",
  "Bookings",
  "Waitlists",
  "Classes",
  "Class types",
  "Coaches",
  "Rooms",
  "Programs",
  "Exercise bank",
  "Workouts",
  "Personal training",
  "Memberships",
  "Class packs",
  "Payments",
  "Failed payments",
  "Refunds",
  "Invoices",
  "Discount codes",
  "Waivers",
  "Check-ins",
  "Messages",
  "Email campaigns",
  "Text reminders",
  "Reviews",
  "Members who haven't booked in 30 days",
  "Attendance by class, coach and time of day",
  "Reports",
  "Settings",
];

function Shell({ children }: { children: ReactNode }) {
  return (
    <>
      <Sidebar collapsible="icon">
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton size="lg" tooltip="Ironbark Strength & Conditioning">
                <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                  <DumbbellIcon className="size-4" />
                </div>
                <span className="truncate font-semibold">Ironbark Strength & Conditioning</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>
        <SidebarContent>{children}</SidebarContent>
        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton tooltip="Settings">
                <SettingsIcon /> <span>Settings</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>
      <SidebarInset>
        <header className="flex h-12 items-center gap-2 border-b px-3">
          <SidebarTrigger />
          <span className="text-sm font-medium">Members</span>
        </header>
        <div className="p-4 text-sm text-muted-foreground">248 members, 31 on a paused plan.</div>
      </SidebarInset>
    </>
  );
}

function Places() {
  return (
    <SidebarGroup>
      <SidebarGroupLabel>Gym</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          {PLACES.map((p) => (
            <SidebarMenuItem key={p.label}>
              <SidebarMenuButton isActive={p.label === "Members"} tooltip={p.label}>
                <p.icon /> <span>{p.label}</span>
              </SidebarMenuButton>
              {p.badge ? <SidebarMenuBadge>{p.badge}</SidebarMenuBadge> : null}
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

/** Presses the sidebar's trigger once it is drawn: the phone's drawer opens. */
function Pressed({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    ref.current?.querySelector<HTMLButtonElement>("[data-sidebar=trigger]")?.click();
  }, []);
  return <div ref={ref}>{children}</div>;
}

export default definePart({
  name: "Sidebar",
  source: "packages/ui/src/components/sidebar.tsx",
  category: "Navigation",
  scenarios: {
    Expanded: {
      note: "below 768 the sidebar is a drawer, closed: only the trigger shows",
      height: 560,
      render: () => (
        <SidebarProvider>
          <Shell>
            <Places />
          </Shell>
        </SidebarProvider>
      ),
    },
    "Collapsed to icons": {
      height: 560,
      render: () => (
        <SidebarProvider defaultOpen={false}>
          <Shell>
            <Places />
          </Shell>
        </SidebarProvider>
      ),
    },
    "Phone drawer, open": {
      note: "28–32px items even in the drawer",
      height: 640,
      widths: [320, 390],
      render: () => (
        <Pressed>
          <SidebarProvider>
            <Shell>
              <Places />
            </Shell>
          </SidebarProvider>
        </Pressed>
      ),
    },
    "30 items, long labels": {
      note: "the content scrolls; long labels truncate",
      height: 720,
      render: () => (
        <SidebarProvider>
          <Shell>
            <SidebarGroup>
              <SidebarGroupLabel>
                Everything in this gym's product, in one long menu
              </SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {MANY.map((label, i) => {
                    const Icon = ICONS[i % ICONS.length] ?? UsersIcon;
                    return (
                      <SidebarMenuItem key={label}>
                        <SidebarMenuButton isActive={i === 3} tooltip={label}>
                          <Icon /> <span>{label}</span>
                        </SidebarMenuButton>
                        {i % 7 === 1 ? <SidebarMenuBadge>{i * 3}</SidebarMenuBadge> : null}
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </Shell>
        </SidebarProvider>
      ),
    },
    "Sub-menu and loading": {
      note: "the skeleton's widths come from Math.random, so this picture differs between runs",
      height: 560,
      render: () => (
        <SidebarProvider>
          <Shell>
            <SidebarGroup>
              <SidebarGroupLabel>Timetable</SidebarGroupLabel>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton isActive>
                    <CalendarIcon /> <span>Classes</span>
                  </SidebarMenuButton>
                  <SidebarMenuSub>
                    <SidebarMenuSubItem>
                      <SidebarMenuSubButton isActive>This week</SidebarMenuSubButton>
                    </SidebarMenuSubItem>
                    <SidebarMenuSubItem>
                      <SidebarMenuSubButton>Next week</SidebarMenuSubButton>
                    </SidebarMenuSubItem>
                    <SidebarMenuSubItem>
                      <SidebarMenuSubButton>Public holiday timetable</SidebarMenuSubButton>
                    </SidebarMenuSubItem>
                  </SidebarMenuSub>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroup>
            <SidebarSeparator />
            <SidebarGroup>
              <SidebarGroupLabel>Saved lists</SidebarGroupLabel>
              <SidebarMenu>
                {[0, 1, 2, 3].map((n) => (
                  <SidebarMenuItem key={n}>
                    <SidebarMenuSkeleton showIcon />
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroup>
          </Shell>
        </SidebarProvider>
      ),
    },
  },
});
