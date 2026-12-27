// The program builder (stage 96 step 11, redrawn as the sheet 2026-12-12; a class program's is the
// class builder, class-builder.tsx, stage 93 step 21): the designed screens over one program's
// working copy. BuilderView is the open program, its session drawn by hand in its place and edited
// where it stands (builder-parts.tsx), for a class or for one person (where that person stands on
// each exercise is the host's `x.programs.standing`); NewProgram ("New program") starts one;
// WeeksView ("Weeks") the weeks side by side, a row filled across them; HistoryView its versions
// and the changes not yet published. It holds no rules: what a layout may hold is the host's schema
// (a refused save comes back as faults, shown on the card they are on and under "to check"), who
// may publish is the host's (offered from `access.mine`), and assigning makes its dates in the
// host. Every value comes through the pack's client.

import { formatClock, formatDay, plural, type ScreenLinks } from "@composable-os/client";
import type { ProgramSetup } from "@composable-os/pack-programs/client";
import {
  type At,
  type BankNames,
  builderState,
  type CheckData,
  type CopyRule,
  contentsOf,
  copyRulesOf,
  emptyBlocks,
  emptyBlockWords,
  endDay,
  equipmentLine,
  exercisesIn,
  firstWeekSessions,
  isEmptyLayout,
  kindWords,
  type Layout,
  layoutChanges,
  layoutEdits,
  lengthWords,
  type ProgramsHooks,
  percentsOf,
  prescriptionsOf,
  type Standing,
  sessionChoice,
  startDays,
  statusWords,
  toCheckOf,
  weeksGrid,
  weeksWords,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { useEffect, useRef, useState } from "react";
import { FillBar } from "../programs-parts/fill-bar.tsx";
import { Alert, AlertTitle } from "../ui-alert/alert.tsx";
import { Button } from "../ui-button/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui-dialog/dialog.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../ui-dropdown-menu/dropdown-menu.tsx";
import { Field, FieldLabel, Form } from "../ui-field/field.tsx";
import { useIsMobile } from "../ui-hooks/use-mobile.ts";
import { Input } from "../ui-input/input.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import {
  PlanCell,
  PlanColumn,
  PlanGrid,
  PlanHead,
  PlanRow,
  PlanTop,
} from "../ui-plan-grid/plan-grid.tsx";
import { Popover, PopoverAnchor, PopoverContent } from "../ui-popover/popover.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { PanelGroup } from "../ui-side-panel/side-panel.tsx";
import {
  type BankEntry,
  PrescriptionSets,
  ProgramDocument,
  rungExercises,
  ToCheckList,
  type UseBankSearch,
  type UseLevelCounts,
} from "./builder-parts.tsx";
import { BuilderView } from "./builder-view.tsx";
import { ClassBuilder, type ClassBuilderHooks } from "./class-builder.tsx";
import { ClientBuilder, type ClientBuilderHooks } from "./client-builder.tsx";
import { HistoryView } from "./history-view.tsx";
import { NewProgram, type NewProgramHooks } from "./new-program.tsx";
import { OnlineBuilder } from "./online-builder.tsx";
import { type ListHooks, ProgramList } from "./program-list.tsx";
import { WeeksView } from "./weeks-view.tsx";

/**
 * The bank searched on the host as a picker is typed in (its hook, called once a picker); the
 * page already read is searched until the host answers.
 */
function bankSearch(programs: BuilderHooks, entries: readonly BankEntry[]): UseBankSearch {
  // biome-ignore lint/correctness/noComponentHookFactories: a picker calls it once a render as its hook; what it searches is the editor's
  return function useSearch(query: string): BankEntry[] {
    const found = programs.useBank(query);
    const q = query.trim().toLowerCase();
    if (!q) return [...entries];
    return (
      found.data?.items.map((e) => ({
        id: e.id,
        name: String(e.values.name ?? ""),
        measure: (e.values.measure as string | undefined) ?? null,
      })) ?? entries.filter((e) => e.name.toLowerCase().includes(q))
    );
  };
}

/**
 * Where the open program's people are on a progression (its hook, called once a progression row):
 * how many of the class at each level, or the person's own level and since when.
 */
function levelCountsOf(programs: BuilderHooks, programId: string): UseLevelCounts {
  // biome-ignore lint/correctness/noComponentHookFactories: a progression row calls it once a render as its hook; whose program it is is the editor's
  return function useCounts(progressionId: string) {
    const found = programs.useLevelCounts({ programId, progressionId });
    return found.data ?? null;
  };
}

/** The hooks the builder calls. */
export type BuilderHooks = ListHooks &
  NewProgramHooks &
  ClassBuilderHooks &
  ClientBuilderHooks &
  Pick<
    ProgramsHooks,
    | "useAssign"
    | "useLevelCounts"
    | "useStanding"
    | "useBank"
    | "useBankAccess"
    | "useClassTypes"
    | "useCreateExercise"
    | "useExercises"
    | "useGymToday"
    | "usePeople"
    | "usePublish"
    | "usePublishOffered"
    | "usePublishedVersion"
    | "useRemoveProgram"
    | "useRestoreVersion"
    | "useVersions"
    | "useWorkingCopy"
  > &
  // Optional: a host without progressions (and the pictures) has none to offer.
  Partial<Pick<ProgramsHooks, "useProgressions">>;

/** The builder's screen in the product's admin (stage 47): the list, or the program it has open. */
export function ProgramWorkspace({
  programs,
  recordId,
  links,
}: {
  programs: BuilderHooks;
  /** The program open (`?record=` on the screen's address). */
  recordId?: string;
  links?: ScreenLinks;
}) {
  // Without the admin's links (the blocks page), the open program is held here.
  const [held, setHeld] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const open = recordId ?? held;
  const go = (id: string | null) => {
    setStarting(false);
    if (links) links.go(links.screen("builder", id ?? undefined));
    else setHeld(id);
  };
  if (starting && !open)
    return (
      <NewProgram programs={programs} onOpen={(id) => go(id)} onCancel={() => setStarting(false)} />
    );
  if (!open)
    return (
      <ProgramList programs={programs} onOpen={(id) => go(id)} onNew={() => setStarting(true)} />
    );
  return (
    <ProgramEditor
      key={open}
      programs={programs}
      programId={open}
      backHref={links?.screen("builder")}
      onBack={() => go(null)}
    />
  );
}

type View = "sessions" | "weeks" | "history";

/**
 * The open program, in the one builder every kind of program has (stage 101, ADR 1360): the
 * working copy is read here and handed to the edge its kind has (a class's, a client's or an
 * online program's), which draws the shared page (program-page.tsx).
 */
export function ProgramEditor({
  programs,
  programId,
  backHref,
  onBack,
  back,
  startAt,
}: {
  programs: BuilderHooks;
  programId: string;
  /** Where "Programs" goes (the list). */
  backHref?: string | undefined;
  onBack?: (() => void) | undefined;
  /** What "back" says when it was opened from another screen: `Clients`, `Online`. */
  back?: string | undefined;
  /** The week and session it opens on (each from 0). */
  startAt?: { week: number; session: number } | undefined;
}) {
  const copy = programs.useWorkingCopy(programId);
  const bankPage = programs.useBank();
  const remove = programs.useRemoveProgram();
  const access = programs.useProgramAccess([programId]);
  const [problem, setProblem] = useState<string | null>(null);
  if (copy.isPending || bankPage.isPending) return <PageSkeleton shape="calendar" />;
  if (copy.error || !copy.layout)
    return (
      <Alert variant="destructive">
        <AlertTitle>{t("gym.programs.weCouldNotLoadThisProgram")}</AlertTitle>
      </Alert>
    );
  const kind = String(copy.program?.values.kind ?? "");
  const onTrash = access.change.has(programId)
    ? () =>
        void remove
          .mutateAsync({ object: "programs.program", id: programId })
          .then(() => onBack?.())
          .catch((error: { message?: string }) =>
            setProblem(error.message ?? t("gym.programs.notMovedToTrash")),
          )
    : undefined;
  const shared = { programs, programId, copy, backHref, onBack };
  return (
    <>
      {kind === "class" ? (
        <ClassBuilder {...shared} />
      ) : kind === "course" ? (
        <OnlineBuilder {...shared} onTrash={onTrash} back={back} />
      ) : (
        <ClientBuilder {...shared} onTrash={onTrash} back={back} startAt={startAt} />
      )}
      {problem ? (
        <Alert
          variant="destructive"
          className="fixed bottom-6 left-6 z-50 w-auto max-w-md shadow-lg phone:inset-x-4 phone:left-4"
          data-cos="part:programs.notMoved"
        >
          <AlertTitle>{problem}</AlertTitle>
        </Alert>
      ) : null}
    </>
  );
}

/**
 * The sheet (stage 96 step 11): the builder a client's and an online program had before stage 101.
 * The app no longer opens it; it is kept while its agreed mock-ups (the session, the weeks, the
 * history) are still drawn from it.
 */
export function SheetEditor({
  programs,
  programId,
  backHref,
  onBack,
}: {
  programs: BuilderHooks;
  programId: string;
  /** Where the phone's "Programs" goes (the list). */
  backHref?: string;
  onBack?: () => void;
}) {
  const phone = useIsMobile();
  const copy = programs.useWorkingCopy(programId);
  const bankPage = programs.useBank();
  const own = programs.useExercises(copy.layout ? exercisesIn(copy.layout) : []);
  // Present or not for the whole life of the screen, so the hooks keep their order.
  const progressions = programs.useProgressions?.() ?? [];
  const versions = programs.useVersions(programId);
  const offered = programs.usePublishOffered(programId);
  const publish = programs.usePublish();
  const restore = programs.useRestoreVersion();
  const assign = programs.useAssign();
  const remove = programs.useRemoveProgram();
  const createExercise = programs.useCreateExercise();
  const bankAccess = programs.useBankAccess([]);
  const programAccess = programs.useProgramAccess([programId]);
  const current = (versions.data?.items ?? []).find((v) => v.current) ?? null;
  const published = programs.usePublishedVersion(programId, Boolean(current));
  const kind = String(copy.program?.values.kind ?? "");
  // Unknown until the program is read: no class types are asked for before then.
  const forClasses = kind !== "" && kind !== "client";
  const classTypes = programs.useClassTypes(forClasses);
  // The start dates offered count from the gym's day; none until it is read, so Assign waits.
  const gymToday = programs.useGymToday();
  const starts = gymToday ? startDays(gymToday, forClasses) : [];
  // Whose program it is, when it was written for one person, or for which class.
  const ownerId = (copy.program?.values.person as string | null | undefined) ?? "";
  const ownClass = (copy.program?.values.classType as string | null | undefined) ?? "";

  const [view, setView] = useState<View>("sessions");
  const [place, setPlace] = useState<{ week: number; session: number }>({ week: 0, session: 0 });
  const [checking, setChecking] = useState(false);
  const [details, setDetails] = useState(false);
  const [filling, setFilling] = useState<Filling | null>(null);
  const [sheet, setSheet] = useState<"publish" | "assign" | "publishChanges" | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [cell, setCell] = useState<{ week: number; at: At } | null>(null);
  const [gridSession, setGridSession] = useState(0);
  const [chosenClass, setClassType] = useState<string | null>(null);
  const classType = chosenClass ?? ownClass;
  const [chosenPerson, setPerson] = useState<{ id: string; name: string } | null | undefined>(
    undefined,
  );
  const [search, setSearch] = useState("");
  const people = programs.usePeople(search);
  const [startDate, setStartDate] = useState("");
  const [more, setMore] = useState(false);
  const [justPublished, setJustPublished] = useState(false);
  // Where the program's person stands on each exercise of the open session, as the host works
  // it out, and their name.
  const openSession =
    copy.layout?.weeks[Math.min(place.week, copy.layout.weeks.length - 1)]?.sessions[place.session];
  const asked = new Map<string, Set<number>>();
  for (const block of openSession?.blocks ?? [])
    for (const item of block.items) {
      for (const { p } of prescriptionsOf(item)) {
        const percents = asked.get(p.exercise) ?? new Set<number>();
        for (const percent of percentsOf(p.sets)) percents.add(percent);
        asked.set(p.exercise, percents);
      }
      // A progression's levels are exercises too: the person's own level shows their best at it.
      if (item.kind === "progression")
        for (const p of progressions.filter((p) => p.id === item.progression))
          for (const exercise of p.levels.flatMap((_, i) => rungExercises(p, i)))
            if (!asked.has(exercise)) asked.set(exercise, new Set<number>());
    }
  const stands = programs.useStanding(
    {
      personId: ownerId,
      exercises: [...asked].slice(0, 60).map(([exerciseId, percents]) => ({
        exerciseId,
        ...(percents.size ? { percents: [...percents].slice(0, 20) } : {}),
      })),
    },
    Boolean(ownerId),
  );
  const ownerName = stands.data?.person.name ?? "";
  // The person an assignment goes to: the one chosen in the sheet, else the program's own.
  const person =
    chosenPerson === undefined
      ? ownerId && ownerName
        ? { id: ownerId, name: ownerName }
        : null
      : chosenPerson;
  const state = copy.state;
  const was = useRef(state);
  useEffect(() => {
    if (was.current !== "saved" && state === "saved") setSavedAt(formatClock(new Date()));
    if (state === "unsaved") {
      setSaid(null);
      setJustPublished(false);
    }
    was.current = state;
  }, [state]);

  if (copy.isPending || bankPage.isPending) return <PageSkeleton shape="calendar" />;
  if (copy.error || !copy.layout)
    return (
      <Alert variant="destructive">
        <AlertTitle>{t("gym.programs.weCouldNotLoadThisProgram")}</AlertTitle>
      </Alert>
    );
  const layout = copy.layout;
  // The bank's names, once the program's own exercises are read (else a missing one is unknown).
  const entries: BankEntry[] = [...(bankPage.data?.items ?? []), ...(own.data?.items ?? [])].map(
    (e) => ({
      id: e.id,
      name: String(e.values.name ?? ""),
      measure: (e.values.measure as string | undefined) ?? null,
      equipment: equipmentLine(e.values.equipment),
      type: (e.values.type as string | undefined) ?? null,
    }),
  );
  const names: BankNames | null =
    own.isPending && exercisesIn(layout).length
      ? null
      : new Map(
          entries.map((e) => [
            e.id,
            { name: e.name, measure: e.measure, equipment: e.equipment ?? "" },
          ]),
        );
  const standing: ReadonlyMap<string, Standing> = new Map(
    (stands.data?.exercises ?? []).map((s) => [s.exerciseId, s as Standing]),
  );
  const searchBank = bankSearch(programs, entries);
  const addToBank = bankAccess.create
    ? async (name: string): Promise<BankEntry | null> => {
        const out = await createExercise.mutateAsync({
          object: "programs.exercise",
          values: { name },
        });
        return { id: out.id, name };
      }
    : undefined;

  const faults = copy.faults;
  const checks = toCheckOf(layout, names, faults);
  const notSaved = state === "refused" && faults.size === 0;
  const week = Math.min(place.week, layout.weeks.length - 1);
  const sessionCount = layout.weeks[week]?.sessions.length ?? 0;
  const session = Math.min(place.session, Math.max(0, sessionCount - 1));
  const changes = layoutChanges(
    current ? ((published.data?.values.layout as Layout | undefined) ?? null) : null,
    layout,
    names,
  );
  // Just published, nothing is changed until the next edit (the versions read back after it).
  const changed =
    justPublished && state === "saved"
      ? false
      : !current || changes.length > 0 || state !== "saved";
  const status =
    said ?? statusWords({ state, savedAt, version: current?.version ?? null, changed });
  const identity = `${kindWords(kind)} · ${lengthWords(layout)}`;
  const flag = builderState({
    sheet: sheet === "publish" || sheet === "assign" ? sheet : null,
    toCheckOpen: checking,
    empty: isEmptyLayout(layout),
    untitled: !copy.title || copy.title === t("gym.programs.untitledProgram"),
    publishedUnchanged: Boolean(current) && !changed,
    notSaved,
    checks: checks.length,
  });
  const change = (next: Layout) => copy.change(next);
  const goTo = (at: { week: number; session?: number }) => {
    setPlace({ week: at.week, session: at.session ?? 0 });
    if (at.session !== undefined && typeof document !== "undefined")
      document
        .getElementById(`session-${at.week}-${at.session}`)
        ?.scrollIntoView({ block: "start" });
  };
  const openCheck = (c: CheckData) => {
    setChecking(false);
    setView("sessions");
    goTo(c.at);
  };
  // What is still to check, under the header's button (and under the phone's).
  const countToCheckPress = {
    hidden: checks.length === 0,
    "aria-expanded": checking,
    "data-testid": "to-check-count",
    onClick: () => setChecking(!checking),
  };
  const toCheckList = (
    <DropdownMenu open={checking && checks.length > 0} onOpenChange={setChecking} modal={false}>
      {/* Opened by the header's button: anchored under it, at the page's top right. */}
      <DropdownMenuTrigger asChild>
        <span
          aria-hidden="true"
          tabIndex={-1}
          className="absolute top-16 right-36 size-0 max-md:top-40 max-md:right-auto max-md:left-4"
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-140 max-w-[calc(100vw-2rem)] p-1">
        <ToCheckList checks={checks} onCheck={openCheck} />
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const doPublish = async (note?: string) => {
    // A block may be empty while it is written; a program with one is not published.
    const empty = emptyBlocks(layout)[0];
    if (empty) {
      setSaid(emptyBlockWords(empty));
      setSheet(null);
      return;
    }
    try {
      if (!(await copy.saveNow())) return;
      const out = await publish.mutateAsync({
        object: "programs.program",
        id: programId,
        ...(note ? { note } : {}),
      });
      setSaid(t("gym.programs.publishedAsVersion", { version: out.version }));
      setSheet(null);
      setJustPublished(true);
      await versions.refetch?.();
      await published.refetch?.();
    } catch (error) {
      setSaid((error as { message?: string }).message ?? t("gym.programs.notPublished"));
    }
  };
  const doAssign = async () => {
    try {
      const out = await assign.mutateAsync({
        programId,
        startDate: startDate || (starts[0]?.value ?? ""),
        ...(person ? { personId: person.id } : { classTypeId: classType }),
      });
      setSaid(
        t("gym.programs.assignedVersion", {
          version: out.programVersion,
          sessions: plural(out.sessions, "session"),
          from: formatDay(out.startDate),
          to: formatDay(out.endDate),
        }),
      );
      setSheet(null);
    } catch (error) {
      setSaid((error as { message?: string }).message ?? t("gym.programs.notAssigned"));
    }
  };
  const doRestore = async (version: number) => {
    // One object: asked for twice it is the same restore, done once.
    const input = { object: "programs.program", id: programId, version };
    const done = await copy.putBack(async () => (await restore.mutateAsync(input)).record);
    if (!done) return;
    setSaid(t("gym.programs.versionRestored", { version }));
  };

  // The header's own: its more menu (no design of its own) holds what the old editor's header,
  // weeks and versions did that the design gives no place.
  const moreMenu = (
    <HeaderMore
      open={more}
      onOpenChange={setMore}
      week={week}
      versions={(versions.data?.items ?? []).map((v) => v.version)}
      onDetails={() => setDetails(true)}
      onRemoveWeek={
        layout.weeks.length > 1
          ? () => {
              change(layoutEdits.removeWeek(layout, week));
              setPlace({ week: Math.max(0, week - 1), session: 0 });
            }
          : undefined
      }
      onSaveNow={() => void copy.saveNow()}
      onRestore={(v) => void doRestore(v)}
      onAssign={current ? () => setSheet("assign") : undefined}
      onPublishWithNote={offered ? (note) => void doPublish(note) : undefined}
      onBack={onBack}
      onTrash={
        programAccess.change.has(programId)
          ? () =>
              void remove
                .mutateAsync({ object: "programs.program", id: programId })
                .then(() => onBack?.())
                .catch((error: { message?: string }) =>
                  setSaid(error.message ?? t("gym.programs.notMovedToTrash")),
                )
          : undefined
      }
    />
  );
  const toggles = {
    sessionsPress: { onClick: () => setView("sessions"), "aria-pressed": view === "sessions" },
    toggleGroupItemPress: { onClick: () => setView("weeks"), "aria-pressed": view === "weeks" },
    // Picture waits on stage 93.
    picturePress: { disabled: true },
    historyPress: { onClick: () => setView("history"), "aria-pressed": view === "history" },
  };
  const publishPress = {
    hidden: !offered,
    disabled: publish.isPending,
    // On a phone the design draws no sheet: it publishes at once.
    onClick: () => (phone ? void doPublish() : setSheet("publish")),
  };

  const detailsDialog = (
    <ProgramDetails
      key={`${details}-${week}`}
      open={details}
      onOpenChange={setDetails}
      title={copy.title}
      week={week}
      phase={layout.weeks[week]?.label ?? ""}
      onSave={(title, phase) => {
        if (title.trim() && title !== copy.title) copy.rename(title.trim());
        if (phase !== (layout.weeks[week]?.label ?? ""))
          change(layoutEdits.setWeekLabel(layout, week, phase));
        setDetails(false);
      }}
    />
  );

  if (view === "history" && !phone)
    return (
      <div className="relative" data-testid="program-builder" data-save={state}>
        <HistoryView
          publishChanges={sheet === "publishChanges"}
          text={
            changes.length && current
              ? t("gym.programs.changesNotPublished", { changes: plural(changes.length, "change") })
              : status
          }
          morePress={{ "aria-label": t("gym.programs.more"), onClick: () => setMore(true) }}
          publishChangesPress={{ ...publishPress, onClick: () => setSheet("publishChanges") }}
          summary={identity}
          programName={copy.title || t("gym.programs.untitledProgram")}
          weeks="Weeks"
          {...toggles}
          timelineEntries={[
            ...(changes.length && current
              ? [
                  {
                    id: "changes",
                    kind: "attention" as const,
                    what: t("gym.programs.changesNotPublished", {
                      changes: plural(changes.length, "change"),
                    }),
                    meta: changes
                      .slice(0, 3)
                      .map((c) => `${c.where}: ${c.what}`)
                      .join(" · "),
                    hasBody: false,
                  },
                ]
              : []),
            ...(versions.data?.items ?? []).map((v) => ({
              id: `v${v.version}`,
              kind: "default" as const,
              what: t(v.current ? "gym.programs.versionCurrent" : "gym.programs.versionN", {
                version: v.version,
              }),
              meta: formatDay(v.publishedAt),
              hasBody: Boolean(v.note),
              ...(v.note ? { body: v.note } : {}),
            })),
          ]}
          outlineSubRows={changes.map((c) => ({
            id: c.id,
            label: c.where,
            name: c.what,
            facts: "",
          }))}
          summary2={t("gym.programs.versionNext", { version: (current?.version ?? 0) + 1 })}
          label3={t("gym.programs.afterPublishing")}
          summary3={copy.title}
          count={changes.length}
          publishChangesPress2={{ disabled: publish.isPending, onClick: () => void doPublish() }}
          cancelPress={{ onClick: () => setSheet(null) }}
          sheetOnOpenChange={(open) => !open && setSheet(null)}
        />
        <VersionsList
          versions={versions.data?.items ?? []}
          onRestore={(v) => void doRestore(v)}
          restoring={restore.isPending}
        />
        {moreMenu}
        {detailsDialog}
      </div>
    );

  if (view === "weeks" && !phone) {
    const grid = weeksGrid(layout, gridSession, names);
    return (
      <div className="relative" data-testid="program-builder" data-save={state}>
        <WeeksView
          cellOpen={Boolean(cell) && !filling}
          fill={Boolean(filling)}
          summary={status}
          count={checks.length}
          countToCheckPress={countToCheckPress}
          morePress={{ "aria-label": t("gym.programs.more"), onClick: () => setMore(true) }}
          publishPress={publishPress}
          summary2={identity}
          programName={copy.title || t("gym.programs.untitledProgram")}
          weeks="Weeks"
          {...toggles}
          planGrid={
            <WeeksGrid
              layout={layout}
              grid={grid}
              session={gridSession}
              onSession={(s) => {
                setFilling(null);
                setGridSession(s);
              }}
              cell={cell}
              onCell={setCell}
              filling={filling}
              onFilling={setFilling}
              change={change}
              onOpen={(at) => {
                setCell(null);
                goTo(at);
                setView("sessions");
              }}
            />
          }
          dropdownMenu={null}
        />
        {toCheckList}
        {moreMenu}
        {detailsDialog}
      </div>
    );
  }

  const sessionDoc = (
    <>
      <ProgramSetupRow setup={copy.setup} onChange={(values) => void copy.setSetup(values)} />
      <ProgramDocument
        layout={layout}
        at={{ week, session }}
        names={names}
        faults={faults}
        change={change}
        useBankSearch={searchBank}
        progressions={progressions}
        onAddToBank={addToBank}
        onShow={(at) => setPlace({ week: at.week, session: at.session ?? 0 })}
        notSaved={
          notSaved
            ? {
                message: copy.message ?? t("gym.programs.theChangeIsKeptOnThis"),
                onRetry: () => void copy.saveNow(),
              }
            : null
        }
        audience={
          kind === "course"
            ? { kind: "online" }
            : forClasses
              ? { kind: "class", name: classTypeName(classTypes.data?.items ?? [], ownClass) }
              : { kind: "person", id: ownerId || undefined, name: ownerName || undefined, standing }
        }
        useLevelCounts={levelCountsOf(programs, programId)}
      />
    </>
  );
  const assignStart = startDate || (starts[0]?.value ?? "");
  return (
    <div className="relative" data-testid="program-builder" data-save={state}>
      <BuilderView
        {...(flag ? { [flag]: true } : {})}
        summary={status}
        count={checks.length}
        countToCheckPress={countToCheckPress}
        morePress={{ "aria-label": t("gym.programs.more"), onClick: () => setMore(true) }}
        publishPress={publishPress}
        assignPress={{ onClick: () => setSheet("assign") }}
        summary2={identity}
        programName={copy.title || t("gym.programs.untitledProgram")}
        weeks="Weeks"
        {...toggles}
        week="Week"
        insertPointPress={{
          onPress: () => {
            change({ ...layout, weeks: [...layout.weeks, { sessions: [] }] });
            setPlace({ week: layout.weeks.length, session: 0 });
          },
        }}
        week2={String(week)}
        weekSelect={{
          value: String(week),
          onValueChange: (value) => setPlace({ week: Number(value), session: 0 }),
        }}
        weekOptions={layout.weeks.map((w, n) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a week is its place in the program
          <SelectItem key={n} value={String(n)}>
            {w.label?.trim()
              ? `${t("gym.programs.weekN", { n: n + 1 })} · ${w.label.trim()}`
              : t("gym.programs.weekN", { n: n + 1 })}
          </SelectItem>
        ))}
        contentsGroups={contentsOf(layout, { week, session }).map((g) => ({
          id: g.id,
          label: g.label,
          // The week's sessions are the tabs over the session, not rows here.
          contentsRows: g.rows
            .filter((r) => r.level === "top")
            .map((r) => ({
              id: r.id,
              title: r.title,
              ...(r.detail ? { detail: r.detail } : {}),
              level: r.level,
              state: r.state,
              hasDetail: Boolean(r.detail),
              contentsRowPress: {
                onPress: () =>
                  goTo({
                    week: r.week,
                    ...(r.session !== undefined ? { session: r.session } : {}),
                  }),
              },
            })),
        }))}
        document={phone ? null : sessionDoc}
        panel={null}
        summary3={
          flag === "assign"
            ? formatDay(endDay(assignStart, layout.weeks.length))
            : `${kindWords(kind)} · ${status}`
        }
        programSession={phone ? sessionDoc : null}
        dropdownMenu={null}
        toCheckItems={checks.map((c) => ({ id: c.id, action: c.problem, where: c.where }))}
        value={checks.length}
        classType={
          forClasses
            ? (classTypeName(classTypes.data?.items ?? [], classType) ?? "its")
            : "the client's"
        }
        publishPress2={{ disabled: publish.isPending, onClick: () => void doPublish() }}
        cancelPress={{ onClick: () => setSheet(null) }}
        program={copy.title}
        panelGroup={
          forClasses ? (
            <PanelGroup
              className="self-stretch"
              label={t("gym.programs.classType")}
              content={
                <Select
                  value={classType}
                  onValueChange={(v) => {
                    setClassType(v);
                    setPerson(null);
                  }}
                >
                  <SelectTrigger
                    className="h-8 self-stretch"
                    size="sm"
                    aria-label={t("gym.programs.classType")}
                  >
                    <SelectValue placeholder={t("gym.programs.chooseAClassType")} />
                  </SelectTrigger>
                  <SelectContent>
                    {(classTypes.data?.items ?? []).map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {String(c.values.name ?? c.id)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              }
            />
          ) : (
            <PanelGroup
              className="self-stretch"
              label={t("gym.programs.client")}
              content={
                <>
                  <Input
                    aria-label={t("gym.programs.aClient")}
                    placeholder={t("gym.programs.searchPeople")}
                    className="h-8"
                    value={person ? person.name : search}
                    onChange={(e) => {
                      setPerson(null);
                      setSearch(e.target.value);
                    }}
                  />
                  {!person && people.data?.items.length
                    ? people.data.items.map((p) => (
                        <Button
                          key={p.id}
                          className="h-8"
                          variant="ghost"
                          size="sm"
                          onClick={() => setPerson({ id: p.id, name: p.name ?? p.email ?? p.id })}
                        >
                          {p.name ?? p.email ?? p.id}
                        </Button>
                      ))
                    : null}
                </>
              }
            />
          )
        }
        value2={assignStart}
        selectTriggerSelect={{ value: assignStart, onValueChange: setStartDate }}
        selectTriggerOptions={starts.map((d) => (
          <SelectItem key={d.value} value={d.value}>
            {d.label}
          </SelectItem>
        ))}
        label6={forClasses ? t("gym.programs.week1Starts") : t("gym.programs.starts")}
        outlineSubRows={firstWeekSessions(layout)}
        summary4={
          current
            ? t("gym.programs.versionPublished", {
                version: current.version,
                day: formatDay(current.publishedAt),
              })
            : ""
        }
        assignPress2={{
          disabled: assign.isPending || !assignStart || (!person && !classType),
          onClick: () => void doAssign(),
        }}
        pageHeaderHref={backHref ?? "#"}
        sheetOnOpenChange={(open) => {
          if (!open) setSheet(null);
        }}
      />
      {toCheckList}
      {detailsDialog}
      {/* The summary of assigning and publishing, for a screen reader as for the eye. */}
      <span className="sr-only" aria-live="polite" data-testid="builder-said">
        {said ?? ""}
      </span>
      {moreMenu}
    </div>
  );
}

function classTypeName(
  items: readonly { id: string; values: Record<string, unknown> }[],
  id: string,
) {
  const found = items.find((c) => c.id === id) ?? (items.length === 1 ? items[0] : undefined);
  return found ? String(found.values.name ?? "") : undefined;
}

/**
 * The header's more menu (no design of its own; the row menu's pattern): what the old editor's
 * header and versions did that the design gives no place.
 */
function HeaderMore({
  week,
  versions,
  onDetails,
  onRemoveWeek,
  onSaveNow,
  onRestore,
  onAssign,
  onPublishWithNote,
  onBack,
  onTrash,
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  week: number;
  versions: number[];
  onDetails: () => void;
  onRemoveWeek?: (() => void) | undefined;
  onSaveNow: () => void;
  onRestore: (version: number) => void;
  onAssign?: () => void;
  onPublishWithNote?: (note: string) => void;
  onBack?: (() => void) | undefined;
  onTrash?: (() => void) | undefined;
}) {
  const [note, setNote] = useState("");
  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange} modal={false}>
      {/* Opened by the header's more button: anchored under it, at the page's top right. */}
      <DropdownMenuTrigger asChild>
        <span aria-hidden="true" tabIndex={-1} className="absolute top-16 right-36 size-0" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" data-testid="program-more">
        <DropdownMenuItem onSelect={onDetails}>{t("gym.programs.nameAndPhase")}</DropdownMenuItem>
        <DropdownMenuItem disabled={!onRemoveWeek} onSelect={() => onRemoveWeek?.()}>
          {t("gym.programs.removeWeekN", { n: week + 1 })}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onSaveNow}>{t("gym.programs.saveNow")}</DropdownMenuItem>
        {onAssign ? (
          <DropdownMenuItem onSelect={onAssign}>{t("gym.programs.assign")}</DropdownMenuItem>
        ) : null}
        {onPublishWithNote ? (
          <div className="flex gap-1 p-1">
            <Input
              aria-label={t("gym.programs.whatChanged")}
              placeholder={t("gym.programs.whatChanged")}
              className="h-8"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <Button
              className="h-8"
              size="sm"
              variant="outline"
              onClick={() => onPublishWithNote(note.trim())}
            >
              {t("gym.programs.publish")}
            </Button>
          </div>
        ) : null}
        {versions.length ? <DropdownMenuSeparator /> : null}
        {versions.map((v) => (
          <DropdownMenuItem key={v} onSelect={() => onRestore(v)}>
            {t("gym.programs.restoreVersion", { version: v })}
          </DropdownMenuItem>
        ))}
        {onBack ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onBack}>{t("gym.programs.allPrograms")}</DropdownMenuItem>
          </>
        ) : null}
        {onTrash ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onTrash}>
              {t("gym.programs.moveToTrash")}
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * The program's name and the open week's phase (no design of their own: a dialog of the shared
 * parts), opened from the header's more menu.
 */
function ProgramDetails({
  open,
  onOpenChange,
  title,
  week,
  phase,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  week: number;
  phase: string;
  onSave: (title: string, phase: string) => void;
}) {
  const [name, setName] = useState(title);
  const [label, setLabel] = useState(phase);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="program-details">
        <Form
          className="contents"
          onSubmit={(e) => {
            e.preventDefault();
            onSave(name, label.trim());
          }}
        >
          <DialogHeader>
            <DialogTitle>{t("gym.programs.nameAndPhase")}</DialogTitle>
          </DialogHeader>
          <Field need="required" missing={t("gym.programs.online.newNameNeeded")}>
            <FieldLabel htmlFor="program-name">{t("gym.programs.programName")}</FieldLabel>
            <Input id="program-name" value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field need="optional">
            <FieldLabel htmlFor="week-phase">
              {t("gym.programs.weekPhase", { n: week + 1 })}
            </FieldLabel>
            <Input id="week-phase" value={label} onChange={(e) => setLabel(e.target.value)} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("gym.programs.cancel")}
            </Button>
            <Button type="submit">{t("gym.programs.save")}</Button>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

/** The versions under the history's timeline, each restorable (the design's timeline has no button). */
function VersionsList({
  versions,
  onRestore,
  restoring,
}: {
  versions: { version: number; current: boolean }[];
  onRestore: (version: number) => void;
  restoring: boolean;
}) {
  if (!versions.length) return null;
  return (
    <div className="flex flex-wrap gap-2 px-6 pb-6">
      {versions.map((v) => (
        <Button
          key={v.version}
          className="h-8"
          variant="outline"
          size="sm"
          disabled={restoring}
          onClick={() => onRestore(v.version)}
        >
          {t("gym.programs.restoreVersion", { version: v.version })}
        </Button>
      ))}
    </div>
  );
}

/** A row being filled from one of its weeks: the item copied, and the later weeks it goes to. */
export interface Filling {
  row: string;
  at: At;
  weeks: number[];
  rule: string;
}

/**
 * The weeks side by side (WeeksView's grid, drawn from `weeksGrid`): a cell opens its sets, and a
 * row is filled from one of its weeks into the later ones chosen, by a rule.
 */
export function WeeksGrid({
  layout,
  grid,
  session,
  onSession,
  cell,
  onCell,
  filling,
  onFilling,
  change,
  onOpen,
}: {
  layout: Layout;
  grid: ReturnType<typeof weeksGrid>;
  session: number;
  onSession: (session: number) => void;
  cell: { week: number; at: At } | null;
  onCell: (cell: { week: number; at: At } | null) => void;
  filling: Filling | null;
  onFilling: (filling: Filling | null) => void;
  change: (next: Layout) => void;
  onOpen: (at: At) => void;
}) {
  const width = { width: `${17.5 + layout.weeks.length * 7}rem` };
  const choices = (layout.weeks[0]?.sessions ?? []).map((_, s) => s);
  return (
    <div className="max-w-full overflow-x-auto" data-testid="weeks-grid">
      <PlanGrid
        rows={
          <>
            <PlanTop
              style={width}
              cells={grid.phases.map((p) => (
                <PlanHead
                  key={p.id}
                  className="shrink-0"
                  style={{ width: `${p.weeks * 7}rem` }}
                  label={p.label}
                />
              ))}
            />
            <PlanTop
              style={width}
              lead={
                <Select value={String(session)} onValueChange={(v) => onSession(Number(v))}>
                  <SelectTrigger
                    className="w-66 shrink-0 h-8"
                    size="sm"
                    aria-label={t("gym.programs.session")}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {choices.map((s) => (
                      <SelectItem key={s} value={String(s)}>
                        {sessionChoice(layout, 0, s, false)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              }
              cells={grid.columns.map((c) => (
                <PlanColumn key={c.id} className="w-28 shrink-0" label={c.label} />
              ))}
            />
            {grid.rows.map((row) => (
              <PlanRow
                key={row.id}
                style={width}
                data-testid="weeks-row"
                data-label={row.label}
                level={row.level}
                label={row.label}
                title={row.title}
                hasTag={Boolean(row.tag)}
                tag={row.tag}
                cells={row.cells.map((c) => {
                  const open =
                    !filling &&
                    cell &&
                    c.at &&
                    cell.week === c.week &&
                    JSON.stringify(cell.at) === JSON.stringify(c.at);
                  const mine = filling?.row === row.id;
                  const source = mine && filling?.at.week === c.week;
                  const target = mine && filling?.weeks.includes(c.week);
                  return (
                    <WeekCell
                      key={c.id}
                      layout={layout}
                      value={c.value}
                      second={c.second}
                      state={open || target ? "selected" : c.state}
                      at={c.at}
                      week={c.week}
                      open={Boolean(open)}
                      onOpenChange={(o) => onCell(o && c.at ? { week: c.week, at: c.at } : null)}
                      change={change}
                      onOpenInSessions={onOpen}
                      filling={source ? filling : null}
                      onFilling={onFilling}
                      {...(mine && !source && filling && c.week > filling.at.week
                        ? {
                            onToggle: () =>
                              onFilling({
                                ...filling,
                                weeks: filling.weeks.includes(c.week)
                                  ? filling.weeks.filter((w) => w !== c.week)
                                  : [...filling.weeks, c.week].sort((a, b) => a - b),
                              }),
                          }
                        : {})}
                      onFill={(at, weeks) => {
                        onCell(null);
                        onFilling({ row: row.id, at, weeks, rule: "same" });
                      }}
                    />
                  );
                })}
              />
            ))}
          </>
        }
      />
    </div>
  );
}

function WeekCell({
  layout,
  value,
  second,
  state,
  at,
  week,
  open,
  onOpenChange,
  change,
  onOpenInSessions,
  filling,
  onFilling,
  onToggle,
  onFill,
}: {
  layout: Layout;
  value: string;
  second?: string | undefined;
  state: "changed" | "same" | "none" | "check" | "selected";
  at?: At | undefined;
  week: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  change: (next: Layout) => void;
  onOpenInSessions: (at: At) => void;
  /** This cell is the one its row is being filled from. */
  filling: Filling | null;
  onFilling: (filling: Filling | null) => void;
  /** The row is being filled from an earlier week: pressing this cell takes it in or out. */
  onToggle?: () => void;
  onFill: (at: At, weeks: number[]) => void;
}) {
  const press = onToggle ?? (at ? () => onOpenChange(true) : undefined);
  const cellPart = (
    <PlanCell
      className="w-28 shrink-0 h-11"
      state={state}
      value={value}
      hasSecond={Boolean(second)}
      second={second}
      {...(press ? { onPress: press } : {})}
    />
  );
  if (!at) return cellPart;
  const later = layout.weeks
    .map((_, w) => w)
    .filter((w) => w > at.week && layout.weeks[w]?.sessions[at.session ?? -1]);
  const item =
    layout.weeks[at.week]?.sessions[at.session ?? -1]?.blocks[at.block ?? -1]?.items[at.item ?? -1];
  const rules = item ? copyRulesOf(item) : [];
  const rule: CopyRule = rules.find((r) => r.id === filling?.rule)?.rule ?? { kind: "same" };
  return (
    <Popover open={Boolean(filling)}>
      <PopoverAnchor asChild>
        <div className="relative flex shrink-0" data-testid="weeks-cell" data-week={week + 1}>
          {cellPart}
          <DropdownMenu open={open} onOpenChange={onOpenChange} modal={false}>
            {/* Opened by the cell: anchored under it. */}
            <DropdownMenuTrigger asChild>
              <span aria-hidden="true" tabIndex={-1} className="absolute bottom-0 left-0 size-0" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-85">
              <div className="p-1">
                <PrescriptionSets layout={layout} at={at} change={change} />
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem disabled={!later.length} onSelect={() => onFill(at, later)}>
                {t("gym.programs.fillLaterWeeksFromThis")}
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() =>
                  onOpenInSessions({
                    week: at.week,
                    session: at.session ?? 0,
                    block: at.block ?? 0,
                    item: at.item ?? 0,
                  })
                }
              >
                {t("gym.programs.openInSessions")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </PopoverAnchor>
      <PopoverContent
        align="start"
        className="w-auto p-0"
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        {filling ? (
          <FillBar
            data-testid="fill-bar"
            title={
              filling.weeks.length
                ? t("gym.programs.fillWeeksFromWeek", {
                    weeks: weeksWords(filling.weeks),
                    n: at.week + 1,
                  })
                : t("gym.programs.chooseTheWeeksToFill")
            }
            rule={
              <Select
                value={filling.rule}
                onValueChange={(value) => onFilling({ ...filling, rule: value })}
              >
                <SelectTrigger
                  className="h-8 self-stretch"
                  size="sm"
                  aria-label={t("gym.programs.eachWeek")}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {rules.map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      {r.aWeek}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            }
            gymProgramsCancelPress={{ onClick: () => onFilling(null) }}
            gymProgramsFillPress={{
              disabled: filling.weeks.length === 0,
              onClick: () => {
                change(layoutEdits.copyItemToWeeks(layout, at, filling.weeks, rule));
                onFilling(null);
              },
            }}
          />
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

/**
 * An online program's set-up (stage 93 step 19, decision 36) and "Save to library" (decision 39),
 * as plain controls: their look is the program sheet's (the redesign), which draws the set-up page.
 */
function ProgramSetupRow({
  setup,
  onChange,
}: {
  setup: ProgramSetup;
  onChange: (values: Partial<ProgramSetup>) => void;
}) {
  const online = setup.kind === "course";
  const choose = (
    label: string,
    value: string,
    options: readonly { value: string; label: string }[],
    set: (value: string) => void,
  ) => (
    // As the sheet draws a setting beside what it changes: its label, quiet, then a small select.
    <div className="flex items-center gap-2 phone:self-stretch">
      <span className="shrink-0 text-[13px] leading-4.5 text-muted-foreground">{label}</span>
      <Select value={value} onValueChange={set}>
        <SelectTrigger
          className="h-8 w-44 phone:h-11 phone:min-w-0 phone:flex-1"
          size="sm"
          aria-label={label}
        >
          <SelectValue placeholder={label} />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
  return (
    <div
      className="flex flex-wrap items-center gap-x-6 gap-y-2 self-stretch border-b border-border pb-3 phone:flex-col phone:items-stretch"
      data-testid="program-setup"
    >
      {online ? (
        <>
          {choose(
            t("gym.programs.sessionsAWeek"),
            setup.sessionsPerWeek ? String(setup.sessionsPerWeek) : "",
            [1, 2, 3, 4, 5, 6, 7].map((n) => ({
              value: String(n),
              label: t("gym.programs.nSessionsAWeek", { n }),
            })),
            (value) => onChange({ sessionsPerWeek: Number(value) }),
          )}
          {choose(
            t("gym.programs.where"),
            setup.where ?? "",
            [
              { value: "home", label: t("gym.programs.atHome") },
              { value: "gym", label: t("gym.programs.atTheGym") },
            ],
            (value) => onChange({ where: value as ProgramSetup["where"] }),
          )}
          {choose(
            t("gym.programs.startingLevel"),
            setup.startLevel ?? "",
            [
              { value: "pick", label: t("gym.programs.eachPersonPicks") },
              { value: "first", label: t("gym.programs.everyoneAtLevel1") },
            ],
            (value) => onChange({ startLevel: value as ProgramSetup["startLevel"] }),
          )}
        </>
      ) : null}
      {choose(
        t("gym.programs.programLibrary"),
        setup.library ? "yes" : "no",
        [
          { value: "no", label: t("gym.programs.notInTheLibrary") },
          { value: "yes", label: t("gym.programs.inTheProgramLibrary") },
        ],
        (value) => onChange({ library: value === "yes" }),
      )}
    </div>
  );
}
