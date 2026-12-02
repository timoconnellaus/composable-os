import { Alert, AlertDescription, AlertTitle } from "@composable-os/ui/components/alert";
import { Button } from "@composable-os/ui/components/button";
import { CircleAlertIcon, InfoIcon, TriangleAlertIcon } from "lucide-react";
import { definePart } from "../../src/define.ts";

export default definePart({
  name: "Alert",
  source: "packages/ui/src/components/alert.tsx",
  category: "Actions and status",
  scenarios: {
    "Each variant": () => (
      <div className="flex flex-col gap-3 p-4">
        <Alert>
          <InfoIcon />
          <AlertTitle>Bookings open on Friday</AlertTitle>
          <AlertDescription>Members can book next week's classes from 9am Friday.</AlertDescription>
        </Alert>
        <Alert variant="warning">
          <TriangleAlertIcon />
          <AlertTitle>Three members have expired cards</AlertTitle>
          <AlertDescription>
            Their next payment will fail unless they update their card.
          </AlertDescription>
        </Alert>
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>Couldn't take payment</AlertTitle>
          <AlertDescription>The card ending 4242 was declined by the bank.</AlertDescription>
        </Alert>
      </div>
    ),
    "No icon": () => (
      <div className="flex flex-col gap-3 p-4">
        <Alert>
          <AlertTitle>The timetable changes on 1 April</AlertTitle>
          <AlertDescription>Saturday open gym moves to 8am.</AlertDescription>
        </Alert>
        <Alert variant="warning">
          <AlertTitle>This class is full</AlertTitle>
        </Alert>
      </div>
    ),
    "Description only": () => (
      <div className="p-4">
        <Alert>
          <InfoIcon />
          <AlertDescription>
            Changes to the timetable are sent to members who booked.
          </AlertDescription>
        </Alert>
      </div>
    ),
    "Long title": {
      note: "is the title cut to one line?",
      render: () => (
        <div className="flex flex-col gap-3 p-4">
          <Alert variant="warning">
            <TriangleAlertIcon />
            <AlertTitle>
              Twelve members on the Unlimited plan haven't been charged this month because their
              payment method needs to be confirmed again
            </AlertTitle>
            <AlertDescription>
              Ask them to sign in and confirm their card, or take the payment at the front desk the
              next time they come in for a class.
            </AlertDescription>
          </Alert>
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertTitle>
              Couldn't send the booking confirmation to
              alexandra.montgomery-whitfield@example-fitness-studio.com.au
            </AlertTitle>
          </Alert>
        </div>
      ),
    },
    "Actions inside": () => (
      <div className="flex flex-col gap-3 p-4">
        <Alert variant="warning">
          <TriangleAlertIcon />
          <AlertTitle>Your Stripe account needs more details</AlertTitle>
          <AlertDescription>
            <p>Payouts are paused until you add your business address.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button size="sm">Add details</Button>
              <Button size="sm" variant="outline">
                Remind me tomorrow
              </Button>
            </div>
          </AlertDescription>
        </Alert>
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>Couldn't load bookings</AlertTitle>
          <AlertDescription>
            <p>
              Something went wrong on our side.{" "}
              <Button variant="link" size="inline">
                Try again
              </Button>
            </p>
          </AlertDescription>
        </Alert>
      </div>
    ),
  },
});
