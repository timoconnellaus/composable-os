// Main navigation. On phone widths the shadcn Sidebar renders as a drawer (Sheet); following a
// link closes it.
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@composable-os/ui/components/sidebar";
import { Link, useRouteContext } from "@tanstack/react-router";
import { ActivitySquareIcon } from "lucide-react";
import { MAIN_NAV, type NavItem, navItemShown, SETTINGS_NAV } from "#/lib/nav";
import { useExtensionObjects } from "#/lib/schema";
import { usePendingCount } from "./approvals/hooks.ts";
import { useThreadUnread } from "./assistant/thread-provider.tsx";
import { useDuplicateCount } from "./duplicates/hooks.ts";
import { useProductName } from "./product-name.ts";
import { PlacesNav } from "./screens/places-nav.tsx";

function NavLink({
  item,
  badge,
  badgeLabel = "waiting for review",
  badgeTestId = "approvals-count",
}: {
  item: NavItem;
  badge?: number | undefined;
  badgeLabel?: string;
  badgeTestId?: string;
}) {
  const { setOpenMobile } = useSidebar();
  return (
    <SidebarMenuItem>
      <SidebarMenuButton asChild tooltip={item.label}>
        <Link
          to={item.to}
          activeOptions={{ exact: item.to === "/" }}
          activeProps={{ "data-active": true, "aria-current": "page" }}
          onClick={() => setOpenMobile(false)}
        >
          <item.icon />
          <span>{item.label}</span>
        </Link>
      </SidebarMenuButton>
      {badge ? (
        <SidebarMenuBadge
          className="rounded-full bg-primary text-primary-foreground peer-hover/menu-button:text-primary-foreground peer-data-[active=true]/menu-button:text-primary-foreground"
          aria-label={`${badge} ${badgeLabel}`}
          data-testid={badgeTestId}
        >
          {badge > 99 ? "99+" : badge}
        </SidebarMenuBadge>
      ) : null}
    </SidebarMenuItem>
  );
}

export function AppSidebar() {
  const productName = useProductName();
  const { setOpenMobile } = useSidebar();
  const pendingCount = usePendingCount();
  const duplicateCount = useDuplicateCount();
  const unread = useThreadUnread().unread;
  const { navPermissions } = useRouteContext({ from: "/_app" });
  const nav = MAIN_NAV.filter((item) => navItemShown(item, navPermissions));
  const lists = useExtensionObjects();
  return (
    <Sidebar
      aria-label="Main navigation"
      className="h-dvh pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
    >
      <SidebarHeader>
        <div className="px-2 py-1.5 text-lg font-semibold tracking-tight">{productName}</div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {nav.map((item) =>
                item.to === "/duplicates" ? (
                  <NavLink
                    key={item.to}
                    item={item}
                    badge={duplicateCount}
                    badgeLabel="possible duplicates to review"
                    badgeTestId="duplicates-count"
                  />
                ) : item.to === "/assistant" ? (
                  <NavLink
                    key={item.to}
                    item={item}
                    badge={unread}
                    badgeLabel="unread in your chat"
                    badgeTestId="assistant-unread-nav"
                  />
                ) : (
                  <NavLink
                    key={item.to}
                    item={item}
                    badge={item.to === "/approvals" ? pendingCount : undefined}
                  />
                ),
              )}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        {/* What the installed packs offer, by the place each suggests (stage 79, ADR 1000). */}
        <PlacesNav lists={lists} />
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          {SETTINGS_NAV.filter((item) => item.to === "/settings").map((item) => (
            <NavLink key={item.to} item={item} />
          ))}
          <SidebarMenuItem>
            <SidebarMenuButton asChild>
              <Link to="/status" onClick={() => setOpenMobile(false)}>
                <ActivitySquareIcon />
                <span>System status</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
