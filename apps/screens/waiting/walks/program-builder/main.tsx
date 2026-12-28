// The program builder, drawn a part at a time (design/tools/walk.mjs --page program-builder/main.tsx).
import { Toaster } from "@composable-os/ui/components/sonner";
import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { type Chrome, ChromeShell } from "../../../parts/shell/chrome.tsx";
import "../../../frames/frames.css";
import { wearWords } from "../../../src/words.ts";
import {
  type History,
  type LevelRef,
  type Person,
  PersonContext,
  WeightUnitContext,
} from "./context.ts";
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

const times = (all: string[], on: string, best: string, bestOn: string): History => ({
  type: "time",
  on,
  sets: all.map((time) => ({ time })),
  best: { time: best, on: bestOn },
});
const lifts = (
  weight: string,
  reps: string[],
  on: string,
  best: { weight: string; reps: string; on: string },
): History => ({ type: "weight-reps", on, sets: reps.map((r) => ({ weight, reps: r })), best });

// Made up. No Romanian deadlift and no handstand yet.
const SAM: Person = {
  name: "Sam",
  history: {
    "Back squat": lifts("57.5", ["8", "8", "6"], "2026-12-21", {
      weight: "70",
      reps: "5",
      on: "2026-11-02",
    }),
    "Overhead press": lifts("27.5", ["8", "8", "8"], "2026-12-26", {
      weight: "32.5",
      reps: "5",
      on: "2026-11-09",
    }),
    "Seated row": lifts("40", ["10", "10", "9"], "2026-09-10", {
      weight: "45",
      reps: "8",
      on: "2026-08-20",
    }),
    "Front lever 1": times(["0:20", "0:20", "0:20"], "2026-11-03", "0:25", "2026-11-03"),
    "Front lever 2": times(["0:12", "0:12", "0:12"], "2026-11-24", "0:15", "2026-11-17"),
    "Front lever 3": times(["0:11", "0:11", "0:09"], "2026-12-21", "0:12", "2026-12-14"),
  },
  currentLevels: { "Front lever": { key: "Front lever 3", name: "One leg" } },
};

function Page() {
  const [size, setSize] = useState({ width: innerWidth, height: innerHeight });
  const [groups, setGroups] = useState(START);
  const [person, setPerson] = useState(SAM);
  const onCurrent = (progression: string, level?: LevelRef) =>
    setPerson((all) => {
      const { [progression]: _, ...others } = all.currentLevels;
      return { ...all, currentLevels: level ? { ...others, [progression]: level } : others };
    });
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
