import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@composable-os/ui/components/sidebar";
import { PlacesSidebar } from "#/components/app-sidebar";
import type { Place } from "#/lib/places";
import { definePart } from "../../src/define.ts";
import { Act } from "../../src/fake/act.tsx";
import { OperationError, pending } from "../../src/fake/call-operation.ts";

const place = (
  key: string,
  label: string,
  icon: string | null,
  route: string,
  ref = key,
): Place => ({
  key,
  label,
  icon,
  group: null,
  tabs: [{ key, label, parts: [{ kind: "core", ref, label, route }], keywords: [] }],
});

const THREE = [
  place("today", "Today", "sun", "/today"),
  place("people", "Members", "users", "/people"),
  place("settings", "Settings", "settings", "/settings"),
];

const TWELVE = [
  place("today", "Today", "sun", "/today"),
  place("timetable", "Timetable", "calendar-days", "/s/classes/timetable"),
  place("people", "Members", "users", "/people"),
  place("leads", "Leads", "contact", "/x/crm.lead"),
  place("programs", "Programs", "dumbbell", "/s/programs/library"),
  place("courses", "Courses", "graduation-cap", "/s/courses/catalogue"),
  place("shop", "Shop", "shopping-bag", "/orders"),
  place("payments", "Payments", "credit-card", "/subscriptions"),
  place("inbox", "Inbox", "inbox", "/inbox"),
  place("approvals", "Waiting for you", "ticket", "/approvals", "approvals"),
  place(
    "duplicates",
    "Possible duplicates and contacts to tidy up",
    null,
    "/duplicates",
    "duplicates",
  ),
  place("settings", "Settings", "settings", "/settings"),
];

const mine = (places: Place[]) => ({
  "places.mine": { preset: "gym", role: "admin", places, settings: [] },
});

/** The shell's sidebar beside an empty page, as the app lays it out. */
const shell = (badges = false) => (
  <SidebarProvider className="h-[640px] min-h-0 overflow-hidden">
    <PlacesSidebar
      {...(badges
        ? {
            badgeOf: (p: Place) =>
              p.key === "approvals"
                ? { count: 7, label: "waiting for review", testId: "approvals-count" }
                : p.key === "duplicates"
                  ? {
                      count: 140,
                      label: "possible duplicates to review",
                      testId: "duplicates-count",
                    }
                  : undefined,
          }
        : {})}
    />
    <SidebarInset className="min-h-0 min-w-0">
      <header className="flex h-12 items-center gap-2 border-b px-3">
        <SidebarTrigger />
        <span className="text-sm font-medium">Members</span>
      </header>
    </SidebarInset>
  </SidebarProvider>
);

export default definePart({
  name: "PlacesSidebar",
  source: "apps/app/src/components/app-sidebar.tsx",
  category: "Shell",
  scenarios: {
    "Three places": { render: () => shell(), answers: mine(THREE), path: "/people", height: 640 },
    "Twelve places, with counts": {
      render: () => shell(true),
      answers: mine(TWELVE),
      path: "/people",
      height: 640,
      note: "A long place name runs under its count.",
    },
    "Phone: the drawer open": {
      render: () => <Act steps={[{ click: '[data-sidebar="trigger"]' }]}>{shell(true)}</Act>,
      answers: mine(TWELVE),
      path: "/people",
      height: 640,
      widths: [320, 390],
    },
    Loading: { render: () => shell(), answers: { "places.mine": pending() }, height: 640 },
    "Failed to load": {
      render: () => shell(),
      answers: {
        "places.mine": new OperationError("internal", "manifest of classes failed to parse"),
      },
      height: 640,
      note: "A failed load leaves an empty menu, with nothing said.",
    },
  },
});
