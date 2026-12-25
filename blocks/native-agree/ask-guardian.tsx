// A member under 18, with something to agree to (stage 44; agreed mock-ups:
// .kim/mockups/gym/ask-a-parent/): who can agree for them, and one button that asks. The host
// emails every parent or guardian linked to them (me.agreements.ask) and tells the member once
// it is done. Nobody linked: the button asks the business to link one (me.agreements.askBusiness).
//
// Asking agrees to nothing and holds nothing. Names come from the host, never an address. The
// words here are general; an app gives its own ("Then you can book") with `words`.
import {
  type AgreementsHooks,
  type AskAbout,
  type AskedState,
  askedTime,
  namesInWords,
  purchaseErrorWords,
} from "@composable-os/client";
import { type ReactNode, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { ActionBar } from "../native-base/action-bar.tsx";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { Banner } from "../native-base/notice.tsx";
import { NoticeCard } from "../native-base/notice-card.tsx";
import { Screen } from "../native-base/screen.tsx";
import { theme } from "../native-base/theme.ts";

export type AskHooks = Pick<AgreementsHooks, "useAsked" | "useAsk" | "useAskBusiness">;

export interface AskWords {
  title: string;
  /** Who can do it, and how; `names` is "Hannah Okafor or Sam Okafor". */
  canDo: (names: string) => string;
  ask: string;
  asked: (names: string) => string;
  askedLine: string;
  waiting: (names: string) => string;
  /** `when` is "at 10:10 am". */
  waitingLine: (when: string) => string;
  askAgain: string;
  notSent: (names: string) => string;
  nobody: string;
  askBusiness: string;
  businessAsked: string;
  businessAskedLine: string;
  goBack: string;
  failed: string;
}

export const ASK_WORDS: AskWords = {
  title: "A parent or guardian needs to agree to this for you",
  canDo: (names) => `${names} can do it on their phone, or sign a paper form.`,
  ask: "Ask a parent",
  asked: (names) => `We asked ${names}`,
  askedLine: "We'll tell you when they've agreed.",
  waiting: (names) => `Waiting for ${names} to agree`,
  waitingLine: (when) => `Asked ${when}.`,
  askAgain: "Ask again",
  notSent: (names) => `We could not email ${names}. They can sign a paper form.`,
  nobody: "Nobody is linked to your account yet. We can link them, or they can sign a paper form.",
  askBusiness: "Ask us to link them",
  businessAsked: "We have your request",
  businessAskedLine:
    "Once your parent or guardian is linked, you can ask them here. They can also sign a paper form.",
  goBack: "Back",
  failed: "We could not ask just now. Check the connection and try again.",
};

/** How long before the business can be asked again to link someone: the host's day. */
const BUSINESS_AGAIN_MS = 24 * 60 * 60 * 1000;

export function AskGuardian({
  agreements,
  title,
  documentIds,
  about,
  words: own,
  guardianLine,
  zone,
  back,
  onBack,
  onRefused,
}: {
  agreements: AskHooks;
  /** The first document's. */
  title: string;
  /** What the host refused with. */
  documentIds: string[];
  /** What they were on: a class. The host's email to them names it. */
  about?: AskAbout;
  words?: Partial<AskWords>;
  /** Who can agree and how, when nobody can be asked from here. */
  guardianLine: string;
  /** The zone a time asked is shown in; the phone's when none. */
  zone?: string | null;
  back: string;
  onBack: () => void;
  /** The host refused to ask: what is due may have changed. */
  onRefused?: () => void;
}) {
  const words = { ...ASK_WORDS, ...own };
  const query = agreements.useAsked();
  const ask = agreements.useAsk();
  const askBusiness = agreements.useAskBusiness();
  // The answer to a press here, shown until they leave.
  const [sent, setSent] = useState<{ what: "guardian" | "business"; state: AskedState } | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function press(what: "guardian" | "business") {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const state =
        what === "guardian"
          ? await ask.mutateAsync({ documentIds, ...(about ? { about } : {}) })
          : await askBusiness.mutateAsync({});
      setSent({ what, state });
    } catch (e) {
      setError(purchaseErrorWords(e) ?? words.failed);
      onRefused?.();
    } finally {
      setBusy(false);
      void Promise.resolve(query.refetch?.()).catch(() => undefined);
    }
  }

  const goBack = <Button key="back" size="large" quiet label={words.goBack} onPress={onBack} />;
  const page = (card: { title: string; line: string } | null, actions: ReactNode) => (
    <View style={styles.page}>
      <View style={styles.view}>
        <Screen>
          <BackHeader back={back} onBack={onBack} title={title} />
          {card ? (
            <NoticeCard title={card.title} line={card.line} />
          ) : (
            <ActivityIndicator color={theme.color.muted} />
          )}
          {error ? (
            <View accessibilityRole="alert" accessibilityLiveRegion="assertive">
              <Banner tone="attention" message={error} />
            </View>
          ) : null}
        </Screen>
      </View>
      {actions ? <ActionBar actions={actions} /> : null}
    </View>
  );

  const state = sent?.state ?? query.data;
  if (!state) {
    return page(
      query.isPending ? null : { title: words.title, line: guardianLine },
      query.isPending ? null : goBack,
    );
  }

  const asked = state.guardians.filter((g) => g.asked).map((g) => g.name);
  if (sent?.what === "guardian") {
    const all = state.guardians.map((g) => g.name);
    return asked.length
      ? page({ title: words.asked(namesInWords(asked)), line: words.askedLine }, goBack)
      : page({ title: words.title, line: words.notSent(namesInWords(all, "or")) }, goBack);
  }
  if (!state.guardians.length) {
    const open =
      state.businessAskedAt !== null &&
      Date.now() - Date.parse(state.businessAskedAt) < BUSINESS_AGAIN_MS;
    return open
      ? page({ title: words.businessAsked, line: words.businessAskedLine }, goBack)
      : page(
          { title: words.title, line: words.nobody },
          <Button
            size="large"
            label={words.askBusiness}
            busy={busy}
            onPress={() => void press("business")}
          />,
        );
  }
  const covered =
    state.ask !== null &&
    asked.length > 0 &&
    documentIds.every((id) => state.ask?.documentIds.includes(id));
  if (covered && state.ask) {
    const again = Date.now() >= Date.parse(state.ask.askAgainFrom);
    return page(
      {
        title: words.waiting(namesInWords(asked)),
        line: words.waitingLine(askedTime(state.ask.againAt ?? state.ask.askedAt, zone)),
      },
      <>
        {again ? (
          <Button
            size="large"
            label={words.askAgain}
            busy={busy}
            onPress={() => void press("guardian")}
          />
        ) : null}
        {goBack}
      </>,
    );
  }
  const reachable = state.guardians.filter((g) => g.reachable).map((g) => g.name);
  if (!reachable.length) return page({ title: words.title, line: guardianLine }, goBack);
  return page(
    { title: words.title, line: words.canDo(namesInWords(reachable, "or")) },
    <Button size="large" label={words.ask} busy={busy} onPress={() => void press("guardian")} />,
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: theme.color.background },
  view: { flex: 1, minHeight: 0 },
});
