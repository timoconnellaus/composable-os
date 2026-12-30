// The program builder, drawn a part at a time (design/tools/walk.mjs --page program-builder/main.tsx).
import { Button } from "@composable-os/ui/components/button";
import { Sheet, SheetContent, SheetTitle } from "@composable-os/ui/components/sheet";
import { Toaster, toast } from "@composable-os/ui/components/sonner";
import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { type Chrome, ChromeShell } from "../../../parts/shell/chrome.tsx";
import "../../../frames/frames.css";
import "./phone.css";
import { wearWords } from "../../../src/words.ts";
import { inOrder } from "./blocks.ts";
import { daysName, spread, withoutDays } from "./class-days.ts";
import { ClassPages, useClasses } from "./class-pages.tsx";
import { eachWeek, withDaysKept } from "./class-plan.ts";
import {
  BesideContext,
  ForAnyoneContext,
  type History,
  type LevelRef,
  type Person,
  PersonContext,
  WeightUnitContext,
} from "./context.ts";
import { type DayNames, DayNamesContext } from "./day-names.ts";
import { LIBRARY, LibraryContext, type LibraryItem } from "./library.ts";
import { LibraryPage } from "./library-page.tsx";
import { EXERCISES, type ProgramExercise } from "./model.ts";
import type { Phase, PhaseLabel } from "./phases.ts";
import { Program } from "./program.tsx";
import { LABELS, phasesFrom, SAMPLES, WORKOUTS } from "./samples.ts";
import { SaveDialog } from "./save-dialog.tsx";
import { contentOf, type Kind } from "./shelf.ts";
import { Shortcuts } from "./shortcuts.tsx";
import { single, superset } from "./supersets.ts";
import { ThingPage } from "./thing-page.tsx";
import { useLibrary } from "./use-library.ts";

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
  tabs: null,
};

const ACROSS = {
  acrossLabel: "Across the business",
  across: [
    { label: "People", icon: "users", current: false },
    { label: "Payments", icon: "credit-card", current: false },
    { label: "Reports", icon: "chart-column", current: false },
    { label: "Settings", icon: "settings", current: false },
  ],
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

const ANY_DAY: DayNames = {
  days: [0, 1, 2, 3, 4, 5, 6],
  nameOf: ({ days }) => (days?.length ? daysName(days, [0, 1, 2, 3, 4, 5, 6]) : "Choose days"),
};

type View = "programs" | "classes" | "library";
const MENU: { view: View; label: string; icon: string }[] = [
  { view: "programs", label: "Programs", icon: "clipboard-list" },
  { view: "classes", label: "Class plan", icon: "calendar" },
  { view: "library", label: "Library", icon: "library" },
];
const MAIN = "min-h-0 min-w-0 flex-1 overflow-auto p-8 phone:scroll-pt-14 phone:p-4";

function Page() {
  const [view, setView] = useState<View>("programs");
  const [kind, setKind] = useState<Kind>("exercise");
  const [menu, setMenu] = useState(false);
  const shelf = useLibrary();
  const { things, open, library, saved, onCreate, onSave } = shelf;
  const [phases, setPhases] = useState(START);
  /** A person does the next workout, until somebody chooses days. */
  const [turns, setTurns] = useState(true);
  const [labels, setLabels] = useState(LABELS);
  const onLabel = (label: PhaseLabel) => setLabels((all) => [...all, label]);
  /** The program being saved. */
  const [saving, setSaving] = useState<Phase[]>();
  const saveAction = (its: Phase[]) => ({
    label: "Save to library",
    // Once the menu has gone, so the two don't fight over the keys.
    onSelect: () => setTimeout(() => setSaving(its)),
  });
  const classes = useClasses(innerWidth < 768);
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
  const rows = MENU.map(({ view: to, ...row }) => ({
    ...row,
    current: view === to,
    onPick: () => {
      setMenu(false);
      if (to === "library") shelf.onBack();
      if (to === "classes") classes.setAt(undefined);
      setView(to);
    },
  }));
  const phone = size.width < 768;
  // What clinicians wrote is about Sam, so only Sam's program has it.
  const forSam = library.map((x) => ({ ...x, ...notesFor(x) }));
  return (
    <WeightUnitContext value={unit}>
      <div
        className="overflow-hidden [&_[data-slot=sidebar-wrapper]]:min-h-0"
        style={{ height: size.height }}
      >
        <ChromeShell
          chrome={{
            ...chrome,
            sidebar: { ...ACROSS, menu: rows },
            width: size.width,
            height: size.height,
            ...(phone ? { onMenu: () => setMenu(true) } : {}),
          }}
        >
          <div className={view === "programs" ? "flex min-h-0 flex-1" : "hidden"}>
            <main className={MAIN}>
              <PersonContext value={{ person, onCurrent }}>
                <LibraryContext value={{ library: forSam, onCreate, saved, onSave }}>
                  <DayNamesContext value={turns ? undefined : ANY_DAY}>
                    <Program
                      title="Program for Sam"
                      actions={[saveAction(phases)]}
                      {...{ turns, phases, labels, onLabel }}
                      onTurns={(to) => {
                        setTurns(to);
                        setPhases((now) => eachWeek(now, to ? withoutDays : spread));
                      }}
                      onPhases={(change) =>
                        setPhases((now) =>
                          turns ? change(now) : withDaysKept(now, change(now), []),
                        )
                      }
                    />
                  </DayNamesContext>
                </LibraryContext>
              </PersonContext>
            </main>
            {/* Where the library opens. */}
            <div id="beside" className="contents" />
          </div>
          <LibraryContext value={{ library, onCreate, saved, onSave }}>
            {view === "classes" ? (
              <ForAnyoneContext value>
                <BesideContext value="beside-class">
                  <div className="flex min-h-0 flex-1">
                    <main key={JSON.stringify(classes.at ?? "")} className={MAIN}>
                      <ClassPages
                        {...{ phone, things, labels, onLabel, saveAction }}
                        state={classes}
                      />
                    </main>
                    <div id="beside-class" className="contents" />
                  </div>
                </BesideContext>
              </ForAnyoneContext>
            ) : null}
            {view === "library" && !open ? (
              <main className={MAIN}>
                <LibraryPage
                  {...{ things, kind, labels }}
                  removed={shelf.removed}
                  onKind={setKind}
                  actionsFor={shelf.actionsFor}
                  onOpen={shelf.onOpen}
                  onNew={() => shelf.onNew(kind)}
                  onBringBack={shelf.onBringBack}
                />
              </main>
            ) : null}
            {view === "library" && open ? (
              <ForAnyoneContext value>
                <BesideContext value="beside-library">
                  <div className="flex min-h-0 flex-1">
                    <main key={open.id} className={MAIN}>
                      <ThingPage
                        thing={open}
                        taken={things
                          .filter((t) => t.kind === open.kind && t !== open)
                          .map((t) => contentOf(t).name)}
                        actions={shelf.actionsFor(open)}
                        {...{ labels, onLabel }}
                        onBack={shelf.onBack}
                        onChange={(change) => shelf.onChange(open.id, change)}
                        onPublish={(programs) => shelf.publish(open, programs)}
                      />
                    </main>
                    <div id="beside-library" className="contents" />
                  </div>
                </BesideContext>
              </ForAnyoneContext>
            ) : null}
          </LibraryContext>
        </ChromeShell>
      </div>
      <Sheet open={menu} onOpenChange={setMenu}>
        <SheetContent side="left" aria-describedby={undefined} className="gap-1 p-3">
          <SheetTitle className="px-3 py-2">Menu</SheetTitle>
          {rows.map(({ label, current, onPick }) => (
            <Button
              key={label}
              variant={current ? "secondary" : "ghost"}
              aria-current={current ? "page" : undefined}
              className="h-12 justify-start text-base"
              onClick={onPick}
            >
              {label}
            </Button>
          ))}
        </SheetContent>
      </Sheet>
      {saving ? (
        <SaveDialog
          what="program"
          start=""
          taken={things.filter((t) => t.kind === "program").map((t) => contentOf(t).name)}
          onClose={() => setSaving(undefined)}
          onSave={(name) => {
            shelf.onSaveProgram(name, saving);
            setSaving(undefined);
            toast("Saved to library");
          }}
        />
      ) : null}
      <Shortcuts />
      <Toaster position={phone ? "top-center" : "bottom-left"} closeButton />
    </WeightUnitContext>
  );
}

const notesFor = ({ name, progression }: LibraryItem) => {
  const { clinicianNotes } = (!progression && LIBRARY.find((x) => x.name === name)) || {};
  return clinicianNotes ? { clinicianNotes } : {};
};

const root = document.getElementById("root");
if (root)
  createRoot(root).render(
    <StrictMode>
      <Page />
    </StrictMode>,
  );
