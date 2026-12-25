import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Pressable, StyleSheet, Text, TextInput, type TextInputProps, View } from "react-native";
import { theme } from "./theme.ts";

// The one rule for a form's fields (screen standard E2, ADR 1317), as the web's field has it
// (packages/ui field): a Field says its own `need`, and everything follows from that one setting.
//
//   <Form onSubmit={save}>
//     <Field label="First name" need="required" missing="Add a first name" value={…} … />
//     <Field label="Last name" need="optional" value={…} … />        "Last name (optional)"
//     <Field label="Email" need="optional" extra="Add email" value={…} … />   behind "+ Add email"
//     <Button label="Add" submit />                 never disabled for a missing field
//   </Form>
//
// Pressing the Form's button with a required field empty puts the caret in the first one and says
// under each what it needs; `onSubmit` runs only when nothing is missing. A Field with no `need`
// is not a question: no mark, no check.

/** Whether a field must be filled. */
export type Need = "required" | "optional";

/** The words that mark an optional field's label. */
export const OPTIONAL = "(optional)";

/** What a Field needs of the person: a required one carries the words shown when it is missed. */
export type FieldNeedProps =
  | { need: "required"; missing: string }
  | { need?: "optional" | undefined; missing?: string | undefined };

interface FormField {
  /** True when it is required and empty; its words show from then until it is filled. */
  check(): boolean;
  focus(): void;
}

const FormContext = createContext<{ fields: Set<FormField>; submit: () => void } | null>(null);

/**
 * A form whose button is never held back for a missing field. Its `<Button submit />` checks every
 * Field in it, in the order they are drawn: with one missing, the caret goes to the first and each
 * says what it needs; with none, `onSubmit` runs.
 */
export function Form({ onSubmit, children }: { onSubmit: () => void; children: ReactNode }) {
  const [fields] = useState(() => new Set<FormField>());
  const latest = useRef(onSubmit);
  latest.current = onSubmit;
  const form = useMemo(
    () => ({
      fields,
      submit: () => {
        const missing = [...fields].filter((field) => field.check());
        if (missing.length) missing[0]?.focus();
        else latest.current();
      },
    }),
    [fields],
  );
  return <FormContext.Provider value={form}>{children}</FormContext.Provider>;
}

/** What the Form's button does when pressed: null outside a Form. */
export function useFormSubmit(): (() => void) | null {
  return useContext(FormContext)?.submit ?? null;
}

/**
 * A field's place in its Form, for a part that holds a value and is not a text Field (a date, a
 * pick): whether it was missed at the last press and is still empty.
 */
export function useFormField({
  need,
  empty,
  focus,
}: {
  need: Need | undefined;
  empty: boolean;
  focus?: () => void;
}): boolean {
  const form = useContext(FormContext);
  const [missed, setMissed] = useState(false);
  const latest = useRef({ need, empty, focus });
  latest.current = { need, empty, focus };
  useEffect(() => {
    if (!form) return;
    const entry: FormField = {
      check: () => {
        const now = latest.current.need === "required" && latest.current.empty;
        setMissed(now);
        return now;
      },
      focus: () => latest.current.focus?.(),
    };
    form.fields.add(entry);
    return () => {
      form.fields.delete(entry);
    };
  }, [form]);
  useEffect(() => {
    if (missed && !empty) setMissed(false);
  }, [missed, empty]);
  return need === "required" && missed && empty;
}

/** A field's label as a screen reader says it: its need, then what is wrong with it. */
export function fieldLabel(label: string, need: Need | undefined, said?: string | null): string {
  const named =
    need === "optional"
      ? `${label} ${OPTIONAL}`
      : need === "required"
        ? `${label}, required`
        : label;
  return said ? `${named}. ${said}` : named;
}

/**
 * A labelled text field, with an error under it when there is one. `need` marks it and has its
 * Form check it; `extra` (an optional field a form rarely needs) keeps it behind a link of those
 * words until it is opened or holds a value.
 */
export function Field({
  label,
  error,
  need,
  missing,
  extra,
  ...input
}: TextInputProps &
  FieldNeedProps & {
    label: string;
    error?: string | null;
    /** The words of the link an optional field sits behind: "Add email", drawn "+ Add email". */
    extra?: string | undefined;
  }) {
  // Only its focus is used; typed that way so every app's React Native types agree.
  const ref = useRef<{ focus(): void } | null>(null);
  const empty = !String(input.value ?? "").trim();
  const missed = useFormField({ need, empty, focus: () => ref.current?.focus() });
  const [opened, setOpened] = useState(false);
  // What is wrong with it: the screen's own error first, else what it needs.
  const said = error || (missed ? missing : null);
  if (extra !== undefined && !opened && empty) {
    return (
      <Pressable accessibilityRole="button" onPress={() => setOpened(true)} style={styles.extra}>
        <Text style={styles.extraLabel}>+ {extra}</Text>
      </Pressable>
    );
  }
  return (
    <View style={styles.field}>
      <Text style={styles.label}>
        {label}
        {need === "optional" ? ` ${OPTIONAL}` : ""}
      </Text>
      <TextInput
        ref={(node: { focus(): void } | null) => {
          ref.current = node;
        }}
        accessibilityLabel={fieldLabel(label, need, said)}
        placeholderTextColor={theme.color.muted}
        keyboardAppearance={theme.dark ? "dark" : "light"}
        style={[styles.input, said ? styles.invalid : null]}
        // Opened by its link: the caret goes to it.
        autoFocus={extra !== undefined && opened}
        {...input}
      />
      {said ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {said}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: theme.space.xs },
  label: { fontSize: theme.font.small, color: theme.color.muted, fontFamily: theme.font.family },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: theme.color.border,
    borderRadius: theme.radius,
    paddingHorizontal: theme.space.sm + 4,
    fontSize: theme.font.body,
    color: theme.color.text,
    fontFamily: theme.font.family,
  },
  invalid: { borderColor: theme.color.danger },
  error: {
    fontSize: theme.font.small,
    color: theme.color.dangerText,
    fontFamily: theme.font.family,
  },
  // A 44-high target for a line of small words.
  extra: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
  extraLabel: {
    fontSize: theme.font.body,
    color: theme.color.primaryText,
    fontFamily: theme.font.family,
  },
});
