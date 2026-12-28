// The program builder, drawn a part at a time (design/tools/walk.mjs --page program-builder/main.tsx).
import { Toaster } from "@composable-os/ui/components/sonner";
import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { type Chrome, ChromeShell } from "../../../parts/shell/chrome.tsx";
import "../../../frames/frames.css";
import { wearWords } from "../../../src/words.ts";
import { WeightUnitContext } from "./exercise-card.tsx";
import { ExerciseList } from "./exercise-list.tsx";
import { EXERCISES, type ProgramExercise } from "./model.ts";
import { Shortcuts } from "./shortcuts.tsx";
import { startWith, superset } from "./supersets.ts";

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
    current: label === "Programs",
    waiting: false,
  })),
  sidebar: {
    menu: [
      { label: "Programs", icon: "clipboard-list", current: true },
      { label: "Exercises", icon: "dumbbell", current: false },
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

// A gym in pounds, to look at: add ?weight=lb.
const unit = new URLSearchParams(location.search).get("weight") === "lb" ? "lb" : "kg";

const [squat, press, row, ...others] = EXERCISES as [
  ProgramExercise,
  ProgramExercise,
  ProgramExercise,
  ...ProgramExercise[],
];
const START = startWith([squat, superset([press, row]), ...others]);

function Page() {
  const [size, setSize] = useState({ width: innerWidth, height: innerHeight });
  const [groups, setGroups] = useState(START);
  useEffect(() => {
    const on = () => setSize({ width: innerWidth, height: innerHeight });
    addEventListener("resize", on);
    return () => removeEventListener("resize", on);
  }, []);
  return (
    <WeightUnitContext value={unit}>
      <div
        className="overflow-hidden [&_[data-slot=sidebar-wrapper]]:min-h-0"
        style={{ height: size.height }}
      >
        <ChromeShell chrome={{ ...chrome, width: size.width, height: size.height }}>
          <main className="min-h-0 flex-1 overflow-auto p-8 phone:p-4">
            <ExerciseList groups={groups} onGroups={setGroups} />
          </main>
        </ChromeShell>
      </div>
      <Shortcuts />
      <Toaster position={size.width < 768 ? "top-center" : "bottom-left"} closeButton />
    </WeightUnitContext>
  );
}

const root = document.getElementById("root");
if (root)
  createRoot(root).render(
    <StrictMode>
      <Page />
    </StrictMode>,
  );
