import type { MyPlaces } from "@composable-os/core";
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

/** `places.mine` with no slices: every place across, as a product without a menu of slices. */
const mine = (places: Place[], slices: MyPlaces["slices"] = []) => {
  const inSlices = new Set(slices.flatMap((s) => s.places.map((p) => p.key)));
  const answer: MyPlaces = {
    preset: "gym",
    role: "admin",
    places,
    landing: places.find((p) => p.key === "today") ?? null,
    slices,
    across: places.filter((p) => p.key !== "today" && !inSlices.has(p.key)),
    objectSlices: {},
    glossary: {},
    messages: {},
    settings: [],
  };
  return { "places.mine": answer };
};

const slice = (key: string, label: string, places: Place[]): MyPlaces["slices"][number] => ({
  key,
  label,
  icon: null,
  home: { route: `/home/${key}`, numbers: [], queue: null, screen: null },
  places,
  settingsRoute: `/settings/business/${key}`,
});

const byKey = (key: string) => TWELVE.find((p) => p.key === key) as Place;
const SLICES = [
  slice("classes", "Classes", [byKey("timetable"), byKey("programs"), byKey("courses")]),
  slice("shop", "Shop", [byKey("shop"), byKey("payments")]),
  slice("members", "Members", [byKey("people"), byKey("leads"), byKey("inbox")]),
];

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
    "A slice open": {
      render: () => shell(true),
      answers: mine(TWELVE, SLICES),
      path: "/home/classes",
      height: 640,
      note: "Stage 86: the open slice's menu (its home, its places, its settings), then the places across.",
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
