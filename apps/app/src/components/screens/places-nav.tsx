// The menu's sections for what the installed packs offer (stage 79 step 2, ADR 1000): one per
// place a screen or a list suggests (`place.key`), holding the screens the host lists for the
// signed-in person (`screens.mine`) and the lists that suggest that place, and nothing else, so a
// screen they may not open is never named, not even greyed out. A list or a screen with no place
// is reached by links and search only.
//
// This is the menu until a preset decides it (`places.mine`, stage 79 steps 5 and 6): a section
// is headed by its key's words, and sections are in name order.
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@composable-os/ui/components/sidebar";
import { Link } from "@tanstack/react-router";
import {
  BoxIcon,
  BriefcaseIcon,
  FolderKanbanIcon,
  HandshakeIcon,
  LayoutPanelLeftIcon,
  type LucideIcon,
  TargetIcon,
} from "lucide-react";
import type { ObjectInfo } from "#/lib/schema";
import { placeGroups, useMyScreens } from "./screens.tsx";

const OBJECT_ICONS: Record<string, LucideIcon> = {
  "folder-kanban": FolderKanbanIcon,
  briefcase: BriefcaseIcon,
  handshake: HandshakeIcon,
  target: TargetIcon,
};

/**
 * The sections. `lists` are the objects whose lists may be offered (the full shell's, from the
 * field registry); a fixed-role account, which lists no records, passes none.
 */
export function PlacesNav({ lists = [] }: { lists?: readonly ObjectInfo[] }) {
  const { setOpenMobile } = useSidebar();
  const mine = useMyScreens();
  const groups = placeGroups(mine.data?.screens ?? [], lists);
  return groups.map(({ key, label, entries }) => (
    <SidebarGroup key={key} data-testid={`place-nav-${key}`}>
      <SidebarGroupLabel>{label}</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          {entries.map((entry) => {
            const Icon =
              entry.kind === "screen"
                ? LayoutPanelLeftIcon
                : (entry.object.icon && OBJECT_ICONS[entry.object.icon]) || BoxIcon;
            return (
              <SidebarMenuItem key={entry.id}>
                <SidebarMenuButton asChild tooltip={entry.label}>
                  {entry.kind === "screen" ? (
                    <Link
                      to="/s/$pack/$screen"
                      params={{ pack: entry.screen.pack, screen: entry.screen.key }}
                      activeProps={{ "data-active": true, "aria-current": "page" }}
                      onClick={() => setOpenMobile(false)}
                    >
                      <Icon />
                      <span>{entry.label}</span>
                    </Link>
                  ) : (
                    <Link
                      to="/x/$object"
                      params={{ object: entry.object.name }}
                      activeProps={{ "data-active": true, "aria-current": "page" }}
                      onClick={() => setOpenMobile(false)}
                    >
                      <Icon />
                      <span>{entry.label}</span>
                    </Link>
                  )}
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          })}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  ));
}
