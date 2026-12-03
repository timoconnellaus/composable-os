import { Tabs, TabsContent, TabsList, TabsTrigger } from "@composable-os/ui/components/tabs";
import { CalendarIcon, CreditCardIcon, DumbbellIcon, FileTextIcon, UserIcon } from "lucide-react";
import { definePart } from "../../src/define.ts";

const FIVE = ["Overview", "Bookings", "Payments", "Notes", "Documents"];
const EIGHT = [...FIVE, "Training history", "Messages", "Emergency contacts"];

function Strip({
  names,
  variant,
  orientation,
}: {
  names: string[];
  variant?: "default" | "line";
  orientation?: "horizontal" | "vertical";
}) {
  return (
    <Tabs defaultValue={names[1]} orientation={orientation}>
      <TabsList variant={variant}>
        {names.map((n) => (
          <TabsTrigger key={n} value={n}>
            {n}
          </TabsTrigger>
        ))}
      </TabsList>
      {names.map((n) => (
        <TabsContent key={n} value={n} className="p-2 text-sm text-muted-foreground">
          {n} for Jordan Ellis.
        </TabsContent>
      ))}
    </Tabs>
  );
}

export default definePart({
  name: "Tabs",
  source: "packages/ui/src/components/tabs.tsx",
  category: "Navigation",
  scenarios: {
    "2 tabs": () => (
      <div className="p-4">
        <Strip names={["Upcoming", "Past"]} />
      </div>
    ),
    "5 tabs": {
      note: "overflows at 390",
      render: () => (
        <div className="p-4">
          <Strip names={FIVE} />
        </div>
      ),
    },
    "8 tabs": () => (
      <div className="p-4">
        <Strip names={EIGHT} />
      </div>
    ),
    "Line variant, 5 tabs": () => (
      <div className="p-4">
        <Strip names={FIVE} variant="line" />
      </div>
    ),
    "With icons and a disabled tab": () => (
      <div className="p-4">
        <Tabs defaultValue="profile">
          <TabsList>
            <TabsTrigger value="profile">
              <UserIcon /> Profile
            </TabsTrigger>
            <TabsTrigger value="bookings">
              <CalendarIcon /> Bookings
            </TabsTrigger>
            <TabsTrigger value="training">
              <DumbbellIcon /> Training
            </TabsTrigger>
            <TabsTrigger value="billing" disabled>
              <CreditCardIcon /> Billing
            </TabsTrigger>
          </TabsList>
          <TabsContent value="profile" className="p-2 text-sm">
            Jordan Ellis, member since January 2025.
          </TabsContent>
        </Tabs>
      </div>
    ),
    Vertical: () => (
      <div className="p-4">
        <Tabs defaultValue="general" orientation="vertical">
          <TabsList>
            <TabsTrigger value="general">General</TabsTrigger>
            <TabsTrigger value="classes">Classes and timetable</TabsTrigger>
            <TabsTrigger value="payments">Payments</TabsTrigger>
            <TabsTrigger value="docs">
              <FileTextIcon /> Waivers
            </TabsTrigger>
          </TabsList>
          <TabsContent value="general" className="p-2 text-sm">
            The gym's name, address and opening hours.
          </TabsContent>
        </Tabs>
      </div>
    ),
    "Long tab names": () => (
      <div className="p-4">
        <Strip
          names={["Members who booked this week", "Members on the waitlist", "Cancelled bookings"]}
        />
      </div>
    ),
  },
});
