// The exercise bank (stage 41): browse and search the gym's exercises, add one, and edit one with
// its easier and harder versions. Built on the web base layer. What an exercise may hold is the
// host's (a refused save shows its words); this edits the fields. Adding and editing are offered
// as the host says this person may (`access.mine`, ADR 1001): a coach adds, and edits nothing.
import type { ProgramsHooks, RecordOut } from "@composable-os/pack-programs/client";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "../ui-card/card.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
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

const MEASURES = [
  { value: "weight_reps", label: "Weight and reps" },
  { value: "reps", label: "Reps" },
  { value: "time", label: "Time" },
  { value: "hold", label: "Hold" },
];

export function ExerciseBank({
  programs,
}: {
  programs: Pick<
    ProgramsHooks,
    "useBank" | "useBankAccess" | "useCreateExercise" | "useUpdateExercise"
  >;
}) {
  const [search, setSearch] = useState("");
  const bank = programs.useBank(search);
  const all = programs.useBank();
  const [editing, setEditing] = useState<RecordOut | "new" | null>(null);
  const may = programs.useBankAccess((bank.data?.items ?? []).map((e) => e.id));
  return (
    <div className="grid gap-4" data-testid="exercise-bank">
      <div className="flex flex-wrap gap-2">
        <Input
          aria-label="Search the bank"
          placeholder="Search the bank"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-sm"
        />
        {may.create ? <Button onClick={() => setEditing("new")}>Add exercise</Button> : null}
      </div>
      {editing ? (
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
      ) : null}
      <ul className="grid gap-2" aria-label="Exercises">
        {(bank.data?.items ?? []).map((e) => (
          <li key={e.id} className="flex flex-wrap items-center gap-2 text-sm">
            {may.change.has(e.id) ? (
              <Button variant="link" onClick={() => setEditing(e)}>
                {String(e.values.name)}
              </Button>
            ) : (
              <span className="font-medium">{String(e.values.name)}</span>
            )}
            <span className="text-muted-foreground">
              {[
                MEASURES.find((m) => m.value === e.values.measure)?.label,
                e.values.theme,
                e.values.level,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </li>
        ))}
      </ul>
      {bank.data && !bank.data.items.length ? (
        search ? (
          <EmptyState
            title={`No exercise matches "${search}"`}
            noFirstStep="nothing-matched"
            description="Try other words, or clear the search to see the whole bank."
          />
        ) : may.create ? (
          <EmptyState
            title="No exercises yet"
            description="The bank holds the gym's exercises, each with its easier and harder versions, for its programs."
            action={<Button onClick={() => setEditing("new")}>Add exercise</Button>}
          />
        ) : (
          <EmptyState
            title="No exercises yet"
            noFirstStep="someone-else-adds"
            description="The gym's exercises show here once someone who runs the bank adds them."
          />
        )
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
