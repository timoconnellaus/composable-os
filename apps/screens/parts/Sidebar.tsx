// The parts checks' preview of Sidebar: the design's gym menu, on the side, in the kind and the
// state (its provider's `open`) the variant names.
import { Avatar, AvatarFallback } from "@composable-os/ui/components/avatar";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
} from "@composable-os/ui/components/sidebar";
import { CalendarIcon, ChevronsUpDownIcon, HouseIcon, InboxIcon, UsersIcon } from "lucide-react";

const SIDES = { left: "left", right: "right" } as const;
const VARIANTS = { sidebar: "sidebar", floating: "floating", inset: "inset" } as const;
const KINDS = { icon: "icon", offcanvas: "offcanvas", none: "none" } as const;

export default function SidebarPreview({ values }: { values: Record<string, string> }) {
  return (
    <SidebarProvider open={values.state !== "collapsed"} className="contents">
      <Sidebar
        side={SIDES[values.side as keyof typeof SIDES] ?? "left"}
        variant={VARIANTS[values.variant as keyof typeof VARIANTS] ?? "sidebar"}
        collapsible={KINDS[values.collapsible as keyof typeof KINDS] ?? "icon"}
        className="h-160"
      >
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton size="lg">
                <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                  <HouseIcon className="size-4" />
                </div>
                <div className="grid flex-1 text-left text-sm">
                  <span className="truncate font-semibold">Northside Gym</span>
                  <span className="truncate text-xs">Staff</span>
                </div>
                <ChevronsUpDownIcon className="ml-auto" />
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>Workspace</SidebarGroupLabel>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton isActive>
                  <HouseIcon />
                  <span>Home</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton>
                  <InboxIcon />
                  <span>Inbox</span>
                </SidebarMenuButton>
                <SidebarMenuBadge>4</SidebarMenuBadge>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton>
                  <CalendarIcon />
                  <span>Calendar</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton>
                  <UsersIcon />
                  <span>People</span>
                </SidebarMenuButton>
                <SidebarMenuSub>
                  <SidebarMenuSubItem>
                    <SidebarMenuSubButton isActive>
                      <span>Members</span>
                    </SidebarMenuSubButton>
                  </SidebarMenuSubItem>
                  <SidebarMenuSubItem>
                    <SidebarMenuSubButton>
                      <span>Staff</span>
                    </SidebarMenuSubButton>
                  </SidebarMenuSubItem>
                </SidebarMenuSub>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton size="lg">
                <Avatar className="size-8">
                  <AvatarFallback>AK</AvatarFallback>
                </Avatar>
                <div className="grid flex-1 text-left text-sm">
                  <span className="truncate font-semibold">Alex Kim</span>
                  <span className="truncate text-xs">alex@northside.gym</span>
                </div>
                <ChevronsUpDownIcon className="ml-auto" />
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>
    </SidebarProvider>
  );
}
