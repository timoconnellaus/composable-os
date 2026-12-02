import { Toaster } from "@composable-os/ui/components/sonner";
import { useEffect } from "react";
import { toast } from "sonner";
import { definePart } from "../../src/define.ts";

// Draws the Toaster and fires the scenario's toasts once it is mounted; they stay up.
function Toasts({ fire }: { fire: () => void }) {
  useEffect(() => {
    const id = setTimeout(fire, 0);
    return () => {
      clearTimeout(id);
      toast.dismiss();
    };
  }, [fire]);
  const dark =
    typeof document !== "undefined" && document.documentElement.classList.contains("dark");
  return (
    <Toaster
      theme={dark ? "dark" : "light"}
      expand
      visibleToasts={6}
      duration={Number.POSITIVE_INFINITY}
    />
  );
}

const eachType = () => {
  toast("Class moved to 6:30pm");
  toast.success("Booking confirmed for Sam Lee");
  toast.info("Bookings open on Friday at 9am");
  toast.warning("Only two places left in Mobility");
  toast.error("Couldn't take payment: card declined");
  toast.loading("Sending the renewal reminders…");
};

const longMessage = () => {
  toast.error("Couldn't send the booking confirmation", {
    description:
      "The email to alexandra.montgomery-whitfield@example-fitness-studio.com.au bounced because the mailbox is full. We'll try again in an hour, or you can call her on the number in her profile.",
  });
};

const withAction = () => {
  toast("Booking cancelled", {
    description: "Jordan Price, Strength, Tuesday 6:00am",
    action: { label: "Undo", onClick: () => {} },
  });
  toast("Member archived", {
    action: { label: "Undo", onClick: () => {} },
    cancel: { label: "Dismiss", onClick: () => {} },
  });
};

export default definePart({
  name: "Toaster (sonner)",
  source: "packages/ui/src/components/sonner.tsx",
  category: "Actions and status",
  scenarios: {
    "Each type": { height: 500, render: () => <Toasts fire={eachType} /> },
    "Long message": { height: 400, render: () => <Toasts fire={longMessage} /> },
    "With an action": { height: 400, render: () => <Toasts fire={withAction} /> },
  },
});
