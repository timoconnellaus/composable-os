// The gym's phases as labels (stage 93 step 21, decision 47, ADR 1300), drawn as gym.figcraft's
// Programs page, "Class builder": "Phases, the picker", "Phases, the editor" and "The phase menu",
// from the parts in "Class builder parts" (PhaseLabel, PhaseOption, ColourSwatch, PhaseEditor).
// One list for the gym, like labels: a phase tile picks one (PhasePicker), a phase is changed once
// for every program (PhaseEditor), and a tile's menu changes that run of weeks (PhaseMenu).
//
// Each opens where it is placed: the caller puts it inside the tile it belongs to (an element that
// is `relative`), and it opens under the tile's bottom left, as AnchoredMenu does. It holds no
// rules: a phase's name, colour and use are the host's (`phaseList`, `record.create`/`update` on
// `programs.phase`, `phaseDelete`, which refuses deleting one in use without its replacement), and
// what the menu does to the weeks is the client's pure functions.

import {
  changeWords,
  duplicatePhaseAfter,
  type Layout,
  MAX_WEEKS,
  makeWeekDifferent,
  movePhaseRun,
  type ProgramsHooks,
  phasePublishedHolders,
  removePhaseRun,
  setPhaseLength,
  weekTiles,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { CheckIcon, ChevronLeftIcon, PencilIcon } from "lucide-react";
import { type ComponentProps, type CSSProperties, type ReactNode, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "../ui-dropdown-menu/dropdown-menu.tsx";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { Popover, PopoverAnchor, PopoverContent } from "../ui-popover/popover.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";
import { cn } from "../ui-utils/utils.ts";
import { useShown } from "./class-session.tsx";

/** One of the gym's phases, as `x.programs.phaseList` gives it. */
export interface PhaseInfo {
  id: string;
  name: string;
  colour: string | null;
  purpose?: string | null;
  /** How many programs' working copies use it. */
  programs?: number;
}

/** The hooks the phase parts call. */
export type PhaseHooks = Pick<ProgramsHooks, "usePhases" | "useSavePhase" | "useDeletePhase">;

// --- A phase's colour --------------------------------------------------------------------------------

/** The theme's colour for a phase's colour: the shared parts' kind colours, and grey. */
const KIND: Record<string, string> = {
  sky: "var(--kind-sky)",
  emerald: "var(--kind-emerald)",
  violet: "var(--kind-violet)",
  amber: "var(--kind-amber)",
  rose: "var(--kind-rose)",
  teal: "var(--kind-teal)",
  orange: "var(--kind-orange)",
  indigo: "var(--kind-indigo)",
  grey: "var(--muted-foreground)",
};

/** A phase's colour as the theme's colour (a phase with none, or none known, is grey). */
export function phaseColour(colour: string | null | undefined): string {
  return KIND[colour ?? ""] ?? (KIND.grey as string);
}

/** A colour at a share of its strength over what is under it, as the parts' tints are drawn. */
const tint = (colour: string | null | undefined, percent: number) =>
  `color-mix(in oklab, ${phaseColour(colour)} ${percent}%, transparent)`;

/** A phase's ground: its colour as a tint (the parts' `tint` layer). */
export function phaseTint(colour: string | null | undefined, percent: number): CSSProperties {
  return { backgroundColor: tint(colour, percent) };
}

/**
 * A repeat's stripes (RepeatCell, WeekRow kind=repeat): the phase's colour as a tint with diagonal
 * lines over it, each at its own strength.
 */
export function phaseStripes(
  colour: string | null | undefined,
  ground: number,
  lines: number,
): CSSProperties {
  return {
    backgroundColor: tint(colour, ground),
    backgroundImage: `repeating-linear-gradient(135deg, ${tint(colour, lines)} 0 2.5px, transparent 2.5px 10px)`,
  };
}

/** The colours the editor offers, in the design's order; the phase's own is kept if it is another. */
const SWATCHES = ["sky", "amber", "violet", "emerald", "rose", "teal"] as const;

/** 1 to n, for a list of numbers to pick from. */
export const counting = (n: number) => Array.from({ length: Math.max(0, n) }, (_, i) => i + 1);

/** A colour's name, as a swatch and the phase menu say it. */
const colourName = (colour: string | null | undefined) =>
  t(`gym.classBuilder.colour.${colour && KIND[colour] ? colour : "grey"}`);

/** How many programs use a phase: `1 program`, `4 programs`. */
const programsWords = (n: number) =>
  t(n === 1 ? "gym.classBuilder.oneProgram" : "gym.classBuilder.manyPrograms", { n });

/** The phases, as `x.programs.phaseList` gives them. */
export function usePhaseList(
  programs: Pick<ProgramsHooks, "usePhases">,
  /** Asked only of whoever may read them: a coach, who writes one person's programs, reads none. */
  enabled = true,
): PhaseInfo[] {
  return programs.usePhases(enabled).data?.phases ?? [];
}

// --- PhaseLabel --------------------------------------------------------------------------------------

/** The design's PhaseLabel: a phase's name on its colour, with how many programs use it. */
export function PhaseLabel({
  name,
  colour,
  count,
  className,
  style,
}: {
  name: string;
  colour: string | null | undefined;
  count?: string;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div
      className={cn(
        "flex min-w-0 items-center gap-2 overflow-hidden rounded-md px-2.5 py-1.5",
        className,
      )}
      style={{ ...phaseTint(colour, 32), ...style }}
    >
      <span className="min-w-0 flex-1 truncate text-left text-[13px] leading-[18px] font-semibold text-foreground">
        {name}
      </span>
      {count && <span className="shrink-0 text-xs text-foreground">{count}</span>}
    </div>
  );
}

/** Where a panel opens: under the bottom left of the tile it is placed in (an anchor's props given). */
function TileAnchor(props: ComponentProps<"span">) {
  return (
    <span
      aria-hidden="true"
      tabIndex={-1}
      {...props}
      className="pointer-events-none absolute bottom-0 left-0 size-0"
    />
  );
}

/** The box the picker and the editor open in, the size the design draws them. */
function PanelPopover({
  onClose,
  className,
  focusFirst = true,
  children,
}: {
  onClose: () => void;
  className?: string;
  /** Whether opening puts the focus on its first control (the picker's search). */
  focusFirst?: boolean;
  children: ReactNode;
}) {
  return (
    <Popover open onOpenChange={(open) => !open && onClose()}>
      <PopoverAnchor asChild>
        <TileAnchor />
      </PopoverAnchor>
      <PopoverContent
        align="start"
        className={cn("w-80 p-1", className)}
        onOpenAutoFocus={focusFirst ? undefined : (e) => e.preventDefault()}
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}

// --- PhasePicker -------------------------------------------------------------------------------------

/**
 * "Phases, the picker": the gym's phases to pick for a tile, the one it has ticked, each with how
 * many programs use it and a pencil that opens it in the editor, a search, and "Create a phase"
 * (named from the search, then picked).
 */
export function PhasePicker({
  programs,
  value,
  onPick,
  onClose,
}: {
  programs: PhaseHooks;
  /** The phase the tile has. */
  value?: string;
  onPick: (phaseId: string) => void;
  onClose: () => void;
}) {
  const phases = usePhaseList(programs);
  const [query, setQuery] = useState("");
  // undefined: the list; null: a new phase; an id: that phase in the editor.
  const [editing, setEditing] = useState<string | null | undefined>(useShown().phaseEditing);
  const said = query.trim().toLowerCase();
  const shown = said ? phases.filter((p) => p.name.toLowerCase().includes(said)) : phases;
  return (
    <PanelPopover onClose={onClose} className={editing === undefined ? "w-80" : "w-84"}>
      {editing !== undefined ? (
        <PhaseEditorBody
          programs={programs}
          phases={phases}
          phaseId={editing ?? undefined}
          name={editing === null ? query.trim() : undefined}
          onDone={(saved) => {
            setEditing(undefined);
            if (editing === null && saved) onPick(saved);
          }}
        />
      ) : (
        <div className="flex flex-col gap-1" data-testid="phase-picker">
          <div className="px-2 py-1.5 text-sm font-medium text-foreground">
            {t("gym.programs.phase")}
          </div>
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("gym.classBuilder.phaseSearch")}
            aria-label={t("gym.classBuilder.phaseSearch")}
          />
          <ul className="flex flex-col gap-1">
            {shown.map((phase) => (
              <li key={phase.id} className="flex items-center gap-2">
                <span className="flex size-5 shrink-0 items-center justify-center">
                  {phase.id === value && <CheckIcon className="size-4 text-foreground" />}
                </span>
                <Button
                  variant="ghost"
                  className="h-auto min-w-0 flex-1 p-0 hover:bg-transparent"
                  onClick={() => {
                    onPick(phase.id);
                    onClose();
                  }}
                >
                  <PhaseLabel
                    className="flex-1 hover:brightness-95"
                    name={phase.name}
                    colour={phase.colour}
                    count={programsWords(phase.programs ?? 0)}
                  />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t("gym.classBuilder.editPhase", { name: phase.name })}
                  onClick={() => setEditing(phase.id)}
                >
                  <PencilIcon />
                </Button>
              </li>
            ))}
          </ul>
          <Button variant="secondary" className="w-full" onClick={() => setEditing(null)}>
            {t("gym.classBuilder.createPhase")}
          </Button>
        </div>
      )}
    </PanelPopover>
  );
}

// --- PhaseEditor -------------------------------------------------------------------------------------

/**
 * "Phases, the editor": one of the gym's phases changed for every program (its name, what it's for
 * and its colour), or a new one made; deleting one programs use names the phase that replaces it.
 * Opened on its own it opens under the tile it is placed in; the picker and the menu open it in
 * their own box.
 */
export function PhaseEditor({
  programs,
  phaseId,
  onDone,
}: {
  programs: PhaseHooks;
  /** The phase to change; none for a new one. */
  phaseId?: string;
  /** Done (saved, deleted or left with Back): a saved phase's id. */
  onDone: (savedId?: string) => void;
}) {
  const phases = usePhaseList(programs);
  return (
    <PanelPopover onClose={() => onDone()} className="w-84" focusFirst={false}>
      <PhaseEditorBody programs={programs} phases={phases} phaseId={phaseId} onDone={onDone} />
    </PanelPopover>
  );
}

/** The editor's content, in the box it is opened in, once the phase it changes has loaded. */
function PhaseEditorBody(props: {
  programs: PhaseHooks;
  phases: PhaseInfo[];
  phaseId?: string;
  name?: string;
  onDone: (savedId?: string) => void;
}) {
  const loaded = !props.phaseId || props.phases.some((p) => p.id === props.phaseId);
  return loaded ? <EditorFields {...props} /> : null;
}

/** The editor's fields, started from the phase (or the new phase's name). */
function EditorFields({
  programs,
  phases,
  phaseId,
  name: startName,
  onDone,
}: {
  programs: PhaseHooks;
  phases: PhaseInfo[];
  phaseId?: string;
  /** A new phase's name, from the picker's search. */
  name?: string;
  onDone: (savedId?: string) => void;
}) {
  const phase = phases.find((p) => p.id === phaseId);
  const save = programs.useSavePhase();
  const remove = programs.useDeletePhase();
  const [name, setName] = useState(phase?.name ?? startName ?? "");
  const [purpose, setPurpose] = useState(phase?.purpose ?? "");
  const [colour, setColour] = useState<string>(phase?.colour ?? "sky");
  const [deleting, setDeleting] = useState(false);
  const [replacement, setReplacement] = useState("");
  const [fault, setFault] = useState<string | null>(null);
  const used = phase?.programs ?? 0;
  const others = phases.filter((p) => p.id !== phaseId);
  const swatches: string[] = SWATCHES.includes(colour as (typeof SWATCHES)[number])
    ? [...SWATCHES]
    : [...SWATCHES, colour];
  const busy = save.isPending || remove.isPending;

  const onSave = async () => {
    setFault(null);
    try {
      const out = (await save.mutateAsync({
        ...(phaseId ? { id: phaseId } : {}),
        values: { name: name.trim(), colour, purpose: purpose.trim() || null },
      })) as { id?: string } | undefined;
      onDone(phaseId ?? out?.id);
    } catch (e) {
      setFault(e instanceof Error ? e.message : String(e));
    }
  };
  const onDelete = async () => {
    if (!phaseId) return;
    if (used > 0 && !deleting) {
      setDeleting(true);
      return;
    }
    setFault(null);
    try {
      await remove.mutateAsync({
        phaseId,
        ...(replacement ? { replacementId: replacement } : {}),
      });
      onDone();
    } catch (e) {
      // A published program still uses it (ADR 1340): nothing was changed, and no replacement
      // helps until those programs are published again or have ended.
      const held = phasePublishedHolders(e);
      if (held) {
        const names = (list: (string | null)[]) =>
          list.map((title) => title ?? t("gym.classBuilder.aProgram")).join(", ");
        setDeleting(false);
        setFault(
          [
            held.publishAgain.length
              ? t("gym.classBuilder.phasePublished", { programs: names(held.publishAgain) })
              : "",
            held.running.length
              ? t("gym.classBuilder.phaseRunning", { programs: names(held.running) })
              : "",
          ]
            .filter(Boolean)
            .join(" "),
        );
        return;
      }
      setFault(e instanceof Error ? e.message : String(e));
      // In use after all (a program named it since the list was read): the tool or the host says
      // which programs (ADR 1340), and the coach picks the phase that replaces it.
      if (!deleting && inUse(e)) setDeleting(true);
    }
  };

  return (
    <Form
      className="flex flex-col gap-3 p-2"
      data-testid="phase-editor"
      onSubmit={(e) => {
        e.preventDefault();
        void (deleting ? onDelete() : onSave());
      }}
    >
      <div className="flex items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={t("gym.classBuilder.back")}
          onClick={() => onDone()}
        >
          <ChevronLeftIcon />
        </Button>
        <span className="text-[13px] leading-[18px] font-medium text-foreground">
          {t(phaseId ? "gym.classBuilder.changePhase" : "gym.classBuilder.newPhase")}
        </span>
      </div>
      <PhaseLabel name={name.trim() || phase?.name || ""} colour={colour} />
      {/* While the phase is being deleted only its replacement is asked for, so Enter in its name
          cannot delete it. */}
      {!deleting && (
        <>
          <Field need="required" missing={t("gym.programs.nameNeeded")} className="gap-1.5">
            <FieldLabel>{t("gym.programs.name")}</FieldLabel>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field need="optional" className="gap-1.5">
            <FieldLabel>{t("gym.classBuilder.phasePurpose")}</FieldLabel>
            <Input value={purpose} onChange={(e) => setPurpose(e.target.value)} />
          </Field>
          <div className="flex flex-col gap-1.5">
            <span className="text-sm leading-none font-medium text-foreground">
              {t("gym.classBuilder.colour")}
            </span>
            <ToggleGroup
              type="single"
              value={colour}
              onValueChange={(v) => v && setColour(v)}
              spacing={2}
              aria-label={t("gym.classBuilder.colour")}
            >
              {swatches.map((c) => (
                <ToggleGroupItem
                  key={c}
                  value={c}
                  aria-label={colourName(c)}
                  className="h-7 w-11 min-w-11 rounded-md p-0 data-[state=on]:ring-2 data-[state=on]:ring-ring data-[state=on]:ring-inset"
                  style={phaseTint(c, 55)}
                />
              ))}
            </ToggleGroup>
          </div>
        </>
      )}
      {phaseId && (
        <p className="text-[13px] leading-[18px] text-muted-foreground">
          {t("gym.classBuilder.usedIn", { programs: programsWords(used) })}
        </p>
      )}
      {deleting && (
        <Field
          need="required"
          missing={t("gym.classBuilder.replacementNeeded")}
          className="gap-1.5"
        >
          <FieldLabel>{t("gym.classBuilder.replaceWith")}</FieldLabel>
          <Select value={replacement} onValueChange={setReplacement}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {others.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      )}
      {fault && <FieldError>{fault}</FieldError>}
      <div className="flex items-center gap-2">
        {!deleting && (
          <Button type="submit" size="sm" disabled={busy}>
            {t("gym.programs.save")}
          </Button>
        )}
        {phaseId && (
          <Button
            key={deleting ? "delete" : "ask"}
            type={deleting ? "submit" : "button"}
            size="sm"
            variant="destructive"
            disabled={busy}
            {...(deleting ? { need: undefined } : { onClick: () => void onDelete() })}
          >
            {t(deleting ? "gym.classBuilder.deletePhase" : "gym.classBuilder.delete")}
          </Button>
        )}
      </div>
    </Form>
  );
}

/** Whether a delete was refused because programs use the phase (the tool's or the host's words). */
function inUse(error: unknown): boolean {
  const details = (error as { details?: unknown } | null)?.details;
  const text = details === undefined ? "" : JSON.stringify(details);
  return text.includes('"reason":"in_use"') || text.includes('"programs":[');
}

// --- PhaseMenu ---------------------------------------------------------------------------------------

/**
 * "The phase menu" on a phase tile: rename the phase and change its colour (both in the editor,
 * for every program), the run's number of weeks, making a repeating week different, duplicating the
 * run after itself, moving it before another, and deleting it with its weeks. Each change to the
 * weeks comes back through `onChange` with the words undo and Publish name it by.
 */
export function PhaseMenu({
  programs,
  phases,
  layout,
  runIndex,
  onChange,
  onClose,
}: {
  programs: PhaseHooks;
  phases: readonly PhaseInfo[];
  layout: Layout;
  /** The run of weeks the tile is in: an index of `layout.phases`. */
  runIndex: number;
  onChange: (nextLayout: Layout, label: string) => void;
  onClose: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const runs = layout.phases ?? [];
  const run = runs[runIndex];
  if (!run) return null;
  const phase = phases.find((p) => p.id === run.phase);
  const name = phase?.name ?? "";
  const length = run.to - run.from + 1;
  const repeats = weekTiles(layout).filter((w) => w.run === runIndex && w.repeat);
  // As many weeks as the program may still hold, up to twelve to a phase.
  const most = Math.min(12, MAX_WEEKS - (layout.weeks.length - length));
  const apply = (next: Layout, label: string) => {
    onChange(next, label);
    onClose();
  };
  // The runs it may move before: each but itself and the one after it, then after the last.
  const before = runs
    .map((r, i) => ({ r, i }))
    .filter(({ i }) => i !== runIndex && i !== runIndex + 1);
  const last = runs.at(-1);
  const lastName = phases.find((p) => p.id === last?.phase)?.name ?? "";

  if (editing)
    return (
      <PhaseEditor
        programs={programs}
        phaseId={run.phase}
        onDone={() => {
          setEditing(false);
          onClose();
        }}
      />
    );
  return (
    <DropdownMenu open onOpenChange={(open) => !open && onClose()} modal={false}>
      <DropdownMenuTrigger asChild>
        <TileAnchor />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64" data-testid="phase-menu">
        <DropdownMenuItem
          onSelect={(e) => {
            e.preventDefault();
            setEditing(true);
          }}
        >
          {t("gym.classBuilder.renamePhase")}
          <DropdownMenuShortcut>{name}</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={(e) => {
            e.preventDefault();
            setEditing(true);
          }}
        >
          {t("gym.classBuilder.colour")}
          <DropdownMenuShortcut>{colourName(phase?.colour)}</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            {t("gym.programs.weeks")}
            <DropdownMenuShortcut className="flex-1 text-right">{length}</DropdownMenuShortcut>
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <DropdownMenuRadioGroup
              value={String(length)}
              onValueChange={(v) =>
                apply(
                  setPhaseLength(layout, runIndex, Number(v)),
                  t("gym.classBuilder.phaseWeeks", { name, n: v }),
                )
              }
            >
              {counting(Math.max(most, length)).map((n) => (
                <DropdownMenuRadioItem key={n} value={String(n)}>
                  {n}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        {repeats.map((w) => (
          <DropdownMenuItem
            key={w.week}
            onSelect={() =>
              apply(makeWeekDifferent(layout, w.week), changeWords.madeDifferent(w.week))
            }
          >
            {t("gym.classBuilder.makeWeekDifferent", { n: w.week + 1 })}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={layout.weeks.length + length > MAX_WEEKS}
          onSelect={() =>
            apply(
              duplicatePhaseAfter(layout, runIndex),
              t("gym.classBuilder.phaseDuplicated", { name }),
            )
          }
        >
          {t("gym.classBuilder.duplicateAfter")}
        </DropdownMenuItem>
        {runs.length > 1 && (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>{t("gym.programs.move")}</DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              {before.map(({ r, i }) => (
                <DropdownMenuItem
                  key={r.from}
                  onSelect={() => apply(movePhaseRun(layout, runIndex, i), changeWords.moved(name))}
                >
                  {t("gym.classBuilder.beforePhase", {
                    name: phases.find((p) => p.id === r.phase)?.name ?? "",
                  })}
                  <DropdownMenuShortcut>
                    {t("gym.programs.weekN", { n: r.from })}
                  </DropdownMenuShortcut>
                </DropdownMenuItem>
              ))}
              {runIndex !== runs.length - 1 && (
                <DropdownMenuItem
                  onSelect={() =>
                    apply(movePhaseRun(layout, runIndex, runs.length), changeWords.moved(name))
                  }
                >
                  {t("gym.classBuilder.afterPhase", { name: lastName })}
                </DropdownMenuItem>
              )}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          disabled={layout.weeks.length <= length}
          onSelect={() => apply(removePhaseRun(layout, runIndex), changeWords.removed(name))}
        >
          {t("gym.classBuilder.deletePhase")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
