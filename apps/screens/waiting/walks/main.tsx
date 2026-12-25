// The page of a click-through (design/tools/walk.mjs): the screen in the staff shell, at the
// window's own size, in the Gym brand.
import { Toaster, toast } from "@composable-os/ui/components/sonner";
import { ToggleGroup, ToggleGroupItem } from "@composable-os/ui/components/toggle-group";
import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { type Chrome, ChromeShell } from "../../parts/shell/chrome.tsx";
import "../../frames/frames.css";
import { wearWords } from "../../src/words.ts";
import { GYMS } from "./model.ts";
import { SetUpAClass } from "./set-up-a-class.tsx";

document.documentElement.dataset.brand = "Gym";
document.documentElement.dataset.theme = "Light";
wearWords(true);

const BAR = 52;

const chrome: Omit<Chrome, "width" | "height" | "businessName"> = {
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
  const [key, setKey] = useState("own");
  const shown = GYMS.find((g) => g.key === key) ?? GYMS[0];
  if (!shown) return null;
  return (
    <>
      {/* Not part of the design: which gym to try it as. */}
      <div
        className="flex items-center gap-3 overflow-x-auto border-b bg-muted px-4"
        style={{ height: BAR }}
      >
        <span className="shrink-0 text-sm text-muted-foreground max-md:hidden">Try it as</span>
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          className="bg-background"
          value={key}
          onValueChange={(v) => {
            if (!v) return;
            toast.dismiss();
            setKey(v);
          }}
        >
          {GYMS.map((g) => (
            <ToggleGroupItem key={g.key} value={g.key}>
              {g.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      {/* The shell is at least the window's height: cut to what the bar above leaves. */}
      <div
        className="overflow-hidden [&_[data-slot=sidebar-wrapper]]:min-h-0"
        style={{ height: size.height - BAR }}
      >
        <ChromeShell
          chrome={{
            ...chrome,
            businessName: shown.business,
            width: size.width,
            height: size.height - BAR,
          }}
        >
          <div className="min-h-0 flex-1 overflow-auto">
            <SetUpAClass key={shown.key} start={shown.gym} />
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
