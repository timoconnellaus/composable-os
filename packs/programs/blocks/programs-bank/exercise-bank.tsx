// The exercise bank (stage 41; its view stage 96, BankView from the design): browse, search and
// filter the gym's exercises, open one to read it, add one, and edit one with its easier and harder
// versions. Built on the web base layer. What an exercise may hold is the host's (a refused save
// shows its words); how many programs use each is the host's (`x.programs.bankUsage`). Adding
// and editing are offered as the host says this person may (`access.mine`, ADR 1001): a coach
// adds, and edits nothing. The add and edit form has no design yet and stays below the view.
import {
  EXERCISE_OPTIONS,
  type ProgramsHooks,
  type RecordOut,
} from "@composable-os/pack-programs/client";
import { useMemo, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "../ui-card/card.tsx";
import { Field, FieldError, FieldLabel, FieldLegend, FieldSet } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { Picker } from "../ui-picker/picker.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";
import { BankView, type BankViewProps } from "./bank-view.tsx";

const MEASURES = EXERCISE_OPTIONS.measure;
const LEVELS = EXERCISE_OPTIONS.level;
type Choice = keyof typeof EXERCISE_OPTIONS;
const list = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : v ? [String(v)] : []);
const labelOf = (options: readonly { value: string; label: string }[], v: unknown) =>
  options.find((o) => o.value === v)?.label ?? "";
const said = (field: Choice, v: unknown) =>
  list(v)
    .map((x) => labelOf(EXERCISE_OPTIONS[field], x) || x)
    .join(", ");
const programsUsing = (n: number | undefined) =>
  n === undefined ? "" : n === 1 ? "1 program" : `${n} programs`;

/** The bank's rows and the open exercise, as BankView draws them. */
export function bankProps(
  items: RecordOut[],
  all: RecordOut[],
  usage: Map<string, number>,
  open: RecordOut | null,
  onOpen: (e: RecordOut) => void,
): Pick<
  BankViewProps,
  | "count"
  | "programLines"
  | "exerciseName"
  | "summary13"
  | "panelNotes"
  | "measure"
  | "equipment"
  | "bodyAreas"
  | "theme2"
  | "steps"
> {
  const nameOf = new Map(all.map((e) => [e.id, String(e.values.name ?? "")]));
  const v = open?.values ?? {};
  const easier = list(v.easier);
  const harder = list(v.harder);
  return {
    count: items.length === 1 ? "1 exercise" : `${items.length} exercises`,
    programLines: items.map((e) => ({
      id: e.id,
      title: String(e.values.name ?? ""),
      types: [labelOf(MEASURES, e.values.measure), said("bodyAreas", e.values.bodyAreas)]
        .filter(Boolean)
        .join(" · "),
      summary: said("equipment", e.values.equipment) || "None",
      who: labelOf(LEVELS, e.values.level),
      state: programsUsing(usage.get(e.id)),
      programLinePress: {
        rootPress: { onClick: () => onOpen(e), "data-testid": `exercise-${e.id}` },
      },
    })),
    exerciseName: String(v.name ?? ""),
    summary13: open
      ? [
          labelOf(MEASURES, v.measure),
          labelOf(LEVELS, v.level),
          usage.has(open.id) ? `used in ${programsUsing(usage.get(open.id))}` : "",
        ]
          .filter(Boolean)
          .join(" · ")
      : "",
    panelNotes: String(v.cues ?? "")
      .split("\n")
      .map((note) => note.trim())
      .filter(Boolean)
      .map((note, i) => ({ id: String(i + 1), note })),
    measure: labelOf(MEASURES, v.measure),
    equipment: said("equipment", v.equipment) || "None",
    bodyAreas: said("bodyAreas", v.bodyAreas),
    theme2: said("theme", v.theme),
    // Easier versions, this one, then harder ones, in order.
    steps: open
      ? [
          ...easier.map((id) => ({ id, name: nameOf.get(id) ?? "", state: "planned" as const })),
          { id: open.id, name: String(v.name ?? ""), state: "current" as const },
          ...harder.map((id) => ({ id, name: nameOf.get(id) ?? "", state: "planned" as const })),
        ].map((s, i) => ({ ...s, id: `${s.id}-${i}`, number: String(i + 1) }))
      : [],
  };
}

export function ExerciseBank({
  programs,
}: {
  programs: Pick<
    ProgramsHooks,
    "useBank" | "useBankAccess" | "useBankUsage" | "useCreateExercise" | "useUpdateExercise"
  >;
}) {
  const [search, setSearch] = useState("");
  const [equipment, setEquipment] = useState<string | null>(null);
  const [bodyArea, setBodyArea] = useState<string | null>(null);
  const [level, setLevel] = useState<string | null>(null);
  const bank = programs.useBank(search);
  const all = programs.useBank();
  const [editing, setEditing] = useState<RecordOut | "new" | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const found = bank.data?.items ?? [];
  const items = useMemo(
    () =>
      found.filter(
        (e) =>
          (!equipment || list(e.values.equipment).includes(equipment)) &&
          (!bodyArea || list(e.values.bodyAreas).includes(bodyArea)) &&
          (!level || e.values.level === level),
      ),
    [found, equipment, bodyArea, level],
  );
  const ids = items.map((e) => e.id);
  const may = programs.useBankAccess(ids);
  const usage = programs.useBankUsage(ids);
  const open = (all.data?.items ?? []).find((e) => e.id === openId) ?? null;
  const close = () => setOpenId(null);
  const chooser = (
    field: Choice,
    every: string,
    value: string | null,
    set: (v: string | null) => void,
  ) => ({
    select: {
      ...(value ? { value } : {}),
      onValueChange: (v: string) => set(v === "all" ? null : v),
    },
    options: (
      <>
        <SelectItem value="all">{every}</SelectItem>
        {EXERCISE_OPTIONS[field].map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </>
    ),
  });
  const byEquipment = chooser("equipment", "All equipment", equipment, setEquipment);
  const byArea = chooser("bodyAreas", "All body areas", bodyArea, setBodyArea);
  const byLevel = chooser("level", "All levels", level, setLevel);
  const video = String(open?.values.video ?? "");
  return (
    <div className="grid gap-4" data-testid="exercise-bank">
      <BankView
        {...bankProps(items, all.data?.items ?? [], usage, open, (e) => setOpenId(e.id))}
        empty={Boolean(all.data && !all.data.items.length)}
        open={Boolean(open)}
        addExercisePress={{ hidden: !may.create, onClick: () => setEditing("new") }}
        inputInput={{
          "aria-label": "Search the bank",
          value: search,
          onChange: (e) => setSearch(e.target.value),
        }}
        allEquipmentSelect={byEquipment.select}
        allEquipmentOptions={byEquipment.options}
        allBodyAreasSelect={byArea.select}
        allBodyAreasOptions={byArea.options}
        allLevelsSelect={byLevel.select}
        allLevelsOptions={byLevel.options}
        watchVideoPress={{
          hidden: !video,
          onClick: () => window.open(video, "_blank", "noopener"),
        }}
        actionPress={{
          hidden: !open || !may.change.has(open.id),
          onClick: () => {
            setEditing(open);
            close();
          },
        }}
        cancelPress={{ onClick: close }}
        sheetOnOpenChange={(to) => {
          if (!to) close();
        }}
      />
      {/* Under the view, inside its body's padding (the page gives none around a designed screen). */}
      {editing ? (
        <div className="px-6 pb-8">
          <ExerciseForm
            programs={programs}
            exercise={editing === "new" ? null : editing}
            bank={all.data?.items ?? []}
            onDone={() => {
              setEditing(null);
              bank.refetch?.();
              all.refetch?.();
            }}
          />
        </div>
      ) : null}
    </div>
  );
}

function ExerciseForm({
  programs,
  exercise,
  bank,
  onDone,
}: {
  programs: Pick<ProgramsHooks, "useBank" | "useCreateExercise" | "useUpdateExercise">;
  exercise: RecordOut | null;
  bank: RecordOut[];
  onDone: () => void;
}) {
  const create = programs.useCreateExercise();
  const update = programs.useUpdateExercise();
  const v = exercise?.values ?? {};
  const [name, setName] = useState(String(v.name ?? ""));
  const [video, setVideo] = useState(String(v.video ?? ""));
  const [cues, setCues] = useState(String(v.cues ?? ""));
  const [measure, setMeasure] = useState(String(v.measure ?? "reps"));
  const [easier, setEasier] = useState<string[]>((v.easier as string[] | null) ?? []);
  const [harder, setHarder] = useState<string[]>((v.harder as string[] | null) ?? []);
  const [error, setError] = useState<string | null>(null);
  const others = bank.filter((e) => e.id !== exercise?.id);
  const save = async () => {
    setError(null);
    const values = {
      name: name.trim(),
      video: video.trim() || null,
      cues: cues.trim() || null,
      measure,
      easier: easier.length ? easier : null,
      harder: harder.length ? harder : null,
    };
    try {
      if (exercise)
        await update.mutateAsync({ object: "programs.exercise", id: exercise.id, values });
      else await create.mutateAsync({ object: "programs.exercise", values });
      onDone();
    } catch (e) {
      setError((e as { message?: string }).message ?? "Not saved");
    }
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle>{exercise ? `Edit ${String(v.name ?? "")}` : "New exercise"}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3 text-sm">
        <Field className="gap-1">
          <FieldLabel htmlFor="exercise-name">Name</FieldLabel>
          <Input id="exercise-name" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field className="gap-1">
          <FieldLabel htmlFor="exercise-video">Demo video (a link)</FieldLabel>
          <Input id="exercise-video" value={video} onChange={(e) => setVideo(e.target.value)} />
        </Field>
        <Field className="gap-1">
          <FieldLabel htmlFor="exercise-cues">Coaching cues</FieldLabel>
          <Textarea
            id="exercise-cues"
            className="min-h-16"
            value={cues}
            onChange={(e) => setCues(e.target.value)}
          />
        </Field>
        <Field className="gap-1">
          <FieldLabel htmlFor="exercise-measure">Measured by</FieldLabel>
          <Select value={measure} onValueChange={setMeasure}>
            <SelectTrigger id="exercise-measure">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MEASURES.map((m) => (
                <SelectItem key={m.value} value={m.value}>
                  {m.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        {[
          ["Easier versions", easier, setEasier] as const,
          ["Harder versions", harder, setHarder] as const,
        ].map(([label, list, set]) => (
          <FieldSet key={label} className="gap-1">
            <FieldLegend variant="label" className="mb-0 text-muted-foreground text-xs">
              {label}
            </FieldLegend>
            <Picker
              label={label}
              placeholder="Search the bank"
              options={others.map((e) => ({ value: e.id, label: String(e.values.name) }))}
              value={list}
              onValueChange={set}
            />
          </FieldSet>
        ))}
        {error ? <FieldError>{error}</FieldError> : null}
        <div className="flex gap-2">
          <Button
            disabled={!name.trim() || create.isPending || update.isPending}
            onClick={() => void save()}
          >
            Save
          </Button>
          <Button variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
