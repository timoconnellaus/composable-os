// What a person fills in to agree to one version, for the mobile app: its words, a health form's
// questions, the box to tick, their name and, for a document agreed to by drawing, their
// signature. The form inside a screen (agree-screen.tsx) and the step before a booking
// (agreement-step.tsx) both draw it, so a document is agreed to the same way wherever it is asked
// for. What was given is a draft its caller holds, in memory only.
import {
  type AgreeForm,
  type AgreementVersion,
  type AgreeProblem,
  agreeProblems,
  childFirstName,
  documentBlocks,
  emptyAgreeForm,
  NOTE_MAX,
  StrokeRecorder,
  TYPED_NAME_MAX,
  wordedForChild,
} from "@composable-os/client";
import { Check } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import { Field, fieldLabel } from "../native-base/field.tsx";
import { Icon } from "../native-base/icon.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";
import { AgreementText } from "./agreement-text.tsx";
import { SignaturePad } from "./signature-pad.tsx";

/** What a person has given for one version so far, and whether they have pressed Agree yet. */
export interface AgreeDraft {
  form: AgreeForm;
  recorder: StrokeRecorder;
  /** Agree was pressed: what is missing is said from then on. */
  tried: boolean;
}

export function newDraft(version: Pick<AgreementVersion, "questions">): AgreeDraft {
  return { form: emptyAgreeForm(version), recorder: new StrokeRecorder(), tried: false };
}

const FIRST_NAME = "Enter your first name";
const LAST_NAME = "Enter your last name";
/** The phone's words where they are not the web form's. */
const WORDS: Record<string, string> = {
  "Add your first name": FIRST_NAME,
  "Draw your signature in the box": "Sign in the box",
};

/** What is missing, in the order it is drawn. A document is signed with a first and a last name. */
export function draftProblems(version: AgreementVersion, draft: AgreeDraft): AgreeProblem[] {
  const found = agreeProblems(version, draft.form, draft.recorder.signature()).map((p) => ({
    ...p,
    message: WORDS[p.message] ?? p.message,
  }));
  if (!draft.form.lastName.trim()) {
    const signature = found.findIndex((p) => p.field === "signature");
    found.splice(signature < 0 ? found.length : signature, 0, {
      field: "lastName",
      message: LAST_NAME,
    });
  }
  return found;
}

/** The part of the form a missing field is drawn in: the two names share a row. */
export function placeOf(field: string): string {
  if (field === "firstName" || field === "lastName") return "names";
  return field.replace(/^note:/, "answer:");
}

export function AgreeFields({
  version: asked,
  forName,
  forFirstName,
  draft,
  onChange,
  onDrawing,
  onPlace,
  onFocus,
}: {
  version: AgreementVersion;
  /** Agreeing for a child: their name. */
  forName?: string | null;
  /** Their first name, which the words say; without it, their name as given. */
  forFirstName?: string | null;
  draft: AgreeDraft;
  /** The draft changed: its form is the one given, its signature is in its recorder. */
  onChange: (form: AgreeForm) => void;
  /** Told while a signature is being drawn, so the screen can stop scrolling meanwhile. */
  onDrawing?: (drawing: boolean) => void;
  /** Told where each part of the form is drawn, from the form's top. */
  onPlace?: (place: string, y: number, height: number) => void;
  /** Told which part of the form the keyboard was opened for. */
  onFocus?: (place: string) => void;
}) {
  const { form } = draft;
  const child = forName ? childFirstName(forFirstName || forName) : null;
  const version = child === null ? asked : wordedForChild(asked, child);
  const problems = draft.tried ? draftProblems(version, draft) : [];
  const problemOf = (field: string) => problems.find((p) => p.field === field)?.message ?? null;
  const placed = (place: string) => ({
    onLayout: (e: { nativeEvent: { layout: { y: number; height: number } } }) =>
      onPlace?.(place, e.nativeEvent.layout.y, e.nativeEvent.layout.height),
  });
  const questions = version.questions ?? [];
  // A health form's line or two are quiet words over its questions; anything longer is a document.
  const words = documentBlocks(version.body);
  const quiet =
    questions.length > 0 && words.length <= 2 && words.every((block) => block.type === "paragraph");
  const guardian =
    child === null
      ? null
      : `Your name, as ${child ? `${child}'s` : "your child's"} parent or guardian`;
  // Heard with whose name it is, when those words are drawn apart from the boxes.
  const heard = (label: string, problem: string | null) =>
    guardian
      ? { accessibilityLabel: fieldLabel(`${guardian}, ${label}`, "required", problem) }
      : {};
  return (
    <View style={styles.form}>
      <AgreementText version={version} quiet={quiet} />
      {child !== null && questions.length ? (
        <Text style={styles.about}>{`Answer for ${child || "your child"}.`}</Text>
      ) : null}
      {questions.map((q) => {
        const answer = form.answers[q.key] ?? { yes: null, note: "" };
        const set = (next: Partial<typeof answer>) =>
          onChange({ ...form, answers: { ...form.answers, [q.key]: { ...answer, ...next } } });
        const problem = problemOf(`answer:${q.key}`);
        return (
          <View
            key={q.key}
            style={styles.question}
            accessibilityRole="radiogroup"
            {...placed(`answer:${q.key}`)}
          >
            <Text style={[styles.body, styles.bold]}>{q.text}</Text>
            <View style={styles.answers}>
              {([true, false] as const).map((yes) => {
                const chosen = answer.yes === yes;
                return (
                  <Pressable
                    key={String(yes)}
                    accessibilityRole="radio"
                    accessibilityLabel={`${q.text}: ${yes ? "Yes" : "No"}`}
                    accessibilityState={{ checked: chosen }}
                    aria-checked={chosen}
                    onPress={() => set({ yes })}
                    style={[
                      styles.answer,
                      problem ? styles.missed : null,
                      chosen ? styles.chosen : null,
                    ]}
                  >
                    <Text style={[styles.body, styles.bold, chosen ? styles.chosenText : null]}>
                      {yes ? "Yes" : "No"}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {problem ? <Problem words={problem} /> : null}
            {answer.yes && q.noteOnYes ? (
              <Field
                label="More about it"
                need="optional"
                value={answer.note}
                multiline
                numberOfLines={3}
                textAlignVertical="top"
                maxLength={NOTE_MAX}
                onFocus={() => onFocus?.(`answer:${q.key}`)}
                onChangeText={(note) => set({ note })}
                error={problemOf(`note:${q.key}`)}
              />
            ) : null}
          </View>
        );
      })}
      <View style={styles.part} {...placed("ticked")}>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: form.ticked }}
          aria-checked={form.ticked}
          accessibilityLabel={version.tickLabel}
          onPress={() => onChange({ ...form, ticked: !form.ticked })}
          style={styles.tick}
        >
          <View
            style={[
              styles.box,
              problemOf("ticked") ? styles.missed : null,
              form.ticked ? styles.chosen : null,
            ]}
          >
            {form.ticked ? <Icon icon={Check} size={18} tone="onPrimary" /> : null}
          </View>
          <Text style={[styles.body, styles.tickLabel]}>{version.tickLabel}</Text>
        </Pressable>
        {problemOf("ticked") ? <Problem words={problemOf("ticked") as string} /> : null}
      </View>
      <View style={styles.part} {...placed("names")}>
        {guardian ? <Text style={[styles.body, styles.bold]}>{guardian}</Text> : null}
        <View style={styles.names}>
          <View style={styles.name}>
            <Field
              label="First name"
              need="required"
              missing={FIRST_NAME}
              {...heard("First name", problemOf("firstName"))}
              value={form.firstName}
              autoComplete="given-name"
              maxLength={TYPED_NAME_MAX}
              onFocus={() => onFocus?.("names")}
              onChangeText={(firstName) => onChange({ ...form, firstName })}
              error={problemOf("firstName")}
            />
          </View>
          <View style={styles.name}>
            <Field
              label="Last name"
              need="required"
              missing={LAST_NAME}
              {...heard("Last name", problemOf("lastName"))}
              value={form.lastName}
              autoComplete="family-name"
              maxLength={TYPED_NAME_MAX}
              onFocus={() => onFocus?.("names")}
              onChangeText={(lastName) => onChange({ ...form, lastName })}
              error={problemOf("lastName")}
            />
          </View>
        </View>
      </View>
      {version.how === "drawn" ? (
        <View {...placed("signature")}>
          <SignaturePad
            recorder={draft.recorder}
            problem={problemOf("signature")}
            onChange={() => onChange(form)}
            onDrawing={onDrawing}
          />
        </View>
      ) : null}
    </View>
  );
}

function Problem({ words }: { words: string }) {
  return (
    <Text style={styles.error} accessibilityLiveRegion="polite">
      {words}
    </Text>
  );
}

const styles = StyleSheet.create({
  form: { gap: theme.space.md },
  part: { gap: 6 },
  body: {
    fontSize: theme.font.body,
    lineHeight: 22,
    color: theme.color.text,
    fontFamily: theme.font.family,
  },
  bold: { fontWeight: "600" },
  about: {
    fontSize: theme.font.small,
    lineHeight: 20,
    color: theme.color.muted,
    fontFamily: theme.font.family,
  },
  question: {
    gap: 10,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.color.border,
    borderRadius: theme.radius,
  },
  answers: { flexDirection: "row", gap: theme.space.sm },
  answer: {
    flex: 1,
    minHeight: theme.target,
    borderWidth: 1,
    borderColor: theme.color.border,
    borderRadius: theme.radius,
    backgroundColor: theme.color.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  chosen: { backgroundColor: theme.color.primary, borderColor: theme.color.primary },
  chosenText: { color: theme.color.onPrimary },
  missed: { borderColor: theme.color.danger },
  tick: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: theme.target,
  },
  box: {
    width: 28,
    height: 28,
    borderWidth: 2,
    borderColor: theme.color.muted,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  tickLabel: { flex: 1 },
  names: { flexDirection: "row", gap: 12 },
  name: { flex: 1, minWidth: 0 },
  error: {
    fontSize: theme.font.small,
    lineHeight: 18,
    color: theme.color.dangerText,
    fontFamily: theme.font.family,
  },
});
