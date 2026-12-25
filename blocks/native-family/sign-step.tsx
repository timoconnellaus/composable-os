// A parent or guardian signs that a child may join (stage 163, ADR 2232), for the mobile app: the
// whole phone, when the host refused a booking or a plan until it is done (`guardian_signs`), or
// from the child's page under Family. A parent reads the sentence, says what they are to the child
// and types their name. Someone who joins alone gives a parent's name and email instead, and that
// parent is sent a link. Who has to sign, the sentence and the link are the host's; what is typed
// is in this component's memory only.
import {
  familyErrorWords,
  forgetAfter,
  RELATIONSHIPS,
  type SigningHooks,
  type SigningRefusal,
} from "@composable-os/client";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { Button } from "../native-base/button.tsx";
import { Field, Form } from "../native-base/field.tsx";
import { List } from "../native-base/list.tsx";
import { Banner } from "../native-base/notice.tsx";
import { NoticeCard } from "../native-base/notice-card.tsx";
import { OptionRow } from "../native-base/option-row.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";
import { useWholeScreen } from "../native-base/whole-screen.ts";
import { Page } from "./page.tsx";

type Asked = Pick<SigningRefusal, "personId" | "self" | "name" | "state" | "by">;

interface StepProps {
  /** The host's refusal, or the child's own state from Family. */
  asked: Asked;
  hooks: SigningHooks;
  /** Where the way back goes: the class's name, the child's. */
  back: string;
  onBack: () => void;
  /** Signed: the caller tries again. The button stays busy until that is over. */
  onSigned: () => Promise<void> | void;
}

export function SignStep(props: StepProps) {
  useWholeScreen();
  return props.asked.self ? <AskParent {...props} /> : <ParentSigns {...props} />;
}

function ParentSigns({ asked, hooks, back, onBack, onSigned }: StepProps) {
  const statement = hooks.useSignStatement(asked.personId);
  const sign = hooks.useSignForChild();
  const [relationship, setRelationship] = useState<string | null>(null);
  const [typedName, setTypedName] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const title = `Sign for ${asked.name}`;

  async function save() {
    if (busy) return;
    if (!relationship) {
      setProblem(`Choose what you are to ${asked.name}`);
      return;
    }
    setProblem(null);
    setBusy(true);
    try {
      await forgetAfter(sign, {
        personId: asked.personId,
        typedName: typedName.trim(),
        relationship,
      });
      await onSigned();
    } catch (error) {
      setProblem(familyErrorWords(error));
    } finally {
      setBusy(false);
    }
  }

  if (!statement.data) {
    return (
      <Page
        back={back}
        onBack={onBack}
        title={title}
        problem={statement.error ? "We could not load this. Check your connection." : null}
      >
        {statement.error ? null : <ActivityIndicator color={theme.color.muted} />}
      </Page>
    );
  }
  return (
    <Form onSubmit={() => void save()}>
      <Page
        back={back}
        onBack={() => {
          if (!busy) onBack();
        }}
        title={title}
        problem={problem}
        actions={<Button size="large" submit label={title} busy={busy} />}
      >
        <Text>{statement.data.statement}</Text>
        <View style={styles.group}>
          <Text tone="muted">{`I am ${asked.name}'s`}</Text>
          <View accessibilityRole="radiogroup" accessibilityLabel={`I am ${asked.name}'s`}>
            <List>
              {RELATIONSHIPS.map((r) => (
                <OptionRow
                  key={r}
                  title={r}
                  hasDetail={false}
                  selected={relationship === r}
                  onPress={() => setRelationship(r)}
                />
              ))}
            </List>
          </View>
        </View>
        <Field
          label="Your full name"
          need="required"
          missing="Type your name to sign"
          autoComplete="name"
          value={typedName}
          onChangeText={setTypedName}
        />
      </Page>
    </Form>
  );
}

function AskParent({ asked, hooks, back, onBack }: StepProps) {
  const ask = hooks.useAskToSign();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [waitingFor, setWaitingFor] = useState(asked.state === "waiting" ? asked.by : null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send() {
    if (busy) return;
    setProblem(null);
    setBusy(true);
    try {
      await forgetAfter(ask, { name: name.trim(), email: email.trim() });
      setWaitingFor(name.trim());
    } catch (error) {
      setProblem(familyErrorWords(error));
    } finally {
      setBusy(false);
    }
  }

  if (waitingFor) {
    return (
      <Page
        back={back}
        onBack={onBack}
        title="A parent or guardian signs"
        actions={
          <>
            <Button size="large" label="Back" onPress={onBack} />
            <Button
              size="large"
              quiet
              label="Send another link"
              onPress={() => setWaitingFor(null)}
            />
          </>
        }
      >
        <NoticeCard
          title={`Waiting for ${waitingFor} to sign`}
          line="They have an email from us with a link. We'll email you when it's done, and then you can join."
        />
      </Page>
    );
  }
  return (
    <Form onSubmit={() => void send()}>
      <Page
        back={back}
        onBack={() => {
          if (!busy) onBack();
        }}
        title="A parent or guardian signs"
        problem={problem}
        actions={<Button size="large" submit label="Send them the link" busy={busy} />}
      >
        <Text>We'll email them a link to read and sign. You can join once they have.</Text>
        <Field
          label="Their name"
          need="required"
          missing="Add their name"
          value={name}
          onChangeText={setName}
        />
        <Field
          label="Their email"
          need="required"
          missing="Add their email"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          value={email}
          onChangeText={setEmail}
        />
      </Page>
    </Form>
  );
}

const styles = StyleSheet.create({
  group: { gap: theme.space.xs },
});
