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
import { ClassPages, useClasses } from "./class-pages.tsx";
import { BesideContext, ForAnyoneContext, WeightUnitContext } from "./context.ts";
import { LIBRARY, LibraryContext, type LibraryItem } from "./library.ts";
import { LibraryPage } from "./library-page.tsx";
import { PeoplePages, usePeople } from "./people-pages.tsx";
import type { Phase, PhaseLabel } from "./phases.ts";
import { LABELS } from "./samples.ts";
import { SaveDialog } from "./save-dialog.tsx";
import { contentOf, type Kind } from "./shelf.ts";
import { Shortcuts } from "./shortcuts.tsx";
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
  const people = usePeople();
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
      if (to === "programs") people.setOpen(undefined);
      if (to === "classes") classes.setAt(undefined);
      setView(to);
    },
  }));
  const phone = size.width < 768;
  // What clinicians wrote is about Sam, so only Sam's program has it.
  const forSam =
    people.person?.name === "Sam" ? library.map((x) => ({ ...x, ...notesFor(x) })) : library;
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
            <main key={people.open} className={MAIN}>
              <LibraryContext value={{ library: forSam, onCreate, saved, onSave }}>
                <PeoplePages state={people} {...{ things, labels, onLabel, saveAction }} />
              </LibraryContext>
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
