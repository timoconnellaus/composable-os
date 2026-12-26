// Your health (stage 177, ADR 2372), in a member's phone app: what staff need before they, or
// their child, can train, sent from here, and once it is read, until when they are OK to train and
// the one line their coaches see. Agreed drawing: .kim/mockups/gym/health-holds/index.html,
// #health-3 to #health-5.
//
// The answers themselves are not here (they are under Agreements, for whoever gave them), and a
// letter is never kept on the phone: AddPhoto sends it to the host as a private file, which only
// the staff who read health answers can open.
import {
  type HealthCheck,
  type HealthHooks,
  type HealthPerson,
  healthErrorWords,
  healthPeople,
  healthWords,
  type PhotoUpload,
  readersLine,
  say,
} from "@composable-os/client";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { EmptyState } from "../native-base/empty-state.tsx";
import { Field, Form } from "../native-base/field.tsx";
import { List } from "../native-base/list.tsx";
import { Notice } from "../native-base/notice.tsx";
import { NoticeCard } from "../native-base/notice-card.tsx";
import { Row } from "../native-base/row.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";
import { AddPhoto, type PhotoDevice } from "../native-photos/add-photo.tsx";

export interface HealthParts {
  /** `createHealthHooks`. */
  health: HealthHooks;
  /** The phone's camera and files, for a letter. */
  device: PhotoDevice;
  /** `createPhotoUpload`. */
  upload: PhotoUpload;
  /** Opens the page to take to the doctor. Without it, the screen says what the letter needs. */
  onLetterForm?: (checkId: string) => Promise<void>;
}

export function HealthScreen({
  health,
  back,
  onBack,
  book,
  ...parts
}: HealthParts & {
  /** Where the way back goes. */
  back: string;
  onBack: () => void;
  /** Once they are OK to train: the way to book, in the app's words. */
  book?: { label: string; onPress: () => void };
}) {
  const asked = health.useHealth();
  const { data, refetch } = asked;
  const people = healthPeople(data);
  const checks = people.flatMap((p) => p.checks);
  const letterAsked = people.some(
    (p) => !p.parentAnswers && p.checks.some((c) => c.wants === "letter" && !c.sentAt),
  );
  const clear = checks.length > 0 && checks.every((c) => !c.held);
  return (
    <Screen>
      <BackHeader back={back} onBack={onBack} title="Your health" />
      {!data ? (
        asked.isPending ? (
          <ActivityIndicator color={theme.color.muted} accessibilityLabel="Loading" />
        ) : (
          <EmptyState
            title="We could not load this"
            line="Check your connection and try again."
            action={{ label: "Try again", onPress: () => void refetch?.() }}
          />
        )
      ) : people.length ? (
        <>
          {people.map((person) => (
            <PersonHealth
              key={person.personId}
              person={person}
              letterWords={data.letterWords}
              readers={data.readers}
              health={health}
              onSent={() => void refetch?.()}
              {...parts}
            />
          ))}
          {clear && book ? <Button size="large" {...book} /> : null}
          {letterAsked ? <Button quiet label="I'll do it later" onPress={onBack} /> : null}
        </>
      ) : (
        <EmptyState
          title="Nothing to send"
          line="We'll ask here if we need a letter or an answer."
        />
      )}
    </Screen>
  );
}

function PersonHealth({
  person,
  letterWords,
  readers,
  ...rest
}: {
  person: HealthPerson;
  letterWords: string;
  readers: readonly string[];
  onSent: () => void;
} & HealthParts) {
  if (person.parentAnswers) {
    return (
      <NoticeCard
        title="Ask your parent or guardian"
        line="They answer health questions for you, in their own account."
      />
    );
  }
  return (
    <View style={styles.part}>
      {person.checks.map((check) => (
        <Check key={check.id} check={check} person={person} letterWords={letterWords} {...rest} />
      ))}
      {person.paymentWaits ? (
        <NoticeCard
          title={
            person.firstName
              ? `${person.firstName}'s first payment starts when they can train.`
              : "Your first payment starts when you can train."
          }
        />
      ) : null}
      <Text size="small" tone="muted">
        {readersLine(readers, person.firstName)}
      </Text>
    </View>
  );
}

function Check({
  check,
  person,
  letterWords,
  health,
  device,
  upload,
  onLetterForm,
  onSent,
}: {
  check: HealthCheck;
  person: HealthPerson;
  letterWords: string;
  onSent: () => void;
} & HealthParts) {
  const words = healthWords(check, {
    child: person.firstName,
    letterWords,
    joining: person.paymentWaits,
  });
  const [again, setAgain] = useState(false);
  const ready = check.wants === null;
  const letter = check.wants === "letter";
  // Asked for now, or a newer letter for one already sent or running out.
  const asking = (letter || check.wants === "words") && !check.sentAt;
  return (
    <View style={styles.part}>
      {ready || check.sentAt ? (
        <NoticeCard title={words.title} line={words.line} />
      ) : (
        <View style={styles.words}>
          <Text size="heading" weight="semibold" accessibilityRole="header">
            {words.title}
          </Text>
          <Text>{words.line}</Text>
        </View>
      )}
      {check.asked ? (
        <List>
          <Row title="What we need" detail={check.asked} />
        </List>
      ) : null}
      {check.coachLine ? (
        <List>
          <Row title={say("What we told your {term:staffmembers}")} detail={check.coachLine} />
        </List>
      ) : null}
      {check.wants === "words" && asking ? (
        <SendWords check={check} person={person} health={health} onSent={onSent} />
      ) : null}
      {check.canSend && (letter ? asking || again : again) ? (
        <SendLetter
          check={check}
          person={person}
          health={health}
          device={device}
          upload={upload}
          onSent={() => {
            setAgain(false);
            onSent();
          }}
        />
      ) : null}
      {letter && asking && onLetterForm ? (
        <LetterForm onOpen={() => onLetterForm(check.id)} />
      ) : null}
      {check.canSend && !again && (ready || check.sentAt) ? (
        <Button quiet label="Send another letter" onPress={() => setAgain(true)} />
      ) : null}
    </View>
  );
}

/** A photo or a file of the letter: on the host first, then given to this check. */
function SendLetter({
  check,
  person,
  health,
  device,
  upload,
  onSent,
}: { check: HealthCheck; person: HealthPerson; onSent: () => void } & HealthParts) {
  const send = health.useSendHealth();
  const [failed, setFailed] = useState<{ file: string; said: string } | null>(null);
  const give = async (file: string) => {
    setFailed(null);
    try {
      await send.mutateAsync({ checkId: check.id, file });
      onSent();
    } catch (error) {
      setFailed({ file, said: healthErrorWords(error) });
    }
  };
  return (
    <>
      <AddPhoto
        use="private"
        {...(person.firstName ? { person: person.personId } : {})}
        device={device}
        upload={upload}
        onAdded={(file) => void give(file.id)}
        onRemoved={() => setFailed(null)}
      />
      {failed ? (
        <View accessibilityRole="alert">
          <Notice
            tone="failed"
            message={failed.said}
            action="Try again"
            onAction={() => void give(failed.file)}
          />
        </View>
      ) : null}
    </>
  );
}

function SendWords({
  check,
  person,
  health,
  onSent,
}: {
  check: HealthCheck;
  person: HealthPerson;
  health: HealthHooks;
  onSent: () => void;
}) {
  const send = health.useSendHealth();
  const [words, setWords] = useState("");
  const [said, setSaid] = useState<string | null>(null);
  const submit = async () => {
    setSaid(null);
    try {
      await send.mutateAsync({ checkId: check.id, words: words.trim() });
      onSent();
    } catch (error) {
      setSaid(healthErrorWords(error));
    }
  };
  return (
    <Form onSubmit={() => void submit()}>
      <Field
        label={person.firstName ? `How ${person.firstName} is now` : "How you are now"}
        need="required"
        missing={person.firstName ? `Say how ${person.firstName} is` : "Say how you are"}
        value={words}
        onChangeText={setWords}
        error={said}
        maxLength={1000}
        multiline
      />
      <Button size="large" label="Send" submit busy={send.isPending} />
    </Form>
  );
}

function LetterForm({ onOpen }: { onOpen: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const open = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await onOpen();
    } catch {
      setFailed(true);
    }
    setBusy(false);
  };
  return (
    <>
      <Button quiet label="Get a form for your doctor" busy={busy} onPress={() => void open()} />
      {failed ? (
        <Text tone="danger" accessibilityRole="alert">
          We couldn't get the form. Check your signal and try again.
        </Text>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  part: { gap: theme.space.md },
  words: { gap: theme.space.xs },
});
