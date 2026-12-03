import { Button } from "@composable-os/ui/components/button";
import { EmptyState } from "@composable-os/ui/components/empty-state";
import { CalendarIcon, InboxIcon } from "lucide-react";
import { definePart } from "../../src/define.ts";

export default definePart({
  name: "EmptyState",
  source: "packages/ui/src/components/empty-state.tsx",
  category: "Layout and data",
  scenarios: {
    "Title only": () => (
      <div className="p-4">
        <EmptyState title="No bookings yet" />
      </div>
    ),
    "With an icon": () => (
      <div className="p-4">
        <EmptyState
          icon={CalendarIcon}
          title="No classes this week"
          description="Classes you add to the timetable appear here."
        />
      </div>
    ),
    "With an action": () => (
      <div className="p-4">
        <EmptyState
          icon={CalendarIcon}
          title="No classes this week"
          description="Classes you add to the timetable appear here."
          action={<Button>Add a class</Button>}
        />
      </div>
    ),
    "Long description and two actions": () => (
      <div className="p-4">
        <EmptyState
          icon={InboxIcon}
          title="No members have booked a class through the website or the app since you opened bookings"
          description="Members book from the timetable on your website or in the app. Share the booking link in your newsletter, or add a member's booking yourself from the front desk when they call or walk in."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button>Copy the booking link</Button>
              <Button variant="outline">Add a booking</Button>
            </div>
          }
        />
      </div>
    ),
    "In a narrow panel": () => (
      <div className="w-64 p-4">
        <EmptyState
          icon={CalendarIcon}
          title="No upcoming bookings"
          action={<Button size="sm">Book a class</Button>}
        />
      </div>
    ),
  },
});
