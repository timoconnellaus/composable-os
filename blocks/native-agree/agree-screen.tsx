// Agree to one document (stage 44 step 5), for the mobile app: the version the host gave, its
// words, a health form's questions, the tick label and its box, the typed name and, for a document
// agreed to by drawing, the signature pad (agree-fields.tsx). "Agree" hands what the person gave
// to `onAgree`, which calls the host (me.agreements.accept). The same logic as the web block
// (@composable-os/client), drawn with React Native.
//
// It decides nothing: the version, whether it is due, who may agree and whether what was given is
// acceptable are the host's. What a person types, draws and answers stays in this component's
// memory and is cleared once `onAgree` succeeds.
import {
  type AgreeInput,
  type AgreementVersion,
  agreeErrorWords,
  agreeInput,
  type DueReason,
  dueReasonWords,
} from "@composable-os/client";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Button } from "../native-base/button.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";
import { AgreeFields, draftProblems, newDraft } from "./agree-fields.tsx";

export { AgreementText } from "./agreement-text.tsx";

/** Render it with `key={version.id}`: a new version is a new form, with nothing carried over. */
export function Agree({
  version,
  forName,
  forFirstName,
  reason,
  submitLabel = "Agree",
  onAgree,
  secondary,
  onDrawing,
}: {
  version: AgreementVersion;
  /** Agreeing for a child: their name, and the first name the words say. */
  forName?: string | null;
  forFirstName?: string | null;
  reason?: DueReason | null;
  submitLabel?: string;
  onAgree: (input: AgreeInput) => Promise<void> | void;
  secondary?: { label: string; onPress: () => void };
  /** Told while a signature is being drawn, so the screen can stop scrolling meanwhile. */
  onDrawing?: (drawing: boolean) => void;
}) {
  const [draft, setDraft] = useState(() => newDraft(version));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setError(null);
    if (draftProblems(version, draft).length) {
      setDraft((now) => ({ ...now, tried: true }));
      return;
    }
    setBusy(true);
    try {
      await onAgree(agreeInput(version, draft.form, draft.recorder.signature()));
      setDraft(newDraft(version));
    } catch (e) {
      setError(agreeErrorWords(e));
    } finally {
      setBusy(false);
    }
  }

  const because = reason ? dueReasonWords(reason) : null;
  return (
    <View style={styles.form}>
      <View>
        <Text style={styles.title} accessibilityRole="header">
          {version.title}
        </Text>
        <Text style={styles.muted}>
          {`Version ${version.number}${forName ? ` · for ${forName}` : ""}`}
        </Text>
        {because ? <Text style={styles.body}>{because}</Text> : null}
      </View>
      <AgreeFields
        version={version}
        forName={forName}
        forFirstName={forFirstName}
        draft={draft}
        onChange={(form) => setDraft((now) => ({ ...now, form }))}
        onDrawing={onDrawing}
      />
      {error ? (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      <Button label={submitLabel} busy={busy} onPress={submit} />
      {secondary ? <Button quiet label={secondary.label} onPress={secondary.onPress} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: theme.space.md },
  title: {
    fontSize: theme.font.title,
    fontWeight: "600",
    color: theme.color.text,
    fontFamily: theme.font.family,
  },
  muted: { fontSize: theme.font.small, color: theme.color.muted, fontFamily: theme.font.family },
  body: {
    fontSize: theme.font.body,
    color: theme.color.text,
    fontFamily: theme.font.family,
    lineHeight: 22,
  },
  error: {
    fontSize: theme.font.small,
    color: theme.color.dangerText,
    fontFamily: theme.font.family,
  },
});
