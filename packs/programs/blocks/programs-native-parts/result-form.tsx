// Adding or changing one result, of a test or of a whole workout (stage 172): the number in the way
// the test is measured, with last time beside it, the day, and for a workout the weight used and
// whether it was done as written. Written by hand from the shared phone parts and the Progress
// drawing (.kim/mockups/gym/tests-scans-goals; ADR 1770). What it saves is the host's to check.
import {
  type ResultIn,
  type ResultMeasure,
  type ResultShown,
  type ResultTyped,
  typedOf,
  valueTyped,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { type ReactNode, useState } from "react";
import { StyleSheet, View } from "react-native";
import { ActionBar } from "../native-base/action-bar.tsx";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { DatePickerField } from "../native-base/date-picker.tsx";
import { Field, Form } from "../native-base/field.tsx";
import { Banner } from "../native-base/notice.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Segments } from "../native-base/segments.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";

/** A form over the whole phone: the way back, its fields, and one button along the foot. */
export function FormPage({
  back,
  onBack,
  title,
  line,
  problem,
  busy,
  onSubmit,
  children,
}: {
  back: string;
  onBack: () => void;
  title: string;
  line?: string | null;
  /** Why the last press did not save. */
  problem?: string | null;
  busy: boolean;
  onSubmit: () => void;
  children: ReactNode;
}) {
  return (
    <Form onSubmit={onSubmit}>
      <View style={styles.root}>
        <View style={styles.page}>
          <Screen>
            <BackHeader back={back} onBack={onBack} title={title} line={line ?? null} />
            {problem ? <Banner tone="attention" message={problem} /> : null}
            {children}
          </Screen>
        </View>
        <ActionBar
          actions={<Button label={t("gym.results.save")} size="large" busy={busy} submit />}
        />
      </View>
    </Form>
  );
}

/** The word over the number, by how it is measured. */
const LABEL = {
  weight: "gym.results.weight",
  reps: "gym.results.repsPast",
  time: "gym.results.time",
  distance: "gym.results.distance",
  rounds: "gym.results.rounds",
  score: "gym.results.score",
} as const;

/** A result as typed: one box, or two for rounds and reps. */
export function MeasureFields({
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
  const own = t(LABEL[measure]);
  return (
    <View style={styles.pair}>
      <View style={styles.grows}>
        <Field
          label={label ? `${label}: ${own.toLowerCase()}` : own}
          need="required"
          missing={missing}
          error={error}
          value={typed.main}
          onChangeText={(main) => onType({ ...typed, main })}
          keyboardType={
            measure === "time"
              ? "numbers-and-punctuation"
              : measure === "weight" || measure === "score"
                ? "decimal-pad"
                : "number-pad"
          }
          placeholder={measure === "time" ? "8:42" : undefined}
          maxLength={9}
        />
      </View>
      {measure === "rounds" ? (
        <View style={styles.grows}>
          <Field
            label={t("gym.results.repsPast")}
            value={typed.reps}
            onChangeText={(reps) => onType({ ...typed, reps })}
            keyboardType="number-pad"
            placeholder="0"
            maxLength={3}
          />
        </View>
      ) : null}
    </View>
  );
}

/** "43 kg · As written": how a workout was done, and what they wrote about a result. */
export const howDone = (r: ResultShown) =>
  [
    r.weightUsed,
    r.scaling ? t(r.scaling === "written" ? "gym.results.asWritten" : "gym.results.changed") : null,
    r.note,
  ]
    .filter(Boolean)
    .join(" · ");

/** What the form saves: the caller adds the test or the session, and whose it is. */
export type ResultFormOut = Pick<ResultIn, "date" | "note" | "scaling" | "value" | "weightUsed">;

export function ResultForm({
  back,
  onBack,
  title,
  measure,
  whole,
  theirs = false,
  before,
  last,
  today,
  busy,
  problem,
  onSave,
  onDelete,
}: {
  back: string;
  onBack: () => void;
  title: string;
  measure: ResultMeasure;
  /** A whole workout's: the weight used and "As written" or "Changed", and no day to pick. */
  whole: boolean;
  /** A coach is adding it for a client. */
  theirs?: boolean;
  /** The one being changed. */
  before?: ResultShown | null;
  /** Theirs last time, beside the box: "8:42". */
  last?: string | null;
  today: string;
  busy: boolean;
  problem?: string | null;
  onSave: (result: ResultFormOut) => void;
  onDelete?: (() => void) | undefined;
}) {
  const [typed, setTyped] = useState<ResultTyped>(() =>
    before ? typedOf(measure, before.value) : { main: "", reps: "" },
  );
  const [wrong, setWrong] = useState<string | null>(null);
  const [day, setDay] = useState(before?.date || today);
  const [weightUsed, setWeightUsed] = useState(before?.weightUsed ?? "");
  const [scaling, setScaling] = useState<"written" | "changed">(before?.scaling ?? "written");
  const [note, setNote] = useState(before?.note ?? "");
  const submit = () => {
    const { value, problem: said } = valueTyped(measure, typed);
    setWrong(said);
    if (value === null) return;
    onSave({
      value,
      note: note.trim(),
      ...(whole ? { weightUsed: weightUsed.trim(), scaling } : { date: day }),
    });
  };
  return (
    <FormPage
      back={back}
      onBack={onBack}
      title={title}
      problem={problem ?? null}
      busy={busy}
      onSubmit={submit}
    >
      <View style={styles.pair}>
        <View style={styles.wide}>
          <MeasureFields
            measure={measure}
            typed={typed}
            onType={(next) => {
              setWrong(null);
              setTyped(next);
            }}
            error={wrong}
            missing={t("gym.results.numberMissing")}
          />
        </View>
        {last ? (
          <View style={styles.last}>
            <Text size="small" tone="muted">
              {t("gym.results.last")}
            </Text>
            <Text size="body" weight="semibold">
              {last}
            </Text>
          </View>
        ) : null}
      </View>
      {whole ? (
        <>
          <View style={styles.field}>
            <Text size="small" tone="muted">
              {t(theirs ? "gym.results.writtenTheirs" : "gym.results.written")}
            </Text>
            <Segments
              segments={[
                { key: "written", label: t("gym.results.asWritten") },
                { key: "changed", label: t("gym.results.changed") },
              ]}
              current={scaling}
              onChange={setScaling}
            />
          </View>
          <Field
            label={t("gym.results.weightUsed")}
            need="optional"
            placeholder="43 kg"
            value={weightUsed}
            onChangeText={setWeightUsed}
            maxLength={60}
          />
        </>
      ) : before ? null : (
        // One result a day: the day of one already there is what it is.
        <DatePickerField
          mode="date"
          label={t("gym.results.day")}
          caption={t("gym.results.day")}
          value={day}
          years={{ from: Number(today.slice(0, 4)) - 20, to: Number(today.slice(0, 4)) }}
          onSave={(picked) => setDay(picked > today ? today : picked)}
        />
      )}
      <Field
        label={t("gym.results.note")}
        need="optional"
        extra={t("gym.results.addNote")}
        value={note}
        onChangeText={setNote}
        maxLength={500}
        multiline
      />
      {onDelete ? (
        <Button
          label={t("gym.results.deleteResult")}
          quiet
          destructive
          disabled={busy}
          onPress={onDelete}
        />
      ) : null}
    </FormPage>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
  page: { flex: 1, minHeight: 0 },
  pair: { flexDirection: "row", alignItems: "flex-start", gap: theme.space.md },
  grows: { flex: 1, minWidth: 0 },
  wide: { flex: 2, minWidth: 0 },
  // In line with the words over the box and the box itself.
  last: { flex: 1, minWidth: 0, gap: theme.space.md },
  field: { gap: theme.space.xs },
});
