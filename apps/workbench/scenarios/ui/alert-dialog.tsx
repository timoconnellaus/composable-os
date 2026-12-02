import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@composable-os/ui/components/alert-dialog";
import { Loader2Icon, Trash2Icon } from "lucide-react";
import { definePart } from "../../src/define.ts";

const LONG = Array.from(
  { length: 8 },
  (_, i) =>
    `Booking ${i + 1}: the member is told by email that the class was cancelled, their credit is returned to their pack, and anyone on the waitlist is told the class won't run.`,
).join(" ");

export default definePart({
  name: "AlertDialog",
  source: "packages/ui/src/components/alert-dialog.tsx",
  category: "Overlays",
  scenarios: {
    "Confirm, short": {
      height: 600,
      render: () => (
        <AlertDialog open>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Cancel this booking?</AlertDialogTitle>
              <AlertDialogDescription>
                Sam Lee will get their class credit back.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep booking</AlertDialogCancel>
              <AlertDialogAction>Cancel booking</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ),
    },
    Destructive: {
      height: 600,
      render: () => (
        <AlertDialog open>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogMedia>
                <Trash2Icon />
              </AlertDialogMedia>
              <AlertDialogTitle>Delete the member Jordan Price?</AlertDialogTitle>
              <AlertDialogDescription>
                Their bookings, payments and notes are deleted too. This can't be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction variant="destructive">Delete member</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ),
    },
    "Busy action": {
      height: 600,
      note: "the action has no busy state of its own; this is what a screen does by hand",
      render: () => (
        <AlertDialog open>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Cancel Tuesday's 6am class?</AlertDialogTitle>
              <AlertDialogDescription>
                14 members are booked. Each is told by email.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled>Keep class</AlertDialogCancel>
              <AlertDialogAction variant="destructive" disabled>
                <Loader2Icon className="animate-spin" /> Cancelling…
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ),
    },
    "Small size": {
      height: 600,
      render: () => (
        <AlertDialog open>
          <AlertDialogContent size="sm">
            <AlertDialogHeader>
              <AlertDialogTitle>Discard your changes?</AlertDialogTitle>
              <AlertDialogDescription>The class notes you typed are lost.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep editing</AlertDialogCancel>
              <AlertDialogAction variant="destructive">Discard</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ),
    },
    "Long description": {
      height: 700,
      note: "does it scroll, or run off a phone screen?",
      render: () => (
        <AlertDialog open>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                Cancel every class on the Easter long weekend, including the ones members have
                already paid for?
              </AlertDialogTitle>
              <AlertDialogDescription>{LONG}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep the classes running</AlertDialogCancel>
              <AlertDialogAction variant="destructive">
                Cancel 23 classes and tell 187 members
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ),
    },
  },
});
