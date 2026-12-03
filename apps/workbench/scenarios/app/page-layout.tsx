import { Button } from "@composable-os/ui/components/button";
import { Input } from "@composable-os/ui/components/input";
import { Tabs, TabsList, TabsTrigger } from "@composable-os/ui/components/tabs";
import { DownloadIcon, FilterIcon, MoreHorizontalIcon, PlusIcon, UploadIcon } from "lucide-react";
import type { ReactNode } from "react";
import {
  PageCount,
  PageLayout,
  type PageLayoutProps,
  SaveBar,
} from "#/components/layout/page-layout";
import { definePart } from "../../src/define.ts";

const ROWS = [
  "Jordan Lee",
  "Priya Raman",
  "Sam O'Connell",
  "Mei Chen",
  "Tom Nguyen",
  "Ana Souza",
  "Liam Walsh",
  "Noor Haddad",
  "Kenji Sato",
  "Ruby Clarke",
  "Oscar Bell",
  "Isla Grant",
];

const body = (
  <>
    {ROWS.map((name) => (
      <div key={name} className="rounded-lg border p-3 text-sm">
        <div className="font-medium">{name}</div>
        <div className="text-muted-foreground">Unlimited classes · renews 9 Mar 2026</div>
      </div>
    ))}
  </>
);

/** The page as the app's shell gives it: a box of the window's height under the header. */
const page = (props: Omit<PageLayoutProps, "children">, children: ReactNode = body) => (
  <div style={{ height: 560 }} className="flex flex-col">
    <PageLayout {...props}>{children}</PageLayout>
  </div>
);

const SIX = (
  <>
    <Button variant="outline" size="sm">
      <UploadIcon />
      Import
    </Button>
    <Button variant="outline" size="sm">
      <DownloadIcon />
      Export
    </Button>
    <Button variant="outline" size="sm">
      Merge duplicates
    </Button>
    <Button variant="outline" size="sm">
      Send a message
    </Button>
    <Button variant="ghost" size="icon-sm" aria-label="More">
      <MoreHorizontalIcon />
    </Button>
    <Button size="sm">
      <PlusIcon />
      Add a member
    </Button>
  </>
);

const TOOLBAR = (
  <>
    <Input
      placeholder="Search members…"
      className="h-8 w-full max-w-64"
      aria-label="Search members"
    />
    <Button variant="outline" size="sm">
      <FilterIcon />
      Filter
    </Button>
    <Button variant="ghost" size="sm">
      Active
    </Button>
    <Button variant="ghost" size="sm">
      Paused
    </Button>
    <Button variant="ghost" size="sm">
      Columns
    </Button>
  </>
);

const TABS = (
  <Tabs defaultValue="members">
    <TabsList variant="line" className="h-9 justify-start gap-4 p-0">
      {["Members", "Memberships", "Passes", "Leads", "Waitlist"].map((t) => (
        <TabsTrigger key={t} value={t.toLowerCase()} className="flex-none px-0">
          {t}
        </TabsTrigger>
      ))}
    </TabsList>
  </Tabs>
);

export default definePart({
  name: "PageLayout",
  source: "apps/app/src/components/layout/page-layout.tsx",
  category: "Frames and record pages",
  scenarios: {
    "Title only": { render: () => page({ title: "Members" }), height: 560 },
    "Count, one action": {
      render: () =>
        page({
          title: "Members",
          count: <PageCount value={1284} noun="members" />,
          actions: (
            <Button size="sm">
              <PlusIcon />
              Add a member
            </Button>
          ),
        }),
      height: 560,
    },
    "Counting, capped": {
      render: () => (
        <div className="grid gap-4">
          {page({ title: "Members", count: <PageCount value={undefined} isPending /> }, null)}
          {page({ title: "Bookings", count: <PageCount value={10000} capped /> }, null)}
        </div>
      ),
      height: 1120,
    },
    "Long title": {
      render: () =>
        page({
          title: "Northern Illawarra Masters Weightlifting and Strongman Association members",
          count: <PageCount value={86} />,
          description:
            "Everyone who has trained with the association since it moved into the Fairy Meadow gym, including lapsed members kept for their training history.",
          actions: <Button size="sm">Add a member</Button>,
        }),
      height: 560,
    },
    "Six actions": {
      render: () => page({ title: "Members", count: <PageCount value={1284} />, actions: SIX }),
      height: 560,
      note: "On a phone the actions wrap onto lines of their own; there is no overflow menu.",
    },
    "Back link, tabs and toolbar": {
      render: () =>
        page({
          title: "Members",
          back: { to: "/", label: "Today" },
          count: <PageCount value={1284} />,
          actions: SIX,
          tabs: TABS,
          toolbar: TOOLBAR,
        }),
      height: 560,
      note: "On a phone the header takes most of the window before the list starts.",
    },
    "Save bar": {
      render: () =>
        page({
          title: "Opening hours",
          width: "md",
          footer: (
            <SaveBar dirty message="You changed Monday and Saturday">
              <Button variant="ghost" size="sm">
                Discard
              </Button>
              <Button size="sm">Save</Button>
            </SaveBar>
          ),
        }),
      height: 560,
    },
    "Narrow width (sm)": {
      render: () =>
        page({
          title: "Your profile",
          width: "sm",
          description: "What members see on the booking page.",
        }),
      height: 560,
    },
    "Body scrolls itself (scroll none)": {
      render: () =>
        page(
          { title: "Bookings", count: <PageCount value={312} />, toolbar: TOOLBAR, scroll: "none" },
          <div className="min-h-0 flex-1 overflow-auto border-t bg-muted/30 p-4 text-sm text-muted-foreground">
            A table fills the body and scrolls itself.
          </div>,
        ),
      height: 560,
    },
  },
});
