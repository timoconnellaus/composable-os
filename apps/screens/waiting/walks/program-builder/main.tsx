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
import { type Person, PersonContext } from "./person.tsx";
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

const SAM: Person = {
  name: "Sam",
  progressions: {
    "Front lever": {
      current: { key: "Front lever 3", name: "One leg" },
      done: {
        "Front lever 1": "3 × 0:20, 3 Nov",
        "Front lever 2": "3 × 0:12, 24 Nov",
        "Front lever 3": "3 × 0:11, 21 Dec",
      },
    },
  },
};

function Page() {
  const [size, setSize] = useState({ width: innerWidth, height: innerHeight });
  const [groups, setGroups] = useState(START);
  const [person, setPerson] = useState(SAM);
  const onCurrent = (progression: string, current?: { key: string; name: string }) =>
    setPerson((all) => ({
      ...all,
      progressions: {
        ...all.progressions,
        [progression]: { done: all.progressions[progression]?.done ?? {}, current },
      },
    }));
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
            <h1 className="mx-auto mb-4 max-w-2xl text-xl font-semibold">Program for Sam</h1>
            <PersonContext value={{ person, onCurrent }}>
              <ExerciseList groups={groups} onGroups={setGroups} />
            </PersonContext>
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
