// Adding or changing one result on the web (stage 172), of a test or of a whole workout: the number
// in the way it is measured with last time beside it, the day, and for a workout the weight used
// and whether it was done as written. What it saves is the host's to check.
import {
  type ResultIn,
  type ResultMeasure,
  type ResultShown,
  type ResultTyped,
  typedOf,
  valueTyped,
  whyNot,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { type ReactNode, useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui-dialog/dialog.tsx";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";

/** A form in a dialog: its title, its fields, why it did not save, and one button. */
export function FormDialog({
  title,
  line,
  problem,
  busy,
  onSubmit,
  onClose,
  aside,
  children,
}: {
  title: string;
  line?: string | undefined;
  problem: string | null;
  busy: boolean;
  onSubmit: () => void;
  onClose: () => void;
  /** Beside the button: Delete, for one being changed. */
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent>
        <Form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            // A dialog opened inside another form (a session) sends only its own.
            event.stopPropagation();
            onSubmit();
          }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {line ? <DialogDescription>{line}</DialogDescription> : null}
          </DialogHeader>
          {children}
          {problem ? <FieldError>{problem}</FieldError> : null}
          <DialogFooter>
            {aside}
            <Button type="submit" disabled={busy}>
              {t("gym.results.save")}
            </Button>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

const LABEL = {
  weight: "gym.results.weight",
  reps: "gym.results.repsPast",
  time: "gym.results.time",
  distance: "gym.results.distance",
  rounds: "gym.results.rounds",
  score: "gym.results.score",
} as const;

/** A result as typed: one box, or two for rounds and reps. */
export function MeasureInputs({
  measure,
  typed,
  onType,
  error,
  missing,
  label,
}: {
  measure: ResultMeasure;
  typed: ResultTyped;
  onType: (typed: ResultTyped) => void;
  error: string | null;
  missing: string;
  /** Over the box, when not the measure's own word. */
  label?: string;
}) {
  const id = useId();
  const own = t(LABEL[measure]);
  return (
    <div className="flex gap-3">
      <Field need="required" missing={missing} className="min-w-0 flex-1">
        <FieldLabel htmlFor={id}>{label ? `${label}: ${own.toLowerCase()}` : own}</FieldLabel>
        <Input
          id={id}
          inputMode={measure === "time" ? "text" : "decimal"}
          placeholder={measure === "time" ? "8:42" : undefined}
          maxLength={9}
          value={typed.main}
          onChange={(e) => onType({ ...typed, main: e.target.value })}
        />
        {error ? <FieldError>{error}</FieldError> : null}
      </Field>
      {measure === "rounds" ? (
        <Field className="min-w-0 flex-1">
          <FieldLabel htmlFor={`${id}-reps`}>{t("gym.results.repsPast")}</FieldLabel>
          <Input
            id={`${id}-reps`}
            inputMode="numeric"
            placeholder="0"
            maxLength={3}
            value={typed.reps}
            onChange={(e) => onType({ ...typed, reps: e.target.value })}
          />
        </Field>
      ) : null}
    </div>
  );
}

export function ResultDialog({
  title,
  measure,
  whole,
  theirs,
  before,
  last,
  today,
  save,
  onDelete,
  onClose,
}: {
  title: string;
  measure: ResultMeasure;
  /** A whole workout's: the weight used and "As written" or "Changed", and no day to pick. */
  whole: boolean;
  /** A coach is adding it for a client. */
  theirs: boolean;
  /** The one being changed. */
  before: ResultShown | null;
  /** Theirs last time: "8:42". */
  last: string | null;
  today: string;
  save: (
    result: Pick<ResultIn, "date" | "note" | "scaling" | "value" | "weightUsed">,
  ) => Promise<unknown>;
  onDelete?: (() => Promise<unknown>) | undefined;
  onClose: () => void;
}) {
  const id = useId();
  const [typed, setTyped] = useState<ResultTyped>(() =>
    before ? typedOf(measure, before.value) : { main: "", reps: "" },
  );
  const [wrong, setWrong] = useState<string | null>(null);
  const [day, setDay] = useState(before?.date || today);
  const [weightUsed, setWeightUsed] = useState(before?.weightUsed ?? "");
  const [scaling, setScaling] = useState<"written" | "changed">(before?.scaling ?? "written");
  const [note, setNote] = useState(before?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const send = async (work: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await work();
      onClose();
    } catch (error) {
      setProblem(whyNot(error));
      setBusy(false);
    }
  };
  return (
    <FormDialog
      title={title}
      line={last ? t("gym.results.lastTime", { result: last }) : undefined}
      problem={problem}
      busy={busy}
      onClose={onClose}
      onSubmit={() => {
        const { value, problem: said } = valueTyped(measure, typed);
        setWrong(said);
        if (value === null) return;
        void send(() =>
          save({
            value,
            note: note.trim(),
            ...(whole ? { weightUsed: weightUsed.trim(), scaling } : { date: day }),
          }),
        );
      }}
      aside={
        onDelete ? (
          <Button
            type="button"
            variant="destructive"
            disabled={busy}
            onClick={() => void send(onDelete)}
          >
            {t("gym.results.deleteResult")}
          </Button>
        ) : null
      }
    >
      <MeasureInputs
        measure={measure}
        typed={typed}
        onType={(next) => {
          setWrong(null);
          setTyped(next);
        }}
        error={wrong}
        missing={t("gym.results.numberMissing")}
      />
      {whole ? (
        <>
          <Field>
            <FieldLabel>
              {t(theirs ? "gym.results.writtenTheirs" : "gym.results.written")}
            </FieldLabel>
            <ToggleGroup
              type="single"
              variant="outline"
              aria-label={t(theirs ? "gym.results.writtenTheirs" : "gym.results.written")}
              value={scaling}
              onValueChange={(next) => {
                if (next === "written" || next === "changed") setScaling(next);
              }}
            >
              <ToggleGroupItem value="written">{t("gym.results.asWritten")}</ToggleGroupItem>
              <ToggleGroupItem value="changed">{t("gym.results.changed")}</ToggleGroupItem>
            </ToggleGroup>
          </Field>
          <Field need="optional">
            <FieldLabel htmlFor={`${id}-used`}>{t("gym.results.weightUsed")}</FieldLabel>
            <Input
              id={`${id}-used`}
              placeholder="43 kg"
              maxLength={60}
              value={weightUsed}
              onChange={(e) => setWeightUsed(e.target.value)}
            />
          </Field>
        </>
      ) : before ? null : (
        // One result a day: the day of one already there is what it is.
        <Field need="required" missing={t("gym.results.dayMissing")}>
          <FieldLabel htmlFor={`${id}-day`}>{t("gym.results.day")}</FieldLabel>
          <Input
            id={`${id}-day`}
            type="date"
            max={today}
            value={day}
            onChange={(e) => setDay(e.target.value)}
          />
        </Field>
      )}
      <Field need="optional" extra={t("gym.results.addNote")}>
        <FieldLabel htmlFor={`${id}-note`}>{t("gym.results.note")}</FieldLabel>
        <Textarea
          id={`${id}-note`}
          maxLength={500}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </Field>
    </FormDialog>
  );
}
