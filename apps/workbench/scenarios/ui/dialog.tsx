import { Button } from "@composable-os/ui/components/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@composable-os/ui/components/dialog";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { Textarea } from "@composable-os/ui/components/textarea";
import { definePart } from "../../src/define.ts";

const FIELDS = [
  ["first-name", "First name", "Alexandra"],
  ["last-name", "Last name", "Montgomery"],
  ["email", "Email", "alex@example.com"],
  ["phone", "Phone", "0412 345 678"],
  ["emergency", "Emergency contact", "Chris Montgomery"],
  ["emergency-phone", "Emergency contact's phone", "0498 765 432"],
  ["plan", "Membership", "Unlimited, monthly"],
  ["start", "Starts on", "Monday 9 March"],
] as const;

export default definePart({
  name: "Dialog",
  source: "packages/ui/src/components/dialog.tsx",
  category: "Overlays",
  scenarios: {
    "Short form": {
      height: 600,
      render: () => (
        <Dialog open>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Rename class type</DialogTitle>
              <DialogDescription>Members see the new name on the timetable.</DialogDescription>
            </DialogHeader>
            <Field>
              <FieldLabel htmlFor="class-name">Name</FieldLabel>
              <Input id="class-name" defaultValue="Strength and conditioning" />
            </Field>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="outline">Cancel</Button>
              </DialogClose>
              <Button>Save</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ),
    },
    "Long form": {
      height: 700,
      note: "does it scroll on a phone, or run off the screen?",
      render: () => (
        <Dialog open>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add a member</DialogTitle>
              <DialogDescription>
                They get an email inviting them to set a password.
              </DialogDescription>
            </DialogHeader>
            <FieldGroup>
              {FIELDS.map(([id, label, value]) => (
                <Field key={id}>
                  <FieldLabel htmlFor={id}>{label}</FieldLabel>
                  <Input id={id} defaultValue={value} />
                </Field>
              ))}
              <Field>
                <FieldLabel htmlFor="notes">Notes</FieldLabel>
                <Textarea
                  id="notes"
                  defaultValue="Recovering from a shoulder injury; no overhead pressing for now."
                />
                <FieldDescription>Only staff see notes.</FieldDescription>
              </Field>
            </FieldGroup>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="outline">Cancel</Button>
              </DialogClose>
              <Button>Add member</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ),
    },
    "No close button": {
      height: 600,
      render: () => (
        <Dialog open>
          <DialogContent showCloseButton={false}>
            <DialogHeader>
              <DialogTitle>Choose a plan to continue</DialogTitle>
              <DialogDescription>
                Your trial ended on Sunday. Pick a membership to keep booking.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline">See plans</Button>
              <Button>Choose Unlimited</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ),
    },
    "Close in the footer": {
      height: 600,
      render: () => (
        <Dialog open>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Booking details</DialogTitle>
              <DialogDescription>Mobility, Wednesday 4 March, 6:00pm with Priya.</DialogDescription>
            </DialogHeader>
            <DialogFooter showCloseButton />
          </DialogContent>
        </Dialog>
      ),
    },
    "Long title": {
      height: 600,
      render: () => (
        <Dialog open>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                Move every booking from Saturday's Olympic lifting workshop with Coach Bartholomew
                to the rescheduled session
              </DialogTitle>
              <DialogDescription>
                Members who can't make the new time are refunded.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="outline">Cancel</Button>
              </DialogClose>
              <Button>Move 18 bookings</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ),
    },
  },
});
