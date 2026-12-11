// The program builder (stage 96, step 11): the designed screens over one program's working copy.
// BuilderView (gym.figcraft#152300) is the open program, its document and side panel drawn by hand
// in their places (builder-parts.tsx); WeeksView (#160450) the weeks side by side; HistoryView
// (#163233) its versions and the changes not yet published. It holds no rules: what a layout may
// hold is the host's schema (a refused save comes back as faults, shown where they are and in To
// check), who may publish is the host's (offered from `access.mine`), and assigning makes its
// dates in the host. Every value comes through the pack's client.

import { formatClock, formatDay, plural, type ScreenLinks, todayIn } from "@composable-os/client";
import {
  type At,
  type BankNames,
  builderState,
  type CheckData,
  contentsOf,
  endDay,
  exercisesIn,
  firstWeekSessions,
  isEmptyLayout,
  kindWords,
  type Layout,
  layoutChanges,
  layoutEdits,
  lengthWords,
  type ProgramsHooks,
  sessionChoice,
  startDays,
  statusWords,
  toCheckOf,
  weeksGrid,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { Alert, AlertTitle } from "../ui-alert/alert.tsx";
import { Button } from "../ui-button/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../ui-dropdown-menu/dropdown-menu.tsx";
import { useIsMobile } from "../ui-hooks/use-mobile.ts";
import { Input } from "../ui-input/input.tsx";
import {
  PlanCell,
  PlanColumn,
  PlanGrid,
  PlanHead,
  PlanRow,
  PlanTop,
} from "../ui-plan-grid/plan-grid.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { PanelGroup, SidePanel } from "../ui-side-panel/side-panel.tsx";
import {
  type BankEntry,
  type Chosen,
  ItemPanel,
  ItemPanelContent,
  itemTitle,
  PhoneSession,
  PrescriptionSets,
  ProgramDocument,
  panelTitle,
  SessionPanelContent,
  type UseBankSearch,
  WeekPanelContent,
} from "./builder-parts.tsx";
import { BuilderView } from "./builder-view.tsx";
import { HistoryView } from "./history-view.tsx";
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

/** The hooks the builder calls. */
export type BuilderHooks = ListHooks &
  Pick<
    ProgramsHooks,
    | "useAssign"
    | "useBank"
    | "useBankAccess"
    | "useClassTypes"
    | "useCreateExercise"
    | "useExercises"
    | "usePeople"
    | "usePublish"
    | "usePublishOffered"
    | "usePublishedVersion"
    | "useRestoreVersion"
    | "useVersions"
    | "useWorkingCopy"
  >;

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
  const open = recordId ?? held;
  const go = (id: string | null) => {
    if (links) links.go(links.screen("builder", id ?? undefined));
    else setHeld(id);
  };
  if (!open) return <ProgramList programs={programs} onOpen={(id) => go(id)} />;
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

/** The open program: the working copy, saved as the coach goes, its versions, publishing and assigning. */
export function ProgramEditor({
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
  const versions = programs.useVersions(programId);
  const offered = programs.usePublishOffered(programId);
  const publish = programs.usePublish();
  const restore = programs.useRestoreVersion();
  const assign = programs.useAssign();
  const createExercise = programs.useCreateExercise();
  const bankAccess = programs.useBankAccess([]);
  const current = (versions.data?.items ?? []).find((v) => v.current) ?? null;
  const published = programs.usePublishedVersion(programId, Boolean(current));
  const kind = String(copy.program?.values.kind ?? "");
  // Unknown until the program is read: no class types are asked for before then.
  const forClasses = kind !== "" && kind !== "client";
  const classTypes = programs.useClassTypes(forClasses);

  const [view, setView] = useState<View>("sessions");
  const [place, setPlace] = useState<{ week: number; session: number }>({ week: 0, session: 0 });
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const [sheet, setSheet] = useState<"publish" | "assign" | "publishChanges" | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [cell, setCell] = useState<{ week: number; at: At } | null>(null);
  const [gridSession, setGridSession] = useState(0);
  const [classType, setClassType] = useState("");
  const [person, setPerson] = useState<{ id: string; name: string } | null>(null);
  const [search, setSearch] = useState("");
  const people = programs.usePeople(search);
  const [startDate, setStartDate] = useState("");
  const [more, setMore] = useState(false);
  const [justPublished, setJustPublished] = useState(false);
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

  if (copy.isPending || bankPage.isPending)
    return <p aria-busy="true">{t("gym.programs.loadingTheProgram")}</p>;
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
    }),
  );
  const names: BankNames | null =
    own.isPending && exercisesIn(layout).length
      ? null
      : new Map(entries.map((e) => [e.id, { name: e.name, measure: e.measure }]));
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
  const itemAt = chosen?.kind === "item" ? chosen.at : null;
  const flag = builderState({
    sheet: sheet === "publish" || sheet === "assign" ? sheet : null,
    phone,
    itemOpen: Boolean(itemAt),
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
    goTo(c.at);
    if (c.at.item !== undefined)
      setChosen({
        kind: "item",
        at: {
          week: c.at.week,
          session: c.at.session ?? 0,
          block: c.at.block ?? 0,
          item: c.at.item,
        },
      });
    setView("sessions");
  };

  const doPublish = async (note?: string) => {
    try {
      await copy.saveNow();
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
        startDate: startDate || (startDays(todayIn(), forClasses)[0]?.value ?? ""),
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
    const out = await restore.mutateAsync({ object: "programs.program", id: programId, version });
    copy.reset(out.record.values.layout as Layout, String(out.record.values.title ?? ""));
    setSaid(t("gym.programs.versionRestored", { version }));
  };

  // The header's own: its more menu (no design of its own) holds what the old editor's header,
  // weeks and versions did that the design gives no place.
  const moreMenu = (
    <HeaderMore
      open={more}
      onOpenChange={setMore}
      layout={layout}
      week={week}
      versions={(versions.data?.items ?? []).map((v) => v.version)}
      onWeek={() => setChosen({ kind: "week", week })}
      onSaveNow={() => void copy.saveNow()}
      onRestore={(v) => void doRestore(v)}
      onAssign={current ? () => setSheet("assign") : undefined}
      onPublishWithNote={offered ? (note) => void doPublish(note) : undefined}
      onBack={onBack}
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
  const page = { "--page-max": "100%" } as CSSProperties;

  if (view === "history" && !phone)
    return (
      <div style={page} className="relative" data-testid="program-builder" data-save={state}>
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
      </div>
    );

  if (view === "weeks" && !phone) {
    const grid = weeksGrid(layout, gridSession, names);
    return (
      <div style={page} className="relative" data-testid="program-builder" data-save={state}>
        <WeeksView
          cellOpen={Boolean(cell)}
          summary={status}
          morePress={{ "aria-label": t("gym.programs.more"), onClick: () => setMore(true) }}
          publishPress={publishPress}
          summary2={identity}
          programName={copy.title || t("gym.programs.untitledProgram")}
          weeks="Weeks"
          {...toggles}
          toCheckItems={checks.map((c) => ({
            id: c.id,
            action: c.action,
            problem: c.problem,
            where: c.where,
            toCheckItemPress: { onAction: () => openCheck(c) },
          }))}
          value={checks.length}
          planGrid={
            <WeeksGrid
              layout={layout}
              grid={grid}
              session={gridSession}
              onSession={setGridSession}
              cell={cell}
              onCell={setCell}
              change={change}
              onOpen={(at) => {
                setCell(null);
                goTo(at);
                setChosen({ kind: "item", at });
                setView("sessions");
              }}
            />
          }
          dropdownMenu={null}
        />
        {moreMenu}
      </div>
    );
  }

  const panel =
    chosen?.kind === "item" ? (
      <ItemPanel
        key={JSON.stringify(chosen.at)}
        layout={layout}
        at={chosen.at}
        names={names}
        change={change}
        useBankSearch={searchBank}
        onAddToBank={addToBank}
        onClose={() => setChosen(null)}
      />
    ) : chosen ? (
      <SidePanel
        className="w-86 shrink-0 self-stretch"
        title={panelTitle(layout, chosen)}
        hasClose
        closeLabel={t("gym.programs.close")}
        onClose={() => setChosen(null)}
        content={
          chosen.kind === "session" ? (
            <SessionPanelContent layout={layout} at={chosen.at} change={change} />
          ) : (
            <WeekPanelContent
              layout={layout}
              week={chosen.week}
              title={copy.title}
              onRename={(title) => copy.rename(title)}
              change={change}
              onWeek={(w) => setPlace({ week: w, session: 0 })}
            />
          )
        }
      />
    ) : null;
  const assignStart = startDate || (startDays(todayIn(), forClasses)[0]?.value ?? "");
  return (
    <div style={page} className="relative" data-testid="program-builder" data-save={state}>
      <BuilderView
        {...(flag ? { [flag]: true } : {})}
        summary={status}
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
        contentsGroups={contentsOf(layout, { week, session }).map((g) => ({
          id: g.id,
          label: g.label,
          contentsRows: g.rows.map((r) => ({
            id: r.id,
            title: r.title,
            ...(r.detail ? { detail: r.detail } : {}),
            level: r.level,
            state: r.state,
            hasDetail: Boolean(r.detail),
            contentsRowPress: {
              onPress: () =>
                r.session === undefined && r.week === week
                  ? setChosen({ kind: "week", week })
                  : goTo({
                      week: r.week,
                      ...(r.session !== undefined ? { session: r.session } : {}),
                    }),
            },
          })),
        }))}
        document={
          <ProgramDocument
            layout={layout}
            week={week}
            names={names}
            faults={faults}
            checks={checks}
            chosen={chosen}
            onChoose={setChosen}
            onCheck={openCheck}
            change={change}
            useBankSearch={searchBank}
            notSaved={
              notSaved
                ? {
                    message: copy.message ?? t("gym.programs.theChangeIsKeptOnThis"),
                    onRetry: () => void copy.saveNow(),
                  }
                : null
            }
          />
        }
        panel={phone ? null : panel}
        summary3={
          flag === "assign"
            ? formatDay(endDay(assignStart, layout.weeks.length))
            : `${kindWords(kind)} · ${status}`
        }
        phones={checks.map((c) => ({
          id: c.id,
          action: c.action,
          problem: c.problem,
          where: c.where,
          toCheckItemPress: { onAction: () => openCheck(c) },
        }))}
        value={checks.length}
        programSession={
          <PhoneSession
            layout={layout}
            at={{ week, session }}
            names={names}
            faults={faults}
            onShow={(at) => setPlace({ week: at.week, session: at.session ?? 0 })}
            onChoose={(at) => setChosen({ kind: "item", at })}
            change={change}
          />
        }
        dropdownMenu={null}
        toCheckItems={checks.map((c) => ({ id: c.id, action: c.problem, where: c.where }))}
        classType={
          forClasses
            ? (classTypeName(classTypes.data?.items ?? [], classType) ?? "its")
            : "the client's"
        }
        publishPress2={{ disabled: publish.isPending, onClick: () => void doPublish() }}
        cancelPress={{ onClick: () => (phone ? setChosen(null) : setSheet(null)) }}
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
        selectTriggerOptions={startDays(todayIn(), forClasses).map((d) => (
          <SelectItem key={d.value} value={d.value}>
            {d.label}
          </SelectItem>
        ))}
        label6={forClasses ? t("gym.programs.week1Starts") : t("gym.programs.starts")}
        outlineSubRows={firstWeekSessions(layout)}
        summary4={
          flag === "selected" && itemAt
            ? itemTitle(layout, itemAt, names)
            : current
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
        content={
          itemAt ? (
            <ItemPanelContent
              key={JSON.stringify(itemAt)}
              layout={layout}
              at={itemAt}
              names={names}
              change={change}
              useBankSearch={searchBank}
              onAddToBank={addToBank}
              touch
            />
          ) : null
        }
        donePress={{ onClick: () => setChosen(null) }}
        pageHeaderHref={backHref ?? "#"}
        sheetOnOpenChange={(open) => {
          if (open) return;
          setSheet(null);
          if (phone) setChosen(null);
        }}
      />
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
  layout,
  week,
  versions,
  onWeek,
  onSaveNow,
  onRestore,
  onAssign,
  onPublishWithNote,
  onBack,
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  layout: Layout;
  week: number;
  versions: number[];
  onWeek: () => void;
  onSaveNow: () => void;
  onRestore: (version: number) => void;
  onAssign?: () => void;
  onPublishWithNote?: (note: string) => void;
  onBack?: () => void;
}) {
  const [note, setNote] = useState("");
  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange} modal={false}>
      {/* Opened by the header's more button: anchored under it, at the page's top right. */}
      <DropdownMenuTrigger asChild>
        <span aria-hidden="true" tabIndex={-1} className="absolute top-16 right-36 size-0" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" data-testid="program-more">
        <DropdownMenuItem onSelect={onWeek}>
          {t("gym.programs.weekOf", { n: week + 1, count: layout.weeks.length })}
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
      </DropdownMenuContent>
    </DropdownMenu>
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

/** The weeks side by side (WeeksView's grid, drawn from `weeksGrid`): a cell opens its sets. */
export function WeeksGrid({
  layout,
  grid,
  session,
  onSession,
  cell,
  onCell,
  change,
  onOpen,
}: {
  layout: Layout;
  grid: ReturnType<typeof weeksGrid>;
  session: number;
  onSession: (session: number) => void;
  cell: { week: number; at: At } | null;
  onCell: (cell: { week: number; at: At } | null) => void;
  change: (next: Layout) => void;
  onOpen: (at: At) => void;
}) {
  const width = { width: `${17.5 + layout.weeks.length * 7}rem` };
  const choices = (layout.weeks[0]?.sessions ?? []).map((_, s) => s);
  return (
    <div className="max-w-full overflow-x-auto">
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
                  <SelectTrigger className="w-66 shrink-0 h-8" size="sm" aria-label="Session">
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
                level={row.level}
                label={row.label}
                title={row.title}
                hasTag={Boolean(row.tag)}
                tag={row.tag}
                cells={row.cells.map((c) => {
                  const open =
                    cell &&
                    c.at &&
                    cell.week === c.week &&
                    JSON.stringify(cell.at) === JSON.stringify(c.at);
                  return (
                    <WeekCell
                      key={c.id}
                      layout={layout}
                      value={c.value}
                      second={c.second}
                      state={open ? "selected" : c.state}
                      at={c.at}
                      open={Boolean(open)}
                      onOpenChange={(o) => onCell(o && c.at ? { week: c.week, at: c.at } : null)}
                      change={change}
                      onOpenInSessions={onOpen}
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
  open,
  onOpenChange,
  change,
  onOpenInSessions,
}: {
  layout: Layout;
  value: string;
  second?: string;
  state: "changed" | "same" | "none" | "check" | "selected";
  at?: At;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  change: (next: Layout) => void;
  onOpenInSessions: (at: At) => void;
}) {
  const cellPart = (
    <PlanCell
      className="w-28 shrink-0 h-11"
      state={state}
      value={value}
      hasSecond={Boolean(second)}
      second={second}
      {...(at ? { onPress: () => onOpenChange(true) } : {})}
    />
  );
  if (!at) return cellPart;
  const later = layout.weeks
    .map((_, w) => w)
    .filter((w) => w > at.week && layout.weeks[w]?.sessions[at.session ?? -1]);
  return (
    <div className="relative flex shrink-0">
      {cellPart}
      <DropdownMenu open={open} onOpenChange={onOpenChange} modal={false}>
        {/* Opened by the cell: anchored under it. */}
        <DropdownMenuTrigger asChild>
          <span aria-hidden="true" tabIndex={-1} className="absolute bottom-0 left-0 size-0" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-72">
          <div className="p-1">
            <PrescriptionSets layout={layout} at={at} change={change} />
          </div>
          <DropdownMenuSeparator />
          {later.length ? (
            <DropdownMenuItem
              onSelect={() => change(layoutEdits.copyItemToWeeks(layout, at, later))}
            >
              {later.length === 1
                ? t("gym.programs.copyToWeek", { n: (later[0] ?? 0) + 1 })
                : t("gym.programs.copyToWeeksTo", {
                    first: (later[0] ?? 0) + 1,
                    last: (later.at(-1) ?? 0) + 1,
                  })}
            </DropdownMenuItem>
          ) : null}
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
  );
}
