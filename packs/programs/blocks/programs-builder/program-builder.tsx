// The coach's program builder (stage 41): weeks, sessions, blocks and items, by drag and by
// keyboard; exercises picked from the bank; typed sets; levels; notes, for coaches or shown to
// members; copying a week or a session; the working copy saved as the coach goes, with the host's
// faults shown where they are; versions, restoring one, publishing, and assigning.
//
// Built on the web base layer. It holds no rules: what a layout may hold is the host's schema
// (a refused save shows the host's words at the part it names), who may publish is the host's
// (the button is offered from what `user.me` says, and the host decides), and assigning makes
// its dates in the host. Editing is `layoutEdits` from the pack's client.
import {
  type At,
  describeSets,
  exercisesIn,
  faultsUnder,
  formatDay,
  type Item,
  type Layout,
  type Level,
  layoutEdits,
  layoutSummary,
  levelExercises,
  levelLabel,
  type Note,
  numberFrom,
  type Prescription,
  type ProgramsHooks,
  pathOf,
  type RecordOut,
  type SetTarget,
} from "@composable-os/pack-programs/client";
import { type CSSProperties, type KeyboardEvent, type ReactNode, useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "../ui-card/card.tsx";
import { Checkbox } from "../ui-checkbox/checkbox.tsx";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui-table/table.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";
import {
  ProgramsView,
  type ProgramsViewAssistantMessage,
  type ProgramsViewProps,
} from "./programs-view.tsx";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** The hooks the builder calls. */
type BuilderHooks = Pick<
  ProgramsHooks,
  | "useAssign"
  | "useBank"
  | "useClassTypes"
  | "useCreateProgram"
  | "useDraft"
  | "useExercises"
  | "useImportText"
  | "usePeople"
  | "useProgramAccess"
  | "usePrograms"
  | "usePublish"
  | "usePublishOffered"
  | "useRestoreVersion"
  | "useVersions"
  | "useWorkingCopy"
>;

interface Bank {
  byId: Map<string, RecordOut>;
  list: RecordOut[];
  /** The hooks, for a search of the whole bank on the host. */
  programs: BuilderHooks;
}

type Change = (next: Layout) => void;

const nameOf = (bank: Bank, id: string) =>
  String(bank.byId.get(id)?.values.name ?? "Unknown exercise");
const measureOf = (bank: Bank, id: string) =>
  (bank.byId.get(id)?.values.measure as string | undefined) ?? null;

/**
 * The builder as the product's admin shows it (stage 47): the list of programs, and the one
 * opened from it, with a way back. The admin passes it nothing but the hooks.
 */
export function ProgramWorkspace({
  programs,
}: {
  programs: Parameters<typeof ProgramBuilder>[0]["programs"];
}) {
  const [open, setOpen] = useState<string | null>(null);
  if (!open) return <ProgramList programs={programs} onOpen={setOpen} />;
  return (
    <div className="grid gap-4">
      <Button type="button" variant="outline" className="w-fit" onClick={() => setOpen(null)}>
        All programs
      </Button>
      <ProgramBuilder key={open} programs={programs} programId={open} />
    </div>
  );
}

/** The whole builder for one program. */
export function ProgramBuilder({
  programs,
  programId,
}: {
  programs: BuilderHooks;
  programId: string;
}) {
  const copy = programs.useWorkingCopy(programId);
  const bankQuery = programs.useBank();
  // The program's own exercises by id, so a bank larger than one page still names them.
  const ownQuery = programs.useExercises(copy.layout ? exercisesIn(copy.layout) : []);
  const [week, setWeek] = useState(0);
  if (copy.isPending || bankQuery.isPending) return <p aria-busy="true">Loading the program…</p>;
  if (copy.error || !copy.layout) return <FieldError>We could not load this program.</FieldError>;
  const list = bankQuery.data?.items ?? [];
  const byId = new Map([...list, ...(ownQuery.data?.items ?? [])].map((e) => [e.id, e]));
  const bank: Bank = { list, byId, programs };
  const layout = copy.layout;
  const current = Math.min(week, layout.weeks.length - 1);
  const summary = layoutSummary(layout);
  const missing = ownQuery.isPending ? [] : exercisesIn(layout).filter((id) => !bank.byId.has(id));

  return (
    // A wide working surface: its page header runs the page's whole width, as PageLayout's
    // fluid width does (--page-max), not centred to 80rem over a full-width grid. It must match
    // design/frames.json ("pageWidth": "fluid" on programs-builder and programs-weeks).
    <div
      className="grid gap-6"
      style={{ "--page-max": "100%" } as CSSProperties}
      data-testid="program-builder"
    >
      <header className="grid gap-2">
        <Field className="gap-2">
          <FieldLabel htmlFor="program-title">Title</FieldLabel>
          <Input
            id="program-title"
            value={copy.title}
            onChange={(e) => copy.rename(e.target.value)}
            className="text-lg font-semibold"
          />
        </Field>
        <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          <span>
            {summary.weeks} weeks · {summary.sessions} sessions · {summary.items} items
          </span>
          <SaveStatus state={copy.state} />
          <Button size="sm" variant="outline" onClick={() => void copy.saveNow()}>
            Save now
          </Button>
        </div>
        {copy.state === "refused" && copy.message ? (
          <FieldError data-testid="save-refused">Not saved: {copy.message}</FieldError>
        ) : null}
        {missing.length ? (
          <FieldError>
            {missing.length} exercise(s) in this layout are no longer in the bank.
          </FieldError>
        ) : null}
      </header>

      <WeekTabs
        layout={layout}
        current={current}
        onSelect={setWeek}
        change={copy.change}
        faults={copy.faults}
      />

      <WeekView
        layout={layout}
        week={current}
        bank={bank}
        change={copy.change}
        faults={copy.faults}
      />

      <div className="grid gap-4 md:grid-cols-2">
        <Versions
          programs={programs}
          programId={programId}
          onRestored={(l, t) => copy.reset(l, t)}
        />
        <Assign
          programs={programs}
          programId={programId}
          kind={String(copy.program?.values.kind ?? "")}
        />
      </div>
    </div>
  );
}

function SaveStatus({ state }: { state: string }) {
  const text =
    state === "saving"
      ? "Saving…"
      : state === "unsaved"
        ? "Unsaved changes"
        : state === "refused"
          ? "Not saved"
          : "Saved";
  return (
    <span aria-live="polite" data-testid="save-status" data-state={state}>
      {text}
    </span>
  );
}

function Faults({ faults, path }: { faults: ReadonlyMap<string, string>; path: string }) {
  const here = faultsUnder(faults, path);
  if (!here.length) return null;
  return (
    <FieldError className="grid gap-1" data-testid="fault">
      {here.map((m) => (
        <li key={m}>{m}</li>
      ))}
    </FieldError>
  );
}

// --- Weeks ---------------------------------------------------------------------------------------

function WeekTabs({
  layout,
  current,
  onSelect,
  change,
  faults,
}: {
  layout: Layout;
  current: number;
  onSelect: (week: number) => void;
  change: Change;
  faults: ReadonlyMap<string, string>;
}) {
  const onKey = (event: KeyboardEvent) => {
    if (event.key === "ArrowRight") onSelect(Math.min(current + 1, layout.weeks.length - 1));
    if (event.key === "ArrowLeft") onSelect(Math.max(current - 1, 0));
  };
  return (
    <nav className="grid gap-2" aria-label="Weeks">
      <div role="tablist" className="flex flex-wrap gap-1" onKeyDown={onKey}>
        {layout.weeks.map((w, i) => (
          <Button
            // biome-ignore lint/suspicious/noArrayIndexKey: weeks are positions.
            key={i}
            role="tab"
            aria-selected={i === current}
            size="sm"
            variant={
              i === current
                ? "default"
                : faultsUnder(faults, `weeks.${i}`).length
                  ? "destructive"
                  : "outline"
            }
            onClick={() => onSelect(i)}
          >
            {w.label || `Week ${i + 1}`}
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            change(layoutEdits.addWeek(layout));
            onSelect(layout.weeks.length);
          }}
        >
          Add week
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            change(layoutEdits.copyWeek(layout, current));
            onSelect(current + 1);
          }}
        >
          Copy this week
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={layout.weeks.length < 2}
          onClick={() => {
            change(layoutEdits.removeWeek(layout, current));
            onSelect(Math.max(0, current - 1));
          }}
        >
          Remove this week
        </Button>
        <Input
          aria-label="Week name"
          placeholder={`Week ${current + 1}`}
          value={layout.weeks[current]?.label ?? ""}
          onChange={(e) => change(layoutEdits.setWeekLabel(layout, current, e.target.value))}
          className="h-8 w-48"
        />
      </div>
    </nav>
  );
}

function WeekView({
  layout,
  week,
  bank,
  change,
  faults,
}: {
  layout: Layout;
  week: number;
  bank: Bank;
  change: Change;
  faults: ReadonlyMap<string, string>;
}) {
  const sessions = layout.weeks[week]?.sessions ?? [];
  return (
    <section className="grid gap-4" aria-label={`Week ${week + 1}`}>
      <Faults
        faults={new Map([...faults].filter(([p]) => p === `weeks.${week}.sessions`))}
        path={`weeks.${week}.sessions`}
      />
      {sessions.map((session, s) => (
        <SessionCard
          // biome-ignore lint/suspicious/noArrayIndexKey: sessions are positions in their week.
          key={s}
          layout={layout}
          at={{ week, session: s }}
          bank={bank}
          change={change}
          faults={faults}
          last={s === sessions.length - 1}
          title={session.name}
        />
      ))}
      <div>
        <Button variant="outline" onClick={() => change(layoutEdits.addSession(layout, week))}>
          Add session
        </Button>
      </div>
    </section>
  );
}

// --- Sessions ------------------------------------------------------------------------------------

function SessionCard({
  layout,
  at,
  bank,
  change,
  faults,
  last,
  title,
}: {
  layout: Layout;
  at: At;
  bank: Bank;
  change: Change;
  faults: ReadonlyMap<string, string>;
  last: boolean;
  title: string;
}) {
  const session = layout.weeks[at.week]?.sessions[at.session ?? 0];
  const [dragging, setDragging] = useState<{ block: number; item: number } | null>(null);
  if (!session) return null;
  const path = pathOf(at);
  const later = layout.weeks.length - at.week - 1;
  return (
    <Card data-testid="session" aria-label={`Session ${title}`}>
      <CardHeader className="grid gap-2">
        <div className="flex flex-wrap items-end gap-2">
          <Field className="gap-1 w-auto">
            <FieldLabel>Session name</FieldLabel>
            <Input
              aria-label="Session name"
              value={session.name}
              onChange={(e) => change(layoutEdits.setSession(layout, at, { name: e.target.value }))}
            />
          </Field>
          <Field className="gap-1 w-auto">
            <FieldLabel>Day</FieldLabel>
            <Select
              value={String(session.day)}
              onValueChange={(value) =>
                change(layoutEdits.setSession(layout, at, { day: Number(value) }))
              }
            >
              <SelectTrigger aria-label="Day">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DAYS.map((d, i) => (
                  <SelectItem key={d} value={String(i + 1)}>
                    {d}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field className="flex-1 gap-1">
            <FieldLabel>Focus</FieldLabel>
            <Input
              aria-label="Focus"
              value={session.focus ?? ""}
              onChange={(e) =>
                change(layoutEdits.setSession(layout, at, { focus: e.target.value }))
              }
            />
          </Field>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => change(layoutEdits.copySession(layout, at))}
          >
            Copy session
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={later === 0}
            onClick={() => {
              let next = layout;
              for (let w = at.week + 1; w < layout.weeks.length; w += 1)
                next = layoutEdits.copySession(next, at, w);
              change(next);
            }}
          >
            Copy to the {later} following week(s)
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={at.session === 0}
            onClick={() =>
              change(
                layoutEdits.moveSession(layout, at.week, at.session ?? 0, (at.session ?? 0) - 1),
              )
            }
          >
            Move up
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={last}
            onClick={() =>
              change(
                layoutEdits.moveSession(layout, at.week, at.session ?? 0, (at.session ?? 0) + 1),
              )
            }
          >
            Move down
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => change(layoutEdits.removeSession(layout, at))}
          >
            Remove session
          </Button>
        </div>
        <Faults
          faults={
            new Map([...faults].filter(([p]) => !p.includes(".blocks.") && p.startsWith(path)))
          }
          path={path}
        />
      </CardHeader>
      <CardContent className="grid gap-4">
        <Field className="gap-1">
          <FieldLabel>Warm-up</FieldLabel>
          <Textarea
            aria-label="Warm-up"
            className="min-h-16"
            value={session.warmup?.text ?? ""}
            onChange={(e) => change(layoutEdits.setWarmup(layout, at, e.target.value))}
          />
        </Field>
        {session.blocks.map((block, b) => {
          const blockAt = { ...at, block: b };
          return (
            <section
              // biome-ignore lint/suspicious/noArrayIndexKey: blocks are positions in their session.
              key={b}
              className="grid gap-3 rounded-md border p-3"
              aria-label={`Block ${block.label}`}
              data-testid="block"
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragging)
                  change(
                    layoutEdits.moveItem(
                      layout,
                      { ...at, ...dragging },
                      { block: b, item: block.items.length },
                    ),
                  );
                setDragging(null);
              }}
            >
              <div className="flex flex-wrap items-end gap-2">
                <div className="grid gap-1">
                  <FieldLabel>Block</FieldLabel>
                  <Input
                    aria-label="Block label"
                    className="w-20"
                    value={block.label}
                    onChange={(e) =>
                      change(layoutEdits.setBlock(layout, blockAt, { label: e.target.value }))
                    }
                  />
                </div>
                <div className="grid gap-1">
                  <FieldLabel>Rounds</FieldLabel>
                  <Input
                    aria-label="Rounds"
                    className="w-24"
                    inputMode="numeric"
                    value={block.rounds ?? ""}
                    onChange={(e) =>
                      change(
                        layoutEdits.setBlock(layout, blockAt, {
                          rounds: numberFrom(e.target.value) ?? null,
                        }),
                      )
                    }
                  />
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => change(layoutEdits.removeBlock(layout, blockAt))}
                >
                  Remove block
                </Button>
              </div>
              <Faults
                faults={
                  new Map(
                    [...faults].filter(
                      ([p]) => !p.includes(".items.") && p.startsWith(pathOf(blockAt)),
                    ),
                  )
                }
                path={pathOf(blockAt)}
              />
              <ol className="grid gap-3">
                {block.items.map((item, i) => (
                  <ItemEditor
                    // biome-ignore lint/suspicious/noArrayIndexKey: items are positions in their block.
                    key={i}
                    layout={layout}
                    at={{ ...blockAt, item: i }}
                    item={item}
                    bank={bank}
                    change={change}
                    faults={faults}
                    count={block.items.length}
                    onDragStart={() => setDragging({ block: b, item: i })}
                    onDrop={() => {
                      if (dragging)
                        change(
                          layoutEdits.moveItem(
                            layout,
                            { ...at, ...dragging },
                            { block: b, item: i },
                          ),
                        );
                      setDragging(null);
                    }}
                  />
                ))}
              </ol>
              <ExercisePicker
                bank={bank}
                label={`Add an item to block ${block.label}`}
                onPick={(id) =>
                  change(layoutEdits.addItem(layout, blockAt, id, measureOf(bank, id)))
                }
              />
              <NotesEditor
                notes={block.notes ?? []}
                onAdd={(text, members) =>
                  change(layoutEdits.addNote(layout, blockAt, text, members))
                }
                onChange={(index, note) =>
                  change(layoutEdits.setNote(layout, blockAt, index, note))
                }
              />
            </section>
          );
        })}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => change(layoutEdits.addBlock(layout, at))}>
            Add block
          </Button>
        </div>
        <NotesEditor
          notes={session.notes ?? []}
          onAdd={(text, members) => change(layoutEdits.addNote(layout, at, text, members))}
          onChange={(index, note) => change(layoutEdits.setNote(layout, at, index, note))}
        />
      </CardContent>
    </Card>
  );
}

// --- Items ---------------------------------------------------------------------------------------

function ItemEditor({
  layout,
  at,
  item,
  bank,
  change,
  faults,
  count,
  onDragStart,
  onDrop,
}: {
  layout: Layout;
  at: At;
  item: Item;
  bank: Bank;
  change: Change;
  faults: ReadonlyMap<string, string>;
  count: number;
  onDragStart: () => void;
  onDrop: () => void;
}) {
  const index = at.item ?? 0;
  const moveTo = (to: number) =>
    change(layoutEdits.moveItem(layout, at, { block: at.block ?? 0, item: to }));
  const onKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!event.altKey) return;
    if (event.key === "ArrowUp" && index > 0) {
      event.preventDefault();
      moveTo(index - 1);
    }
    if (event.key === "ArrowDown" && index < count - 1) {
      event.preventDefault();
      moveTo(index + 1);
    }
  };
  return (
    <li
      draggable
      onDragStart={(e) => {
        e.stopPropagation();
        onDragStart();
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.stopPropagation();
        onDrop();
      }}
      className="grid gap-2 rounded-md bg-muted/40 p-3"
      data-testid="item"
      data-label={item.label}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="ghost"
          size="icon-xs"
          onKeyDown={onKey}
          className="cursor-grab select-none text-muted-foreground"
          aria-label={`Move item ${item.label}: drag it, or Alt and the arrow keys`}
        >
          ⠿
        </Button>
        <Input
          aria-label="Item label"
          className="h-8 w-20"
          value={item.label}
          onChange={(e) => change(layoutEdits.setItemLabel(layout, at, e.target.value))}
        />
        <Select
          value={item.kind}
          onValueChange={(value) =>
            change(layoutEdits.setItemKind(layout, at, value as Item["kind"]))
          }
        >
          <SelectTrigger aria-label="For" size="sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">For everyone</SelectItem>
            <SelectItem value="levels">With levels</SelectItem>
          </SelectContent>
        </Select>
        <Button size="xs" variant="ghost" disabled={index === 0} onClick={() => moveTo(index - 1)}>
          Up
        </Button>
        <Button
          size="xs"
          variant="ghost"
          disabled={index === count - 1}
          onClick={() => moveTo(index + 1)}
        >
          Down
        </Button>
        <Button
          size="xs"
          variant="ghost"
          onClick={() => change(layoutEdits.removeItem(layout, at))}
        >
          Remove
        </Button>
      </div>
      <Faults faults={faults} path={pathOf(at)} />
      {item.kind === "all" ? (
        <div className="grid gap-2">
          {item.exercises.map((p, e) => (
            <PrescriptionEditor
              // biome-ignore lint/suspicious/noArrayIndexKey: exercises are positions in their item.
              key={e}
              layout={layout}
              at={{ ...at, exercise: e }}
              prescription={p}
              bank={bank}
              change={change}
              removable={item.exercises.length > 1}
            />
          ))}
          <ExercisePicker
            bank={bank}
            label="Add an exercise done together"
            compact
            onPick={(id) => change(layoutEdits.addExercise(layout, at, id, measureOf(bank, id)))}
          />
        </div>
      ) : (
        <>
          <div className="grid gap-2" data-testid="everyone">
            {(item.exercises ?? []).map((p, e) => (
              <PrescriptionEditor
                // biome-ignore lint/suspicious/noArrayIndexKey: exercises are positions in their item.
                key={e}
                layout={layout}
                at={{ ...at, everyone: true, exercise: e }}
                prescription={p}
                bank={bank}
                change={change}
                removable
              />
            ))}
            <ExercisePicker
              bank={bank}
              label="Add an exercise for everyone, beside the levels"
              compact
              onPick={(id) =>
                change(
                  layoutEdits.addExercise(
                    layout,
                    { ...at, everyone: true },
                    id,
                    measureOf(bank, id),
                  ),
                )
              }
            />
          </div>
          <LevelsEditor layout={layout} at={at} levels={item.levels} bank={bank} change={change} />
        </>
      )}
      <NotesEditor
        notes={item.notes ?? []}
        onAdd={(text, members) => change(layoutEdits.addNote(layout, at, text, members))}
        onChange={(i, note) => change(layoutEdits.setNote(layout, at, i, note))}
      />
    </li>
  );
}

function LevelsEditor({
  layout,
  at,
  levels,
  bank,
  change,
}: {
  layout: Layout;
  at: At;
  levels: Level[];
  bank: Bank;
  change: Change;
}) {
  const used = new Set(levels.map((l) => l.level));
  return (
    <div className="grid gap-3">
      {levels.map((level, l) => {
        const levelAt = { ...at, level: l };
        const exercises = levelExercises(level);
        return (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: levels are positions in their item.
            key={l}
            className="grid gap-2 border-l-2 pl-3"
            data-testid="level"
            data-level={level.level}
            title={levelLabel(level)}
          >
            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={String(level.level)}
                onValueChange={(value) =>
                  change(layoutEdits.setLevelNumber(layout, levelAt, Number(value)))
                }
              >
                <SelectTrigger aria-label="Level" size="sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <SelectItem
                      key={n}
                      value={String(n)}
                      disabled={n !== level.level && used.has(n)}
                    >
                      Level {n}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={level.mode}
                onValueChange={(value) =>
                  change(layoutEdits.setLevelMode(layout, levelAt, value as Level["mode"]))
                }
              >
                <SelectTrigger aria-label="Done as" size="sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="one">One exercise</SelectItem>
                  <SelectItem value="together" disabled={exercises.length < 2}>
                    Together
                  </SelectItem>
                  <SelectItem value="alternatives" disabled={exercises.length < 2}>
                    One of these
                  </SelectItem>
                </SelectContent>
              </Select>
              <Button
                size="xs"
                variant="ghost"
                onClick={() => change(layoutEdits.removeLevel(layout, levelAt))}
              >
                Remove level
              </Button>
            </div>
            {exercises.map((p, e) => (
              <PrescriptionEditor
                // biome-ignore lint/suspicious/noArrayIndexKey: exercises are positions in their level.
                key={e}
                layout={layout}
                at={{ ...levelAt, exercise: e }}
                prescription={p}
                bank={bank}
                change={change}
                removable={exercises.length > 1}
              />
            ))}
            <ExercisePicker
              bank={bank}
              compact
              label={`Add another exercise to level ${level.level}`}
              onPick={(id) =>
                change(layoutEdits.addExercise(layout, levelAt, id, measureOf(bank, id)))
              }
            />
          </div>
        );
      })}
      {levels.length < 5 ? (
        <ExercisePicker
          bank={bank}
          label="Add a level"
          onPick={(id) => change(layoutEdits.addLevel(layout, at, id, measureOf(bank, id)))}
        />
      ) : null}
    </div>
  );
}

function PrescriptionEditor({
  layout,
  at,
  prescription,
  bank,
  change,
  removable,
}: {
  layout: Layout;
  at: At;
  prescription: Prescription;
  bank: Bank;
  change: Change;
  removable: boolean;
}) {
  const [swapping, setSwapping] = useState(false);
  return (
    <div className="grid gap-2 rounded-md border bg-background p-2" data-testid="prescription">
      <div className="flex flex-wrap items-center gap-2">
        <strong className="text-sm">{nameOf(bank, prescription.exercise)}</strong>
        <span className="text-xs text-muted-foreground">{describeSets(prescription.sets)}</span>
        <Button size="xs" variant="ghost" onClick={() => setSwapping(!swapping)}>
          Swap
        </Button>
        {removable ? (
          <Button
            size="xs"
            variant="ghost"
            onClick={() => change(layoutEdits.removeExercise(layout, at))}
          >
            Remove
          </Button>
        ) : null}
      </div>
      {swapping ? (
        <ExercisePicker
          bank={bank}
          compact
          label="Swap for"
          onPick={(id) => {
            change(layoutEdits.swapExercise(layout, at, id));
            setSwapping(false);
          }}
        />
      ) : null}
      <SetsEditor layout={layout} at={at} sets={prescription.sets} change={change} />
      <Input
        aria-label="Coach's words beside the numbers"
        placeholder="In your words: legs as straight as possible"
        value={prescription.note ?? ""}
        onChange={(e) => change(layoutEdits.setPrescriptionNote(layout, at, e.target.value))}
        className="h-8 text-sm"
      />
    </div>
  );
}

function SetsEditor({
  layout,
  at,
  sets,
  change,
}: {
  layout: Layout;
  at: At;
  sets: SetTarget[];
  change: Change;
}) {
  const field = (set: number, key: string, value: string) =>
    change(
      layoutEdits.setSet(layout, { ...at, set }, {
        [key]: key === "tempo" ? value.toUpperCase() : numberFrom(value),
      } as Partial<SetTarget>),
    );
  return (
    <Table className="text-sm" data-testid="sets">
      <TableHeader className="text-xs text-muted-foreground">
        <TableRow>
          <TableHead className="text-left font-normal">Set</TableHead>
          <TableHead className="text-left font-normal">Kind</TableHead>
          <TableHead className="text-left font-normal">Reps / seconds</TableHead>
          <TableHead className="text-left font-normal">Load (kg)</TableHead>
          <TableHead className="text-left font-normal">Tempo</TableHead>
          <TableHead className="text-left font-normal">Rest (s)</TableHead>
          <TableHead />
        </TableRow>
      </TableHeader>
      <TableBody>
        {sets.map((set, s) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: sets are positions.
          <TableRow key={s}>
            <TableCell className="pr-2">{s + 1}</TableCell>
            <TableCell className="pr-2">
              <Select
                value={set.kind}
                onValueChange={(value) =>
                  change(
                    layoutEdits.setSet(
                      layout,
                      { ...at, set: s },
                      { kind: value as SetTarget["kind"] },
                    ),
                  )
                }
              >
                <SelectTrigger aria-label={`Set ${s + 1} kind`} size="sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="reps">Reps</SelectItem>
                  <SelectItem value="time">Time</SelectItem>
                  <SelectItem value="hold">Hold</SelectItem>
                </SelectContent>
              </Select>
            </TableCell>
            <TableCell className="pr-2">
              {set.kind === "reps" ? (
                <span className="flex items-center gap-1">
                  <Input
                    aria-label={`Set ${s + 1} reps`}
                    className="h-8 w-14"
                    inputMode="numeric"
                    value={set.reps}
                    onChange={(e) => field(s, "reps", e.target.value)}
                  />
                  to
                  <Input
                    aria-label={`Set ${s + 1} up to reps`}
                    className="h-8 w-14"
                    inputMode="numeric"
                    value={set.repsMax ?? ""}
                    onChange={(e) => field(s, "repsMax", e.target.value)}
                  />
                </span>
              ) : (
                <span className="flex items-center gap-1">
                  <Input
                    aria-label={`Set ${s + 1} seconds`}
                    className="h-8 w-16"
                    inputMode="numeric"
                    value={set.seconds}
                    onChange={(e) => field(s, "seconds", e.target.value)}
                  />
                  {set.kind === "hold" ? (
                    <>
                      ×
                      <Input
                        aria-label={`Set ${s + 1} holds`}
                        className="h-8 w-12"
                        inputMode="numeric"
                        value={set.holds ?? ""}
                        onChange={(e) => field(s, "holds", e.target.value)}
                      />
                    </>
                  ) : null}
                </span>
              )}
            </TableCell>
            <TableCell className="pr-2">
              <Input
                aria-label={`Set ${s + 1} load`}
                className="h-8 w-16"
                inputMode="decimal"
                value={set.load ?? ""}
                onChange={(e) => field(s, "load", e.target.value)}
              />
            </TableCell>
            <TableCell className="pr-2">
              {set.kind === "reps" ? (
                <Input
                  aria-label={`Set ${s + 1} tempo`}
                  className="h-8 w-16"
                  maxLength={4}
                  value={set.tempo ?? ""}
                  onChange={(e) => field(s, "tempo", e.target.value)}
                />
              ) : null}
            </TableCell>
            <TableCell className="pr-2">
              <Input
                aria-label={`Set ${s + 1} rest`}
                className="h-8 w-16"
                inputMode="numeric"
                value={set.rest ?? ""}
                onChange={(e) => field(s, "rest", e.target.value)}
              />
            </TableCell>
            <TableCell>
              <Button
                size="xs"
                variant="ghost"
                aria-label={`Remove set ${s + 1}`}
                onClick={() => change(layoutEdits.removeSet(layout, { ...at, set: s }))}
              >
                ×
              </Button>
            </TableCell>
          </TableRow>
        ))}
        <TableRow>
          <TableCell colSpan={7}>
            <Button
              size="xs"
              variant="outline"
              onClick={() => change(layoutEdits.addSet(layout, at))}
            >
              Add set
            </Button>
          </TableCell>
        </TableRow>
      </TableBody>
    </Table>
  );
}

// --- Picking from the bank, notes --------------------------------------------------------------------

/** A search over the bank: type, then pick with a click, or Enter for the first match. */
export function ExercisePicker({
  bank,
  label,
  onPick,
  compact,
}: {
  bank: Bank;
  label: string;
  onPick: (exerciseId: string) => void;
  compact?: boolean;
}) {
  const [search, setSearch] = useState("");
  const words = search.trim().toLowerCase();
  // The host searches the whole bank; until it answers, the page already loaded is searched.
  const found = bank.programs.useBank(words);
  const matches = words
    ? (
        found.data?.items ??
        bank.list.filter((e) =>
          String(e.values.name ?? "")
            .toLowerCase()
            .includes(words),
        )
      ).slice(0, 8)
    : [];
  const pick = (id: string) => {
    onPick(id);
    setSearch("");
  };
  return (
    <div className="grid gap-1">
      <Input
        aria-label={label}
        placeholder={`${label}: search the bank`}
        className={compact ? "h-8 text-sm" : ""}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && matches[0]) {
            e.preventDefault();
            pick(matches[0].id);
          }
          if (e.key === "Escape") setSearch("");
        }}
      />
      {matches.length ? (
        <ul className="flex flex-wrap gap-1" aria-label="Matching exercises">
          {matches.map((e) => (
            <li key={e.id}>
              <Button size="xs" variant="secondary" onClick={() => pick(e.id)}>
                {String(e.values.name)}
              </Button>
            </li>
          ))}
        </ul>
      ) : words ? (
        <p className="text-xs text-muted-foreground">
          No exercise in the bank matches. Add it to the bank first.
        </p>
      ) : null}
    </div>
  );
}

function NotesEditor({
  notes,
  onAdd,
  onChange,
}: {
  notes: Note[];
  onAdd: (text: string, members: boolean) => void;
  onChange: (index: number, note: Note | null) => void;
}) {
  const [text, setText] = useState("");
  const [members, setMembers] = useState(false);
  const id = useId();
  return (
    <div className="grid gap-1 text-sm">
      {notes.map((note, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: notes are positions.
        <div key={i} className="flex items-center gap-2" data-testid="note">
          <Input
            aria-label={`Note ${i + 1}`}
            className="h-8 flex-1 text-sm"
            value={note.text}
            onChange={(e) => onChange(i, { ...note, text: e.target.value })}
          />
          <Field orientation="horizontal" className="w-auto gap-1">
            <Checkbox
              id={`${id}-members-${i}`}
              checked={Boolean(note.members)}
              onCheckedChange={(on) => onChange(i, { ...note, members: on === true })}
            />
            <FieldLabel htmlFor={`${id}-members-${i}`} className="font-normal text-xs">
              Shown to members
            </FieldLabel>
          </Field>
          <Button size="xs" variant="ghost" onClick={() => onChange(i, null)}>
            ×
          </Button>
        </div>
      ))}
      <div className="flex items-center gap-2">
        <Input
          aria-label="New note"
          placeholder="A note (for coaches unless shown to members)"
          className="h-8 flex-1 text-sm"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && text.trim()) {
              onAdd(text.trim(), members);
              setText("");
            }
          }}
        />
        <Field orientation="horizontal" className="w-auto gap-1">
          <Checkbox
            id={`${id}-members`}
            checked={members}
            onCheckedChange={(on) => setMembers(on === true)}
          />
          <FieldLabel htmlFor={`${id}-members`} className="font-normal text-xs">
            Shown to members
          </FieldLabel>
        </Field>
        <Button
          size="xs"
          variant="outline"
          disabled={!text.trim()}
          onClick={() => {
            onAdd(text.trim(), members);
            setText("");
          }}
        >
          Add note
        </Button>
      </div>
    </div>
  );
}

// --- Versions, publishing and assigning ----------------------------------------------------------

function Versions({
  programs,
  programId,
  onRestored,
}: {
  programs: BuilderHooks;
  programId: string;
  onRestored: (layout: Layout, title?: string) => void;
}) {
  const versions = programs.useVersions(programId);
  const offered = programs.usePublishOffered(programId);
  const publish = programs.usePublish();
  const restore = programs.useRestoreVersion();
  const [note, setNote] = useState("");
  const [said, setSaid] = useState<string | null>(null);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Versions</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        {offered ? (
          <div className="flex flex-wrap gap-2">
            <Input
              aria-label="What changed"
              placeholder="What changed (optional)"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="h-9 flex-1"
            />
            <Button
              disabled={publish.isPending}
              onClick={async () => {
                try {
                  const out = await publish.mutateAsync({
                    object: "programs.program",
                    id: programId,
                    ...(note.trim() ? { note: note.trim() } : {}),
                  });
                  setSaid(`Published as version ${out.version}.`);
                  setNote("");
                  versions.refetch?.();
                } catch (error) {
                  setSaid((error as { message?: string }).message ?? "Not published.");
                }
              }}
            >
              Publish
            </Button>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            A person who may publish programs publishes this working copy.
          </p>
        )}
        {said ? (
          <p aria-live="polite" className="text-sm" data-testid="publish-said">
            {said}
          </p>
        ) : null}
        <ul className="grid gap-1 text-sm" aria-label="Published versions">
          {(versions.data?.items ?? []).map((v) => (
            <li key={v.version} className="flex items-center gap-2">
              <span>
                Version {v.version}
                {v.current ? " (what people are given)" : ""} · {formatDay(v.publishedAt)}
                {v.note ? ` · ${v.note}` : ""}
              </span>
              <Button
                size="xs"
                variant="ghost"
                disabled={restore.isPending}
                onClick={async () => {
                  const out = await restore.mutateAsync({
                    object: "programs.program",
                    id: programId,
                    version: v.version,
                  });
                  onRestored(
                    out.record.values.layout as Layout,
                    String(out.record.values.title ?? ""),
                  );
                  setSaid(
                    `Version ${v.version} restored into the working copy. Publish to give it to people.`,
                  );
                }}
              >
                Restore
              </Button>
            </li>
          ))}
          {versions.data && !versions.data.items.length ? <li>Not published yet.</li> : null}
        </ul>
      </CardContent>
    </Card>
  );
}

/**
 * Assigning the published version: a client program to a person, another kind to a person or a
 * class type. Whom a coach may assign to is the host's (the clients they look after, ADR 1001).
 */
function Assign({
  programs,
  programId,
  kind,
}: {
  programs: BuilderHooks;
  programId: string;
  kind: string;
}) {
  // A client program is for a person: no class type is offered (nor read) for one.
  const forClasses = kind !== "client";
  const [search, setSearch] = useState("");
  const [person, setPerson] = useState<{ id: string; name: string } | null>(null);
  const [classType, setClassType] = useState("");
  const [startDate, setStartDate] = useState("");
  const [said, setSaid] = useState<string | null>(null);
  const people = programs.usePeople(search);
  const classTypes = programs.useClassTypes(forClasses);
  const assign = programs.useAssign();
  return (
    <Card>
      <CardHeader>
        <CardTitle>Assign</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3 text-sm">
        <Field className="gap-1">
          <FieldLabel htmlFor="assign-person">A client</FieldLabel>
          <Input
            id="assign-person"
            placeholder="Search people"
            value={person ? person.name : search}
            onChange={(e) => {
              setPerson(null);
              setSearch(e.target.value);
            }}
          />
          {!person && people.data?.items.length ? (
            <ul className="flex flex-wrap gap-1">
              {people.data.items.map((p) => (
                <li key={p.id}>
                  <Button
                    size="xs"
                    variant="secondary"
                    onClick={() => {
                      setPerson({ id: p.id, name: p.name ?? p.email ?? p.id });
                      setClassType("");
                    }}
                  >
                    {p.name ?? p.email ?? p.id}
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
        </Field>
        {forClasses ? (
          <Field className="gap-1">
            <FieldLabel htmlFor="assign-class">Or a class type</FieldLabel>
            <Select
              value={classType}
              onValueChange={(value) => {
                setClassType(value);
                setPerson(null);
              }}
              none="None"
            >
              <SelectTrigger id="assign-class">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(classTypes.data?.items ?? []).map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {String(c.values.name ?? c.id)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        ) : null}
        <Field className="gap-1">
          <FieldLabel htmlFor="assign-start">Starts</FieldLabel>
          <Input
            id="assign-start"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
        </Field>
        <Button
          disabled={assign.isPending || !startDate || (!person && !classType)}
          onClick={async () => {
            try {
              const out = await assign.mutateAsync({
                programId,
                startDate,
                ...(person ? { personId: person.id } : { classTypeId: classType }),
              });
              setSaid(
                `Assigned version ${out.programVersion}: ${out.sessions} sessions from ${out.startDate} to ${out.endDate}.`,
              );
            } catch (error) {
              setSaid((error as { message?: string }).message ?? "Not assigned.");
            }
          }}
        >
          Assign the published version
        </Button>
        {said ? (
          <p aria-live="polite" data-testid="assign-said">
            {said}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

/** A program's kind as the list says it. */
const KIND_WORDS: Record<string, string> = {
  class: "Class program",
  client: "Personal program",
  course: "Course",
};

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** "8 weeks · 3 sessions a week": a program's length from its layout. */
function lengthOf(layout: unknown): string {
  const weeks = (layout as Layout | undefined)?.weeks;
  if (!Array.isArray(weeks) || weeks.length === 0) return "No weeks yet";
  const most = Math.max(...weeks.map((w) => w.sessions.length));
  return `${count(weeks.length, "week")} · ${count(most, "session")} a week`;
}

/**
 * The Programs list's props from the host's programs: drafts to finish, published ones running,
 * each opened by its line.
 */
export function programsProps(
  items: readonly RecordOut[],
  onOpen: (programId: string) => void,
): Pick<ProgramsViewProps, "empty" | "programLines" | "programLines2" | "phones" | "phones2"> {
  const lineOf = (p: RecordOut) => {
    const version = Number(p.values.publishedVersion ?? 0);
    const press = { onClick: () => onOpen(p.id), "data-testid": `program-${p.id}` };
    return {
      id: p.id,
      title: String(p.values.title ?? "") || "Untitled program",
      types: KIND_WORDS[String(p.values.kind)] ?? "Program",
      summary: lengthOf(p.values.layout),
      // The host does not say who made a program yet: the column is left empty.
      who: "",
      state: version ? `Version ${version}` : "Draft",
      tone: "plain" as const,
      programLinePress: { rootPress: press },
      programLinePhonePress: { rootPress: press },
    };
  };
  const drafts = items.filter((p) => !p.values.publishedVersion).map(lineOf);
  const running = items.filter((p) => p.values.publishedVersion).map(lineOf);
  return {
    empty: items.length === 0,
    programLines: drafts,
    programLines2: running,
    phones: drafts,
    phones2: running,
  };
}

/**
 * The Programs page (ProgramsView, gym.figcraft#162329): drafts to finish and programs running,
 * a new one started untitled. What the person may draft or import is below it, not designed yet;
 * a drafted program is told in the assistant panel with a way to open it.
 */
export function ProgramList({
  programs,
  onOpen,
}: {
  programs: BuilderHooks;
  onOpen: (programId: string) => void;
}): ReactNode {
  const list = programs.usePrograms();
  const create = programs.useCreateProgram();
  const draft = programs.useDraft();
  const importText = programs.useImportText();
  // What the host lets this person do (ADR 1001): a coach starts client programs, and neither
  // drafts nor imports; staff do all three.
  const may = programs.useProgramAccess([]);
  const [brief, setBrief] = useState("");
  const [ask, setAsk] = useState("");
  const [talk, setTalk] = useState<ProgramsViewAssistantMessage[]>([]);
  const [text, setText] = useState("");
  const [unread, setUnread] = useState<{ line: number; text: string; reason: string }[]>([]);
  const startDraft = async (said: string) => {
    const out = await draft.mutateAsync({ brief: said });
    setTalk((was) => [
      ...was,
      { id: `you-${was.length}`, from: "you", message: said, buttons: [] },
      {
        id: `draft-${out.programId}`,
        from: "assistant",
        message: `The draft is ${count(out.weeks, "week")} and ${count(out.sessions, "session")}.`,
        buttons: [
          {
            id: out.programId,
            program: out.title,
            openProgramPress: { onClick: () => onOpen(out.programId) },
          },
        ],
      },
    ]);
  };
  return (
    <div className="grid gap-4" data-testid="program-list">
      <ProgramsView
        {...programsProps(list.data?.items ?? [], onOpen)}
        assistant={talk.length > 0}
        assistantMessages={talk}
        newProgramPress={{
          hidden: !may.create,
          disabled: create.isPending,
          onClick: async () => {
            const out = await create.mutateAsync({
              object: "programs.program",
              values: {
                title: "Untitled program",
                kind: "client",
                layout: { weeks: [{ sessions: [] }] },
              },
            });
            onOpen(out.id);
          },
        }}
        inputInput={{
          value: ask,
          disabled: draft.isPending,
          onChange: (e) => setAsk(e.target.value),
          onKeyDown: async (e) => {
            if (e.key !== "Enter" || ask.trim().length < 3) return;
            const said = ask.trim();
            setAsk("");
            await startDraft(said);
          },
        }}
      />
      {/* Under the view, inside its body's padding (the page gives none around a designed screen). */}
      {may.draft ? (
        <div className="flex flex-wrap gap-2 px-6">
          <Input
            aria-label="Brief for a draft"
            placeholder="A brief: 12 weeks of handstands, 3 sessions a week"
            value={brief}
            onChange={(e) => setBrief(e.target.value)}
            className="max-w-md"
          />
          <Button
            variant="outline"
            disabled={brief.trim().length < 3 || draft.isPending}
            onClick={async () => {
              const said = brief.trim();
              setBrief("");
              await startDraft(said);
            }}
          >
            Draft from the bank
          </Button>
        </div>
      ) : null}
      {may.importText ? (
        <div className="grid gap-2 px-6 pb-8">
          <Field className="gap-2">
            <FieldLabel htmlFor="import-text">Paste a program</FieldLabel>
            <Textarea
              id="import-text"
              className="min-h-32 font-mono text-xs"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </Field>
          <div>
            <Button
              variant="outline"
              disabled={!text.trim() || importText.isPending}
              onClick={async () => {
                const out = await importText.mutateAsync({ text });
                setUnread(out.unread);
                if (out.programId) onOpen(out.programId);
              }}
            >
              Import
            </Button>
          </div>
          {unread.length ? (
            <ul className="grid gap-1 text-sm" aria-label="Lines not read">
              {unread.map((u) => (
                <li key={`${u.line}-${u.text}`}>
                  {u.line ? `Line ${u.line}: ` : ""}
                  <code>{u.text}</code> ({u.reason})
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
