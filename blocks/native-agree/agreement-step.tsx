// What must be agreed to before a booking, for the mobile app (stage 44 step 5; agreed mock-ups:
// .kim/mockups/gym/agree-before-booking/): shown when the host refused a booking with it. Each
// document the refusal named has the whole phone to itself, "1 of 2" over its title and one button
// along the foot; the last one's says what comes next ("Agree and book class"). The way back goes
// to the document before, still filled in.
//
// Nothing is recorded until the last button: then each is (me.agreements.accept), for the member
// or a child linked to them, and `onAgreed` tries the booking again. Until then what was typed,
// ticked and drawn is in this component's memory only, and leaving drops it. The app never buys,
// so there is no visitor's step here.
//
// A member under 18 cannot agree for themselves: AskGuardian asks a parent or guardian to, and
// without its hooks GuardianAgrees says who can.
import {
  type AgreementsHooks,
  type AskAbout,
  agreeErrorWords,
  agreeInput,
  dueForRefusal,
  dueReasonWords,
  endsSoonWords,
  forgetAfter,
  type RefusedDocument,
} from "@composable-os/client";
import { type ComponentRef, type ReactNode, type Ref, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { ActionBar } from "../native-base/action-bar.tsx";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { Banner } from "../native-base/notice.tsx";
import { NoticeCard } from "../native-base/notice-card.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";
import { type AgreeDraft, AgreeFields, draftProblems, newDraft, placeOf } from "./agree-fields.tsx";
import { AskGuardian, type AskHooks, type AskWords } from "./ask-guardian.tsx";

type Step = ReturnType<typeof dueForRefusal>[number];

/** One document asked of one person, at one version: a new version is a new form. */
const keyOf = (step: Step) => `${step.person.personId}:${step.item.version.id}`;

/** Why it is asked again, when it is. */
function lineOf({ item }: Step): string | null {
  if (item.endsOn) return endsSoonWords(item.endsOn);
  const again = ["agree_again", "ask_again", "ended"].includes(item.reason);
  return again ? dueReasonWords(item.reason) : null;
}

/** Where this one is among them, and whose it is when it is a child's: "1 of 2 · For Mia Okafor". */
function overOf({ person }: Step, at: number, of: number): string | null {
  return (
    [of > 1 ? `${at + 1} of ${of}` : null, person.self ? null : `For ${person.name}`]
      .filter(Boolean)
      .join(" · ") || null
  );
}

const canAsk = (agreements: Partial<AskHooks>): agreements is AskHooks =>
  Boolean(agreements.useAsked && agreements.useAsk && agreements.useAskBusiness);

export function AgreementStep({
  agreements,
  documents,
  back,
  onBack,
  submitLabel = "Agree and continue",
  guardianLine = GUARDIAN_LINE,
  ask,
  onAgreed,
}: {
  /** With the ask hooks, a member under 18 can ask a parent or guardian from here. */
  agreements: Pick<AgreementsHooks, "useDue" | "useAccept"> & Partial<AskHooks>;
  documents: RefusedDocument[];
  /** Where the first document's way back goes: the class's name. */
  back: string;
  onBack: () => void;
  /** The last document's button: "Agree and book class". */
  submitLabel?: string;
  /** What a member under 18 is told under who can agree for them. */
  guardianLine?: string;
  /** What asking is about (a class), its times' zone, and the app's own words for it. */
  ask?: { about?: AskAbout; zone?: string | null; words?: Partial<AskWords> };
  /**
   * Everything is agreed to: the booking is tried again. The button stays busy until it is over.
   * `agreed` when something was agreed to here, not found done already; `told` when a child had
   * asked for it, and the host tells them it is done.
   */
  onAgreed: (result: { agreed: boolean; told: boolean }) => Promise<void> | void;
}) {
  const due = agreements.useDue(documents.map((d) => d.documentId));
  const accept = agreements.useAccept();
  const [drafts, setDrafts] = useState<Record<string, AgreeDraft>>({});
  const empty = useRef(new Map<string, AgreeDraft>());
  const [current, setCurrent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The documents as they were when the last button was pressed: they leave what is due one by
  // one as they are recorded, and the screen does not move meanwhile.
  const [saving, setSaving] = useState<Step[] | null>(null);
  const [recorded, setRecorded] = useState<readonly string[]>([]);
  // The booking is being tried again with nothing left to agree to.
  const [trying, setTrying] = useState(false);
  // What is due may have been read before the host refused the booking: it is read again first.
  const [read, setRead] = useState<RefusedDocument[] | null>(null);
  const refetch = useRef(due.refetch);
  refetch.current = due.refetch;
  useEffect(() => {
    let here = true;
    setRecorded([]);
    void Promise.resolve(refetch.current?.())
      .catch(() => undefined)
      .then(() => {
        if (here) setRead(documents);
      });
    return () => {
      here = false;
    };
  }, [documents]);

  const steps =
    saving ??
    (due.data
      ? dueForRefusal(due.data.people, documents).filter((s) => !recorded.includes(keyOf(s)))
      : null);
  const title = documents[0]?.title ?? "";
  async function tryAgain() {
    if (trying) return;
    setTrying(true);
    try {
      await onAgreed({ agreed: false, told: false });
    } finally {
      setTrying(false);
    }
  }
  if (!steps?.length) {
    const loading = due.isPending || read !== documents;
    return (
      <Page
        head={
          <BackHeader
            back={back}
            onBack={() => {
              if (!trying) onBack();
            }}
            title={title}
          />
        }
        foot={
          loading ? null : steps ? (
            <Button size="large" label="Try again" busy={trying} onPress={() => void tryAgain()} />
          ) : (
            <Button size="large" label="Try again" onPress={() => void due.refetch?.()} />
          )
        }
      >
        {loading ? (
          <ActivityIndicator color={theme.color.muted} />
        ) : (
          <Text accessibilityRole={steps ? undefined : "alert"}>
            {steps
              ? "There is nothing left here for you to agree to."
              : "We could not load what to agree to. Try again soon."}
          </Text>
        )}
      </Page>
    );
  }
  // One the member cannot agree to stops the booking: said before anything is filled in.
  const guarded = steps.find((s) => !s.person.canAgree);
  if (guarded) {
    if (guarded.person.self && canAsk(agreements)) {
      return (
        <AskGuardian
          agreements={agreements}
          title={guarded.item.title}
          documentIds={steps
            .filter((s) => s.person.self && !s.person.canAgree)
            .map((s) => s.item.documentId)}
          about={ask?.about}
          words={ask?.words}
          zone={ask?.zone}
          guardianLine={guardianLine}
          back={back}
          onBack={onBack}
          onRefused={() => void due.refetch?.()}
        />
      );
    }
    return (
      <GuardianAgrees title={guarded.item.title} line={guardianLine} back={back} onBack={onBack} />
    );
  }

  const at = Math.max(
    0,
    steps.findIndex((s) => keyOf(s) === current),
  );
  const step = steps[at] as Step;
  const before = steps[at - 1];
  const next = steps[at + 1];
  const key = keyOf(step);
  /** What was given so far; until something is, one empty draft, whose signature is drawn into. */
  const draftOf = (s: Step) => {
    const kept = drafts[keyOf(s)] ?? empty.current.get(keyOf(s));
    if (kept) return kept;
    const fresh = newDraft(s.item.version);
    empty.current.set(keyOf(s), fresh);
    return fresh;
  };
  const keep = (s: Step, draft: AgreeDraft) => setDrafts((all) => ({ ...all, [keyOf(s)]: draft }));
  const missing = (s: Step) => draftProblems(s.item.version, draftOf(s));

  /** The first thing still missing here is said and brought into view: its place, else null. */
  function press(): string | null {
    setError(null);
    const missed = missing(step)[0];
    if (missed) {
      keep(step, { ...draftOf(step), tried: true });
      return placeOf(missed.field);
    }
    if (next) {
      // The same person signs them all: their name is typed once.
      const { firstName, lastName } = draftOf(step).form;
      const draft = draftOf(next);
      if (!draft.form.firstName && !draft.form.lastName) {
        keep(next, { ...draft, form: { ...draft.form, firstName, lastName } });
      }
      setCurrent(keyOf(next));
      return null;
    }
    // One before it became due, or changed, since it was passed.
    const passed = (steps ?? []).find((s) => missing(s).length > 0);
    if (passed) {
      keep(passed, { ...draftOf(passed), tried: true });
      setCurrent(keyOf(passed));
      return null;
    }
    void record(steps ?? []);
    return null;
  }

  async function record(all: Step[]) {
    setSaving(all);
    const done: string[] = [];
    let now = all[0];
    let told = false;
    try {
      for (const one of all) {
        now = one;
        const { form, recorder } = draftOf(one);
        const accepted = await forgetAfter(accept, {
          ...agreeInput(one.item.version, form, recorder.signature()),
          ...(one.person.self ? {} : { forPersonId: one.person.personId }),
        });
        done.push(keyOf(one));
        told ||= accepted.told === true;
      }
      await onAgreed({ agreed: true, told });
    } catch (e) {
      // On the one that was not taken, with what was given still in it.
      setError(agreeErrorWords(e));
      if (now) setCurrent(keyOf(now));
    }
    setRecorded((was) => [...was, ...done]);
    setDrafts((kept) =>
      Object.fromEntries(Object.entries(kept).filter(([each]) => !done.includes(each))),
    );
    // What went wrong is said now: with no connection, reading what is due again takes a while.
    setSaving(null);
    void Promise.resolve(due.refetch?.()).catch(() => undefined);
  }

  return (
    <Document
      key={key}
      step={step}
      draft={draftOf(step)}
      onChange={(draft) => keep(step, draft)}
      back={before ? before.item.title : back}
      onBack={() => {
        // Not while it is being recorded: the booking that follows is on its way.
        if (saving) return;
        setError(null);
        if (!before) {
          onBack();
          return;
        }
        // What is missing here is said again only when its button is pressed again.
        keep(step, { ...draftOf(step), tried: false });
        setCurrent(keyOf(before));
      }}
      over={overOf(step, at, steps.length)}
      error={error}
      label={next ? "Agree" : submitLabel}
      busy={Boolean(saving)}
      onPress={press}
    />
  );
}

/** One document, filled in on the whole phone. What is missing is brought to the middle of it. */
function Document({
  step,
  draft,
  onChange,
  back,
  onBack,
  over,
  error,
  label,
  busy,
  onPress,
}: {
  step: Step;
  draft: AgreeDraft;
  onChange: (draft: AgreeDraft) => void;
  back: string;
  onBack: () => void;
  over: string | null;
  error: string | null;
  label: string;
  busy: boolean;
  onPress: () => string | null;
}) {
  // A signature is being drawn: the screen holds still under the finger.
  const [drawing, setDrawing] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const view = useRef(0);
  const top = useRef(0);
  const places = useRef<Record<string, { y: number; height: number }>>({});
  const typing = useRef<string | null>(null);
  const show = (place: string) => {
    const at = places.current[place];
    if (!at) return;
    const y = top.current + at.y - (view.current - at.height) / 2;
    scroll.current?.scrollTo?.({ y: Math.max(0, y), animated: true });
  };
  useEffect(() => {
    if (error) scroll.current?.scrollTo?.({ y: 0, animated: true });
  }, [error]);
  return (
    <Page
      scrollRef={scroll}
      still={drawing}
      onHeight={(height) => {
        const less = height < view.current;
        view.current = height;
        // The keyboard came up: what is being typed in stays in view over it.
        if (less && typing.current) show(typing.current);
      }}
      head={
        <BackHeader
          back={back}
          onBack={onBack}
          over={over}
          title={step.item.title}
          line={lineOf(step)}
        />
      }
      foot={
        <Button
          size="large"
          label={label}
          busy={busy}
          onPress={() => {
            const missed = onPress();
            if (missed) show(missed);
          }}
        />
      }
    >
      {error ? (
        <View accessibilityRole="alert" accessibilityLiveRegion="assertive">
          <Banner tone="attention" message={error} />
        </View>
      ) : null}
      <View
        // Nothing given changes while it is being recorded.
        pointerEvents={busy ? "none" : "auto"}
        onLayout={(e) => {
          top.current = e.nativeEvent.layout.y;
        }}
      >
        <AgreeFields
          version={step.item.version}
          forName={step.person.self ? null : step.person.name}
          forFirstName={step.person.firstName}
          draft={draft}
          onChange={(form) => onChange({ ...draft, form })}
          onDrawing={setDrawing}
          onPlace={(place, y, height) => {
            places.current[place] = { y, height };
          }}
          onFocus={(place) => {
            typing.current = place;
          }}
        />
      </View>
    </Page>
  );
}

const GUARDIAN_LINE =
  "They can do it in their own account, or sign a paper form. Then you can book.";

/** A member under 18, with something to agree to and no way to ask from here: who can, and how. */
export function GuardianAgrees({
  title,
  line = GUARDIAN_LINE,
  back,
  onBack,
}: {
  /** The document's. */
  title: string;
  line?: string;
  back: string;
  onBack: () => void;
}) {
  return (
    <Screen>
      <BackHeader back={back} onBack={onBack} title={title} />
      <NoticeCard title="A parent or guardian needs to agree to this for you" line={line} />
    </Screen>
  );
}

/** A screen with its button along the foot, over the keyboard. */
function Page({
  head,
  foot,
  children,
  still = false,
  scrollRef,
  onHeight,
}: {
  head: ReactNode;
  foot: ReactNode;
  children: ReactNode;
  still?: boolean;
  scrollRef?: Ref<ComponentRef<typeof ScrollView>>;
  onHeight?: (height: number) => void;
}) {
  // How far down the phone the page starts (under the status bar): the keyboard is measured from
  // the top of the phone, and the page only within what holds it.
  const outer = useRef<ComponentRef<typeof View>>(null);
  const [from, setFrom] = useState(0);
  return (
    <View
      ref={outer}
      style={styles.page}
      onLayout={() => outer.current?.measureInWindow?.((_x, y) => setFrom(y || 0))}
    >
      <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={from} style={styles.page}>
        <SafeAreaView style={styles.view}>
          <ScrollView
            ref={scrollRef}
            onLayout={(e) => onHeight?.(e.nativeEvent.layout.height)}
            scrollEnabled={!still}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.content}
          >
            {head}
            {children}
          </ScrollView>
        </SafeAreaView>
        {foot ? <ActionBar actions={foot} /> : null}
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: theme.color.background },
  view: { flex: 1, minHeight: 0 },
  content: { padding: theme.space.md, gap: theme.space.md },
});
