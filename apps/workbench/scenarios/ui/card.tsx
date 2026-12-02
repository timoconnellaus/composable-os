import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@composable-os/ui/components/card";
import { definePart } from "../../src/define.ts";

export default definePart({
  name: "Card",
  source: "packages/ui/src/components/card.tsx",
  category: "Layout and data",
  scenarios: {
    "Title and content": () => (
      <div className="p-4">
        <Card>
          <CardHeader>
            <CardTitle>Today's classes</CardTitle>
            <CardDescription>Monday 2 March</CardDescription>
          </CardHeader>
          <CardContent className="text-sm">6 classes, 74 bookings, 9 on waitlists.</CardContent>
        </Card>
      </div>
    ),
    "With an action": () => (
      <div className="p-4">
        <Card>
          <CardHeader>
            <CardTitle>Membership</CardTitle>
            <CardDescription>Unlimited, monthly</CardDescription>
            <CardAction>
              <Button variant="outline" size="sm">
                Change plan
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent className="text-sm">Next payment of $189 on 1 April.</CardContent>
        </Card>
      </div>
    ),
    "Long title beside an action": {
      note: "does the title wrap, or push the action off?",
      render: () => (
        <div className="p-4">
          <Card>
            <CardHeader>
              <CardTitle>
                Strength and conditioning for beginners, with Coach Bartholomew, every Tuesday and
                Thursday morning
              </CardTitle>
              <CardDescription>16 places, 3 on the waitlist</CardDescription>
              <CardAction>
                <Badge variant="destructive">Full</Badge>
              </CardAction>
            </CardHeader>
            <CardContent className="text-sm">
              Bookings close an hour before the class starts.
            </CardContent>
          </Card>
        </div>
      ),
    },
    "Footer with three buttons": {
      note: "the footer doesn't wrap",
      render: () => (
        <div className="p-4">
          <Card>
            <CardHeader>
              <CardTitle>Jordan Price</CardTitle>
              <CardDescription>Payment of $189 failed on 1 March</CardDescription>
            </CardHeader>
            <CardContent className="text-sm">The bank declined the card ending 4242.</CardContent>
            <CardFooter className="gap-2">
              <Button variant="outline">Send a reminder</Button>
              <Button variant="outline">Pause membership</Button>
              <Button>Take payment now</Button>
            </CardFooter>
          </Card>
        </div>
      ),
    },
    "Many cards in a grid": () => (
      <div className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3">
        {["Strength", "Mobility", "Bodyweight", "Olympic lifting", "Open gym", "Kids"].map(
          (name, i) => (
            <Card key={name}>
              <CardHeader>
                <CardTitle>{name}</CardTitle>
                <CardDescription>{8 + i * 2} booked of 16</CardDescription>
              </CardHeader>
            </Card>
          ),
        )}
      </div>
    ),
  },
});
