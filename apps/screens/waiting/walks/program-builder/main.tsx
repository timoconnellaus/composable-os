// The program builder, drawn a part at a time (design/tools/walk.mjs --page program-builder/main.tsx).
import { Toaster } from "@composable-os/ui/components/sonner";
import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { type Chrome, ChromeShell } from "../../../parts/shell/chrome.tsx";
import "../../../frames/frames.css";
import "./phone.css";
import { wearWords } from "../../../src/words.ts";
import { inOrder } from "./blocks.ts";
import {
  type History,
  type LevelRef,
  type Person,
  PersonContext,
  WeightUnitContext,
} from "./context.ts";
import { LIBRARY, LibraryContext } from "./library.ts";
import { EXERCISES, type ProgramExercise } from "./model.ts";
import { Program } from "./program.tsx";
import { LABELS, phasesFrom, SAMPLES, WORKOUTS } from "./samples.ts";
import type { Saved } from "./saved.ts";
import { SAVED } from "./saved-samples.ts";
import { Shortcuts } from "./shortcuts.tsx";
import { single, superset } from "./supersets.ts";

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

const [squat, press, row, deadlift, ...skills] = EXERCISES as [
  ProgramExercise,
  ProgramExercise,
  ProgramExercise,
  ProgramExercise,
  ...ProgramExercise[],
];
const WEEK = inOrder({
  workouts: WORKOUTS,
  blocks: [
    { id: "strength", workout: "1", name: "Strength", note: "Take your time between sets." },
    { id: "skills", workout: "1", name: "Skills" },
    ...SAMPLES.map((s) => s.block),
  ],
  groups: [
    single(squat, "strength"),
    { ...superset([press, row]), block: "strength" },
    single(deadlift, "strength"),
    ...skills.map((x) => single(x, "skills")),
    ...SAMPLES.flatMap((s) => s.exercises.map((x) => single(x, s.block.id))),
  ],
});

const START = phasesFrom(WEEK);

type Done = [on: string, amounts: string, weight?: string];
/** Made-up times, oldest first: ["2026-12-21", "8 8 6", "57.5"]. */
const did = (type: "time" | "weight-reps", first: Done, ...others: Done[]): History => {
  const session = ([on, amounts, weight = ""]: Done) => ({
    on,
    sets: amounts.split(" ").map((n) => (type === "time" ? { time: n } : { reps: n, weight })),
  });
  return { type, sessions: [session(first), ...others.map(session)] };
};

// Made up. No Romanian deadlift and no handstand shrugs yet.
const SAM: Person = {
  name: "Sam",
  history: {
    "Back squat": did(
      "weight-reps",
      ["2026-08-31", "8 8 8", "42.5"],
      ["2026-09-07", "8 8 8", "45"],
      ["2026-09-21", "8 8 7", "47.5"],
      ["2026-09-28", "8 8 8", "47.5"],
      ["2026-10-12", "8 8 8", "50"],
      ["2026-10-19", "8 7 7", "52.5"],
      ["2026-11-02", "5 5 5", "62.5"],
      ["2026-11-23", "8 8 8", "52.5"],
      ["2026-12-07", "8 8 8", "55"],
      ["2026-12-14", "8 8 7", "55"],
      ["2026-12-21", "8 8 6", "57.5"],
    ),
    "Overhead press": did(
      "weight-reps",
      ["2026-10-03", "8 8 8", "22.5"],
      ["2026-10-24", "8 8 7", "25"],
      ["2026-11-09", "5 5 4", "30"],
      ["2026-12-05", "8 8 8", "25"],
      ["2026-12-19", "8 8 6", "27.5"],
      ["2026-12-26", "8 8 8", "27.5"],
    ),
    "Seated row": did(
      "weight-reps",
      ["2026-08-06", "10 10 10", "37.5"],
      ["2026-08-20", "8 8 8", "45"],
      ["2026-09-10", "10 10 9", "40"],
    ),
    "Chest to wall hold": did(
      "time",
      ["2026-11-24", "0:25 0:20 0:20"],
      ["2026-12-14", "0:35 0:30 0:25"],
      ["2026-12-21", "0:35 0:35 0:35"],
    ),
    "Front lever 1": did(
      "time",
      ["2026-09-14", "0:10 0:10 0:08"],
      ["2026-10-05", "0:15 0:15 0:12"],
      ["2026-10-19", "0:25 0:20 0:20"],
      ["2026-11-03", "0:20 0:20 0:20"],
    ),
    "Front lever 2": did(
      "time",
      ["2026-10-26", "0:08 0:08 0:06"],
      ["2026-11-17", "0:15 0:12 0:10"],
      ["2026-11-24", "0:12 0:12 0:12"],
    ),
    "Front lever 3": did(
      "time",
      ["2026-12-07", "0:08 0:06 0:06"],
      ["2026-12-14", "0:12 0:10 0:08"],
      ["2026-12-21", "0:11 0:11 0:09"],
    ),
  },
  currentLevels: {
    "Front lever": { key: "Front lever 3", name: "One leg" },
    Handstand: { key: "Handstand 1", name: "Chest to wall" },
  },
};

function Page() {
  const [library, setLibrary] = useState(LIBRARY);
  const [saved, setSaved] = useState<Saved[]>(SAVED);
  const [size, setSize] = useState({ width: innerWidth, height: innerHeight });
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
          <div className="flex min-h-0 flex-1">
            <main className="min-h-0 min-w-0 flex-1 overflow-auto p-8 phone:scroll-pt-14 phone:p-4">
              <PersonContext value={{ person, onCurrent }}>
                <LibraryContext
                  value={{
                    library,
                    onCreate: (item) => setLibrary((all) => [...all, item]),
                    saved,
                    onSave: (one) => setSaved((all) => [...all, one]),
                  }}
                >
                  <Program title="Program for Sam" start={START} gymLabels={LABELS} />
                </LibraryContext>
              </PersonContext>
            </main>
            {/* Where the library opens. */}
            <div id="beside" className="contents" />
          </div>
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
