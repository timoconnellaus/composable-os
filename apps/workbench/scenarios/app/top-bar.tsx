import type { MyPlaces } from "@composable-os/core";
import { Button } from "@composable-os/ui/components/button";
import { SidebarProvider } from "@composable-os/ui/components/sidebar";
import { SearchIcon, SparklesIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { PhoneSliceLinks, TopBar } from "#/components/frame/top-bar";
import { PRODUCT_NAME_META } from "#/components/product-name";
import { definePart } from "../../src/define.ts";

// The frame (stage 86 Part C): the bar across the top with the links to a person's slices, and on
// a phone the row of slice links under it. The links are given, as `useTopLinks` makes them from
// the person's menu; the words come from the app's message file through `places.mine`.

type Links = ComponentProps<typeof TopBar>["links"];

// The business's name, as the page's <meta> carries it (product-name.ts). Each frame draws one part.
if (
  typeof document !== "undefined" &&
  !document.querySelector(`meta[name="${PRODUCT_NAME_META}"]`)
) {
  const meta = document.createElement("meta");
  meta.name = PRODUCT_NAME_META;
  meta.content = "Northside Strength";
  document.head.appendChild(meta);
}

const link = (
  key: string,
  label: string,
  { current = false, waiting = 0 }: { current?: boolean; waiting?: number } = {},
): Links[number] => ({
  key,
  label,
  route: key === "today" ? "/" : `/home/${key}`,
  current,
  waiting,
  testId: `slice-link-${key}`,
});

const FIVE: Links = [
  { ...link("today", "Today"), badge: { count: 3, label: "3 waiting for you" } },
  link("classes", "Classes", { current: true }),
  link("members", "Members", { waiting: 2 }),
  link("shop", "Shop", { waiting: 6 }),
  link("programs", "Programs"),
  link("team", "Team"),
];

const NINE: Links = [
  ...FIVE,
  link("courses", "Courses"),
  link("events", "Events", { waiting: 1 }),
  link("content", "Content"),
  link("knowledge", "Procedures and help"),
];

const answers = {
  "places.mine": {
    preset: "gym",
    role: "admin",
    places: [],
    landing: null,
    slices: [],
    across: [],
    objectSlices: {},
    glossary: {},
    messages: {},
    settings: [],
  } satisfies MyPlaces,
};

const End = () => (
  <>
    <Button variant="ghost" size="icon" aria-label="Search">
      <SearchIcon />
    </Button>
    <Button variant="outline" size="sm">
      <SparklesIcon />
      Ask AI
    </Button>
  </>
);

const frame = (links: Links) => (
  <SidebarProvider className="min-h-0 flex-col">
    <TopBar links={links} end={<End />} />
    <PhoneSliceLinks links={links} />
    <div className="p-4 text-muted-foreground text-sm">The page.</div>
  </SidebarProvider>
);

export default definePart({
  name: "TopBar",
  source: "apps/app/src/components/frame/top-bar.tsx",
  category: "The frame",
  scenarios: {
    "Today and five slices": {
      render: () => frame(FIVE),
      answers,
      note: "Classes is open; Members and Shop have something waiting (a dot). On a phone the links are a row under the bar.",
    },
    "Nine slices, the rest under More": {
      render: () => frame(NINE),
      answers,
      note: "As many as fit across the top; More has a dot when one under it waits.",
    },
    "The open slice far along": {
      render: () => frame(NINE.map((l) => ({ ...l, current: l.key === "knowledge" }))),
      answers,
      note: "On a phone the row scrolls the open link into view.",
    },
    "One slice: no links": {
      render: () => frame([]),
      answers,
      note: "A coach, or the CRM: the sidebar is the menu.",
    },
  },
});
