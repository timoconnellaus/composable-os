// The exercise bank (stage 41; its view stage 96, BankView from the design): browse, search and
// filter the gym's exercises, open one to read it, add one, and edit one with its easier and harder
// versions. Built on the web base layer. What an exercise may hold is the host's (a refused save
// shows its words); how many programs use each is the host's (`x.programs.bankUsage`). Adding
// and editing are offered as the host says this person may (`access.mine`, ADR 1001): a coach
// adds, and edits nothing. The add and edit form has no design yet and stays below the view, as do
// the filter by training type and the exercises with no type (stage 93 step 1, ADR 1270), each
// with the type its old theme suggests for a coach to confirm: nothing is set silently.
import {
  areaLabel,
  areaOptions,
  defaultMeasure,
  EXERCISE_OPTIONS,
  isBodyArea,
  isTrainingType,
  type ProgramsHooks,
  type RecordOut,
  suggestedType,
  typeLabel,
  typeOptions,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { useMemo, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "../ui-card/card.tsx";
import { Field, FieldError, FieldLabel, FieldLegend, FieldSet, Form } from "../ui-field/field.tsx";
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
const typeSaid = (v: unknown) => (isTrainingType(v) ? typeLabel(v) : "");
const areasSaid = (v: unknown) =>
  list(v)
    .filter(isBodyArea)
    .map((a) => areaLabel(a))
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
      types: [
        labelOf(MEASURES, e.values.measure),
        typeSaid(e.values.type) || t("gym.programs.noType"),
        areasSaid(e.values.area),
      ]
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
    bodyAreas: areasSaid(v.area),
    // The design's "Training type" line: the main type, and the second when there is one.
    theme2: open
      ? [typeSaid(v.type) || t("gym.programs.noType"), typeSaid(v.secondType)]
          .filter(Boolean)
          .join(", ")
      : "",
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
  const [type, setType] = useState<string | null>(null);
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
          (!bodyArea || list(e.values.area).includes(bodyArea)) &&
          (!type || (type === "none" ? !isTrainingType(e.values.type) : e.values.type === type)) &&
          (!level || e.values.level === level),
      ),
    [found, equipment, bodyArea, type, level],
  );
  const ids = items.map((e) => e.id);
  const untyped = (all.data?.items ?? []).filter((e) => !isTrainingType(e.values.type));
  const may = programs.useBankAccess([...new Set([...ids, ...untyped.map((e) => e.id)])]);
  const usage = programs.useBankUsage(ids);
  const open = (all.data?.items ?? []).find((e) => e.id === openId) ?? null;
  const close = () => setOpenId(null);
  const chooser = (
    options: readonly { value: string; label: string }[],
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
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </>
    ),
  });
  const byEquipment = chooser(EXERCISE_OPTIONS.equipment, "All equipment", equipment, setEquipment);
  const byArea = chooser(areaOptions(), "All body areas", bodyArea, setBodyArea);
  const byLevel = chooser(EXERCISE_OPTIONS.level, "All levels", level, setLevel);
  const byType = chooser(
    [...typeOptions(), { value: "none", label: t("gym.programs.noType") }],
    t("gym.programs.allTypes"),
    type,
    setType,
  );
  const video = String(open?.values.video ?? "");
  const refresh = () => {
    bank.refetch?.();
    all.refetch?.();
  };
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
        editPress={{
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
      <div className="grid gap-3 px-6">
        <div className="max-w-56">
          <Select {...byType.select}>
            <SelectTrigger aria-label={t("gym.programs.trainingType")}>
              <SelectValue placeholder={t("gym.programs.allTypes")} />
            </SelectTrigger>
            <SelectContent>{byType.options}</SelectContent>
          </Select>
        </div>
        {untyped.length ? (
          <UntypedList programs={programs} exercises={untyped} may={may.change} onDone={refresh} />
        ) : null}
      </div>
      {editing ? (
        <div className="px-6 pb-8">
          <ExerciseForm
            programs={programs}
            exercise={editing === "new" ? null : editing}
            bank={all.data?.items ?? []}
            onDone={() => {
              setEditing(null);
              refresh();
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
  const [type, setType] = useState<string>(isTrainingType(v.type) ? v.type : "");
  const [secondType, setSecondType] = useState<string>(
    isTrainingType(v.secondType) ? v.secondType : "",
  );
  const [areas, setAreas] = useState<string[]>(list(v.area).filter(isBodyArea));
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
      type: type || null,
      secondType: secondType && secondType !== type ? secondType : null,
      area: areas.length ? areas : null,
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
      <CardContent>
        <Form
          className="grid gap-3 text-sm"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <Field need="required" missing={t("gym.programs.nameNeeded")} className="gap-1">
            <FieldLabel htmlFor="exercise-name">Name</FieldLabel>
            <Input id="exercise-name" value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field need="optional" className="gap-1">
            <FieldLabel htmlFor="exercise-video">Link to a demo video</FieldLabel>
            <Input id="exercise-video" value={video} onChange={(e) => setVideo(e.target.value)} />
          </Field>
          <Field need="optional" className="gap-1">
            <FieldLabel htmlFor="exercise-cues">Coaching cues</FieldLabel>
            <Textarea
              id="exercise-cues"
              className="min-h-16"
              value={cues}
              onChange={(e) => setCues(e.target.value)}
            />
          </Field>
          <Field need="optional" className="gap-1">
            <FieldLabel htmlFor="exercise-type">{t("gym.programs.trainingType")}</FieldLabel>
            <Select
              value={type}
              onValueChange={(next) => {
                setType(next);
                // A new exercise is measured as its type is, until someone says otherwise.
                if (!exercise) setMeasure(defaultMeasure(next));
                if (secondType === next) setSecondType("");
              }}
            >
              <SelectTrigger id="exercise-type">
                <SelectValue placeholder={t("gym.programs.noType")} />
              </SelectTrigger>
              <SelectContent>
                {typeOptions().map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field className="gap-1">
            <FieldLabel htmlFor="exercise-second-type">{t("gym.programs.secondType")}</FieldLabel>
            <Select
              value={secondType || "none"}
              onValueChange={(next) => setSecondType(next === "none" ? "" : next)}
            >
              <SelectTrigger id="exercise-second-type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{t("gym.programs.noSecondType")}</SelectItem>
                {typeOptions()
                  .filter((o) => o.value !== type)
                  .map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </Field>
          <FieldSet className="gap-1">
            <FieldLegend variant="label" className="mb-0 text-muted-foreground text-xs">
              {t("gym.programs.bodyAreas")}
            </FieldLegend>
            <Picker
              label={t("gym.programs.bodyAreas")}
              placeholder={t("gym.programs.oneOrTwoAreas")}
              options={areaOptions()}
              value={areas}
              onValueChange={(next) => setAreas(next.slice(-2))}
            />
          </FieldSet>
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
            <Button type="submit" disabled={create.isPending || update.isPending}>
              Save
            </Button>
            <Button type="button" variant="ghost" onClick={onDone}>
              Cancel
            </Button>
          </div>
        </Form>
      </CardContent>
    </Card>
  );
}

/**
 * The exercises with no training type, each with the type its old theme suggests: a coach who may
 * change it confirms the suggestion with one press, or opens it to choose another.
 */
function UntypedList({
  programs,
  exercises,
  may,
  onDone,
}: {
  programs: Pick<ProgramsHooks, "useUpdateExercise">;
  exercises: RecordOut[];
  may: ReadonlySet<string>;
  onDone: () => void;
}) {
  const update = programs.useUpdateExercise();
  return (
    <Card data-testid="exercises-no-type">
      <CardHeader>
        <CardTitle>
          {t("gym.programs.noType")} ({exercises.length})
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-2 text-sm">
        {exercises.map((e) => {
          const suggested = suggestedType(e.values.theme);
          return (
            <div key={e.id} className="flex flex-wrap items-center gap-3">
              <span className="min-w-48">{String(e.values.name ?? "")}</span>
              {suggested ? (
                <span className="text-muted-foreground">
                  {t("gym.programs.suggestedType", { type: typeLabel(suggested) })}
                </span>
              ) : null}
              {suggested && may.has(e.id) ? (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={update.isPending}
                  onClick={async () => {
                    await update.mutateAsync({
                      object: "programs.exercise",
                      id: e.id,
                      values: { type: suggested },
                    });
                    onDone();
                  }}
                >
                  {t("gym.programs.useSuggestedType", { type: typeLabel(suggested) })}
                </Button>
              ) : null}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
