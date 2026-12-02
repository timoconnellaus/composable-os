import { useEffect } from "react";
import { toast } from "sonner";
import { Toaster } from "../../../blocks/ui-sonner/sonner.tsx";

export const width = 480;

export default function Preview() {
  useEffect(() => {
    // One toast, by its id: React draws the preview twice in development.
    toast("Booking removed", {
      id: "removed",
      duration: Number.POSITIVE_INFINITY,
      action: { label: "Undo", onClick: () => {} },
    });
  }, []);
  return (
    <div className="h-32">
      <Toaster position="top-left" offset={{ top: 40, left: 40 }} />
    </div>
  );
}
