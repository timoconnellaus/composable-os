// My agreements (stage 44 step 5), for the mobile app: what the signed-in member and each child
// linked to them has agreed to (the document, the version, when, how and by whom), what is due
// (with a notice when a document changed), the signed PDF, and a health form's answers to update.
// With `personId`, one child's only. What it shows is the host's: a name typed and a signature
// appear only to whoever agreed, and a child sees no guardian's name or signature.
//
// A child's due documents take the whole phone one by one (the native-agree block's step), and end
// on what they can do now; the member's own open where they are.
//
// The PDF needs the app's own way to open a file fetched with the session (`onDownload`): the
// host's route is `agreementPdfPath(id)` on the host's address, with the access token.
import {
  type AcceptanceSummary,
  type AgreementsHooks,
  agreedByWords,
  agreementTime,
  childFirstName,
  copyWords,
  countsWords,
  type DueDocument,
  type DuePerson,
  dueReasonWords,
  endsSoonWords,
  forgetAfter,
  type RefusedDocument,
  wordedForChild,
} from "@composable-os/client";
import { type ReactElement, type ReactNode, useState } from "react";
import { ActivityIndicator, SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { Agree, AgreementText } from "../native-agree/agree-screen.tsx";
import { AgreementStep } from "../native-agree/agreement-step.tsx";
import { ActionBar } from "../native-base/action-bar.tsx";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { Fact } from "../native-base/fact.tsx";
import { List } from "../native-base/list.tsx";
import { Screen } from "../native-base/screen.tsx";
import { theme } from "../native-base/theme.ts";
import { useWholeScreen } from "../native-base/whole-screen.ts";

type Hooks = Pick<AgreementsHooks, "useDue" | "useMine" | "useAcceptance" | "useAccept">;

/** A child's documents being agreed to, as they were when "Read and agree" was pressed. */
interface ForChild {
  /** Their first name, for "Mia can book now". */
  name: string;
  documents: RefusedDocument[];
  rows: { id: string; title: string; health: boolean }[];
}

const childAgreedWords = (name: string) => `${name}'s agreements are done`;

export function MyAgreementsScreen({
  agreements,
  personId,
  onDownload,
  above,
  childAgreed = childAgreedWords,
}: {
  agreements: Hooks;
  /** One child's agreements only. Default: the member's and each child's. */
  personId?: string;
  /** Opens an acceptance's signed PDF (the app fetches it with its session). */
  onDownload?: (acceptanceId: string) => void;
  /** Over the list, not over a child's documents: the way back to where it was opened from. */
  above?: ReactNode;
  /** The title once everything due for a child is agreed to: "Mia can book now". */
  childAgreed?: (firstName: string) => string;
}) {
  const due = agreements.useDue();
  const mine = agreements.useMine();
  const [said, setSaid] = useState<string | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [child, setChild] = useState<ForChild | null>(null);
  const [done, setDone] = useState<{ told: boolean } | null>(null);
  useWholeScreen(child !== null);
  const reload = () => {
    due.refetch?.();
    mine.refetch?.();
  };
  const toList = () => {
    setChild(null);
    setDone(null);
  };
  if (child && done) {
    return (
      <ChildDone child={child} title={childAgreed(child.name)} told={done.told} onBack={toList} />
    );
  }
  if (child) {
    return (
      <AgreementStep
        agreements={agreements}
        documents={child.documents}
        back="Agreements"
        onBack={toList}
        submitLabel="Agree"
        onAgreed={(result) => {
          setSaid(null);
          reload();
          // Nothing was agreed here (it left what is due while the form was open): the list says.
          if (result.agreed) setDone(result);
          else toList();
        }}
      />
    );
  }
  let content: ReactElement;
  if (due.isPending || mine.isPending) content = <ActivityIndicator color={theme.color.muted} />;
  else if (due.error || mine.error || !due.data || !mine.data) {
    content = (
      <Text style={styles.body} accessibilityRole="alert">
        We could not load your agreements. Try again soon.
      </Text>
    );
  } else {
    const me = due.data.people.find((p) => p.self)?.personId ?? null;
    const items = mine.data.items;
    content = (
      <>
        {said ? <Text style={styles.body}>{said}</Text> : null}
        {due.data.people
          .filter((p) => !personId || p.personId === personId)
          .map((person) => (
            <PersonSection
              key={person.personId}
              person={person}
              me={me}
              items={items.filter((a) => a.personId === person.personId)}
              agreements={agreements}
              onDownload={onDownload}
              onDrawing={setDrawing}
              onChild={(pressed) => setChild(forChild(person, pressed))}
              onAgreed={(text) => {
                setSaid(text);
                reload();
              }}
            />
          ))}
      </>
    );
  }
  return (
    <View style={styles.safe}>
      {above}
      <SafeAreaView style={styles.safe}>
        <ScrollView contentContainerStyle={styles.content} scrollEnabled={!drawing}>
          <View style={styles.wrap}>{content}</View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

/** Everything due for a child, the one pressed first. */
function forChild(person: DuePerson, pressed: DueDocument): ForChild {
  const items = [pressed, ...person.due.filter((d) => d.documentId !== pressed.documentId)];
  return {
    name: childFirstName(person.firstName || person.name) || person.name,
    documents: items.map((d) => ({
      documentId: d.documentId,
      title: d.title,
      versionId: d.version.id,
      personId: person.personId,
    })),
    rows: items.map((d) => ({
      id: d.documentId,
      title: d.title,
      health: d.version.kind === "health",
    })),
  };
}

/** Everything due for a child is agreed to: what it was, and what they can do now. */
function ChildDone({
  child,
  title,
  told,
  onBack,
}: {
  child: ForChild;
  title: string;
  /** They had asked for it: the host tells them. */
  told: boolean;
  onBack: () => void;
}) {
  return (
    <View style={styles.safe}>
      <View style={styles.page}>
        <Screen>
          <BackHeader
            back="Agreements"
            onBack={onBack}
            title={title}
            line={told ? "We've told them." : null}
          />
          <List>
            {child.rows.map((row, i) => (
              <Fact
                key={row.id}
                label={row.title}
                value={row.health ? "Answered" : "Agreed"}
                tick
                divider={i > 0}
              />
            ))}
          </List>
        </Screen>
      </View>
      <ActionBar actions={<Button size="large" label="Done" onPress={onBack} />} />
    </View>
  );
}

function PersonSection({
  person,
  me,
  items,
  agreements,
  onDownload,
  onDrawing,
  onChild,
  onAgreed,
}: {
  person: DuePerson;
  me: string | null;
  items: AcceptanceSummary[];
  agreements: Hooks;
  onDownload: ((acceptanceId: string) => void) | undefined;
  onDrawing: (drawing: boolean) => void;
  onChild: (item: DueDocument) => void;
  onAgreed: (said: string) => void;
}) {
  const soon = person.canAgree ? (person.soon ?? []) : [];
  return (
    <View style={styles.wrap}>
      <Text style={styles.title} accessibilityRole="header">
        {person.self ? "Your agreements" : `${person.name}'s agreements`}
      </Text>
      {person.due.length ? (
        person.due.map((item) => (
          <DueItem
            key={item.documentId}
            person={person}
            item={item}
            agreements={agreements}
            onDrawing={onDrawing}
            onChild={() => onChild(item)}
            onAgreed={onAgreed}
          />
        ))
      ) : soon.length ? null : (
        <Text style={styles.muted}>Nothing to agree to.</Text>
      )}
      {soon.map((item) => (
        <DueItem
          key={item.documentId}
          person={person}
          item={item}
          runsOut={endsSoonWords(item.endsOn)}
          agreements={agreements}
          onDrawing={onDrawing}
          onChild={() => onChild(item)}
          onAgreed={onAgreed}
        />
      ))}
      {items.map((acceptance) => (
        <AcceptanceItem
          key={acceptance.id}
          acceptance={acceptance}
          me={me}
          agreements={agreements}
          onDownload={onDownload}
        />
      ))}
    </View>
  );
}

function DueItem({
  person,
  item,
  runsOut,
  agreements,
  onDrawing,
  onChild,
  onAgreed,
}: {
  person: DuePerson;
  item: DueDocument;
  /** It still counts and runs out soon: the words that say when. */
  runsOut?: string;
  agreements: Pick<Hooks, "useAccept">;
  onDrawing: (drawing: boolean) => void;
  /** A child's: it is agreed to on a screen of its own. */
  onChild: () => void;
  onAgreed: (said: string) => void;
}) {
  const accept = agreements.useAccept();
  const [open, setOpen] = useState(false);
  const because = dueReasonWords(person.canAgree ? item.reason : "guardian");
  return (
    <View style={styles.card}>
      <Text style={[styles.body, styles.bold]}>{item.title}</Text>
      <Text style={styles.body}>{runsOut ?? because ?? "To read and agree to."}</Text>
      {person.canAgree && !open ? (
        <Button
          label={
            runsOut
              ? "Sign it now"
              : item.reason === "agree_again"
                ? "Read and agree again"
                : "Read and agree"
          }
          onPress={() => (person.self ? setOpen(true) : onChild())}
        />
      ) : null}
      {open ? (
        <Agree
          key={item.version.id}
          version={item.version}
          {...(runsOut ? {} : { reason: item.reason })}
          secondary={{ label: "Close", onPress: () => setOpen(false) }}
          onDrawing={onDrawing}
          onAgree={async (input) => {
            const accepted = await forgetAfter(accept, input);
            setOpen(false);
            onAgreed(copyWords(accepted));
          }}
        />
      ) : null}
    </View>
  );
}

function AcceptanceItem({
  acceptance,
  me,
  agreements,
  onDownload,
}: {
  acceptance: AcceptanceSummary;
  me: string | null;
  agreements: Pick<Hooks, "useAcceptance">;
  onDownload: ((acceptanceId: string) => void) | undefined;
}) {
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.card}>
      <Text style={[styles.body, styles.bold]}>
        {`${acceptance.title}, version ${acceptance.versionNumber}`}
      </Text>
      <Text style={styles.body}>
        {`${agreedByWords(acceptance, me)} · ${agreementTime(acceptance.acceptedAt)}`}
      </Text>
      <Text style={styles.muted}>{countsWords(acceptance)}</Text>
      <Button quiet label={open ? "Hide" : "View"} onPress={() => setOpen(!open)} />
      {onDownload ? (
        <Button quiet label="Download PDF" onPress={() => onDownload(acceptance.id)} />
      ) : null}
      {open ? <AcceptanceView id={acceptance.id} agreements={agreements} /> : null}
    </View>
  );
}

function AcceptanceView({
  id,
  agreements,
}: {
  id: string;
  agreements: Pick<Hooks, "useAcceptance">;
}) {
  const detail = agreements.useAcceptance(id);
  if (detail.isPending) return <ActivityIndicator color={theme.color.muted} />;
  if (detail.error || !detail.data) {
    return <Text style={styles.body}>We could not load this agreement.</Text>;
  }
  const a = detail.data;
  const version = a.childName ? wordedForChild(a.version, a.childName) : a.version;
  return (
    <View style={styles.wrap}>
      <AgreementText version={a.version} />
      {a.answers
        ? (version.questions ?? []).map((q) => {
            const answer = a.answers?.find((x) => x.key === q.key);
            return (
              <Text key={q.key} style={styles.body}>
                {`${q.text} ${answer ? (answer.yes ? "Yes" : "No") : "Not answered"}${answer?.note ? `: ${answer.note}` : ""}`}
              </Text>
            );
          })
        : null}
      {a.answersWithheld ? <Text style={styles.muted}>Its answers are not shown here.</Text> : null}
      {a.typedName ? <Text style={styles.body}>{`Name typed: ${a.typedName}`}</Text> : null}
      {a.signature ? <Text style={styles.muted}>Signed with a drawn signature.</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.background },
  page: { flex: 1, minHeight: 0 },
  content: { padding: theme.space.md },
  wrap: { gap: theme.space.md },
  card: {
    gap: theme.space.sm,
    borderWidth: 1,
    borderColor: theme.color.border,
    borderRadius: theme.radius,
    padding: theme.space.md,
  },
  title: {
    fontSize: theme.font.title,
    fontWeight: "600",
    color: theme.color.text,
    fontFamily: theme.font.family,
  },
  body: { fontSize: theme.font.body, color: theme.color.text, fontFamily: theme.font.family },
  muted: { fontSize: theme.font.small, color: theme.color.muted, fontFamily: theme.font.family },
  bold: { fontWeight: "600" },
});
