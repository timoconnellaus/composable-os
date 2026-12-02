import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@composable-os/ui/components/card";
import { MailIcon, MoreHorizontalIcon, PhoneIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import {
  RecordLayout,
  type RecordLayoutProps,
  RecordLayoutSkeleton,
  type RecordTab,
} from "#/components/record/record-layout";
import { definePart } from "../../src/define.ts";

const block = (text: string, lines = 6) => (
  <div className="grid gap-3">
    {Array.from({ length: lines }, (_, i) => (
      // biome-ignore lint/suspicious/noArrayIndexKey: placeholder rows.
      <div key={i} className="rounded-lg border p-3 text-sm">
        {text} {i + 1}
      </div>
    ))}
  </div>
);

const TABS: RecordTab[] = [
  { value: "overview", label: "Overview", content: block("Booking", 4) },
  { value: "bookings", label: "Bookings", count: 42, content: block("Booking") },
  { value: "payments", label: "Payments", count: 3, content: block("Payment") },
  { value: "training", label: "Training", content: block("Session") },
  { value: "messages", label: "Messages", count: 12, content: block("Message") },
  { value: "notes", label: "Notes", content: block("Note") },
  { value: "tasks", label: "Tasks", count: 2, content: block("Task") },
  { value: "history", label: "History", content: block("Change") },
];

const SIDE = (
  <>
    <Card className="gap-2 py-4">
      <CardHeader className="px-4">
        <CardTitle className="text-sm">Contact</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-1 px-4 text-sm">
        <span>jordan.lee@example.com</span>
        <span>+61 412 555 019</span>
      </CardContent>
    </Card>
    <Card className="gap-2 py-4">
      <CardHeader className="px-4">
        <CardTitle className="text-sm">Membership</CardTitle>
      </CardHeader>
      <CardContent className="px-4 text-sm">Unlimited classes · renews 9 Mar 2026</CardContent>
    </Card>
  </>
);

const ACTIONS = (
  <>
    <Button variant="outline" size="sm">
      <MailIcon />
      Email
    </Button>
    <Button variant="outline" size="sm">
      <PhoneIcon />
      Call
    </Button>
    <Button variant="ghost" size="icon-sm" aria-label="More">
      <MoreHorizontalIcon />
    </Button>
  </>
);

function Page(props: Partial<RecordLayoutProps> & { start?: string }) {
  const tabs = props.tabs ?? TABS;
  const [tab, setTab] = useState(props.start ?? tabs[0]?.value ?? "");
  return (
    <div style={{ height: 640 }}>
      <RecordLayout
        title="Jordan Lee"
        subtitle="Member since January 2026 · Unlimited classes"
        back={{ to: "/", label: "People" }}
        actions={ACTIONS}
        side={SIDE}
        {...props}
        tabs={tabs}
        tab={tab}
        onTabChange={setTab}
      />
    </div>
  );
}

const frame = (node: ReactNode) => ({ render: () => node, height: 640 });

export default definePart({
  name: "RecordLayout",
  source: "apps/app/src/components/record/record-layout.tsx",
  category: "Frames and record pages",
  scenarios: {
    "Three tabs": frame(<Page tabs={TABS.slice(0, 3)} />),
    "Eight tabs": {
      ...frame(<Page />),
      note: "On a phone the side panel comes before the Overview's content.",
    },
    "Another tab (no side panel on a phone)": frame(<Page start="bookings" />),
    "Long name, badge and subtitle": frame(
      <Page
        title="Maximiliana Alexandra Featherstonehaugh-Wolfeschlegelsteinhausen"
        subtitle="Head coach at The Northern Illawarra Masters Weightlifting and Strongman Association · since 2019"
        badge={<Badge variant="secondary">2 changes waiting</Badge>}
      />,
    ),
    "Square avatar, a banner": frame(
      <Page
        title="Illawarra Rowing Club"
        subtitle="irc.example.com"
        squareAvatar
        banner={
          <div className="rounded-md border border-dashed p-2 text-sm text-muted-foreground">
            In Trash: it is erased for good on 1 April 2026.
          </div>
        }
      />,
    ),
    "No side panel": frame(<Page side={null} />),
    "No actions": frame(<Page actions={undefined} />),
    "Tabs still loading": frame(<Page tabs={[]} tabsPending />),
    "The record loading": frame(
      <div style={{ height: 640 }}>
        <RecordLayoutSkeleton />
      </div>,
    ),
  },
});
