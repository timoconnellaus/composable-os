// The page of the program mock-up (design/tools/walk.mjs --page program/main.tsx): the plan in the
// staff shell, and a class's program over the whole window.
import { Toaster } from "@composable-os/ui/components/sonner";
import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { type Chrome, ChromeShell } from "../../../parts/shell/chrome.tsx";
import "../../../frames/frames.css";
import { wearWords } from "../../../src/words.ts";
import { Programs } from "./programs.tsx";

document.documentElement.dataset.brand = "Gym";
document.documentElement.dataset.theme = "Light";
wearWords(true);

const chrome: Omit<Chrome, "width" | "height"> = {
  businessName: "Northside Movement",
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
  const [full, setFull] = useState(false);
  useEffect(() => {
    const on = () => setSize({ width: innerWidth, height: innerHeight });
    addEventListener("resize", on);
    return () => removeEventListener("resize", on);
  }, []);
  return (
    <>
      <div
        data-full={full || undefined}
        className="overflow-hidden [&_[data-slot=sidebar-wrapper]]:min-h-0"
        style={{ height: size.height }}
      >
        <ChromeShell chrome={{ ...chrome, width: size.width, height: size.height }}>
          {/* The builder takes the whole window: over the shell, not in its page. */}
          <div
            className={full ? "fixed inset-0 z-40 bg-background" : "min-h-0 flex-1 overflow-auto"}
          >
            <Programs onFull={setFull} />
          </div>
        </ChromeShell>
      </div>
      <Toaster position={size.width < 768 ? "top-center" : "bottom-left"} closeButton />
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
