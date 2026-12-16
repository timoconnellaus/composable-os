// The page of a click-through (design/tools/walk.mjs): the screen in the staff shell, at the
// window's own size, in the Gym brand.
import { Toaster } from "@composable-os/ui/components/sonner";
import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { type Chrome, ChromeShell } from "../../parts/shell/chrome.tsx";
import "../../frames/frames.css";
import { SetUpAClass } from "./set-up-a-class.tsx";

document.documentElement.dataset.brand = "Gym";
document.documentElement.dataset.theme = "Light";

const chrome: Omit<Chrome, "width" | "height"> = {
  businessName: "Ghetto Movement",
  unread: "",
  userName: "Tess Walker",
  initials: "TW",
  search: "Search",
  slices: ["Today", "Classes", "Programs", "Members", "Team"].map((label) => ({
    label,
    current: label === "Classes",
    waiting: false,
  })),
  sidebar: {
    menu: [
      { label: "Timetable", icon: "calendar", current: true },
      { label: "Bookings to sort", icon: "ticket", current: false },
      { label: "Equipment", icon: "dumbbell", current: false },
      { label: "Class settings", icon: "settings", current: false },
    ],
    acrossLabel: "Across the business",
    across: [
      { label: "People", icon: "users", current: false },
      { label: "Payments", icon: "credit-card", current: false },
      { label: "Reports", icon: "chart-column", current: false },
      { label: "Settings", icon: "settings", current: false },
    ],
  },
  tabs: null,
};

function Page() {
  const [size, setSize] = useState({ width: innerWidth, height: innerHeight });
  useEffect(() => {
    const on = () => setSize({ width: innerWidth, height: innerHeight });
    addEventListener("resize", on);
    return () => removeEventListener("resize", on);
  }, []);
  return (
    <>
      <ChromeShell chrome={{ ...chrome, ...size }}>
        <div className="min-h-0 flex-1 overflow-auto">
          <SetUpAClass />
        </div>
      </ChromeShell>
      <Toaster position="bottom-left" closeButton />
    </>
  );
}

const root = document.getElementById("root");
if (root)
  createRoot(root).render(
    <StrictMode>
      <Page />
    </StrictMode>,
  );
