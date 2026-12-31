// "Perks" (stage 189), from the phone app's Account: what businesses nearby give the members, each
// shown at the counter or with a code, which a press shows. Built from the drawing
// (.kim/mockups/gym/guests/member-app.html, screen "perks"). Who may have one is the host's answer.
import { friendErrorWords, type Perk, type PerksHooks } from "@composable-os/client";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { Face } from "../native-base/face.tsx";
import { List } from "../native-base/list.tsx";
import { Banner } from "../native-base/notice.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { useWholeScreen } from "../native-base/whole-screen.ts";

export interface PerksParts {
  /** `createPerksHooks`. */
  hooks: PerksHooks;
  /** A picture of the host's media library, at a width. Without it a perk has its business's initials. */
  mediaUrl?: ((id: string, width: number) => string) | undefined;
}

export function PerksScreen({
  hooks,
  mediaUrl,
  back,
  onBack,
}: PerksParts & { back: string; onBack: () => void }) {
  useWholeScreen();
  const { data, isPending, error, refetch } = hooks.usePerks();
  return (
    <Screen>
      <BackHeader back={back} onBack={onBack} title="Perks" />
      {isPending ? <PageSkeleton shape="list" label="your perks" /> : null}
      {error && !data ? (
        <>
          <Banner tone="attention" message="We could not load your perks." />
          <Button quiet label="Try again" onPress={() => refetch?.()} />
        </>
      ) : null}
      {data ? (
        <>
          {data.items.length ? <Text tone="muted">{perksLine(data.items)}</Text> : null}
          <List empty="There are no perks for you at the moment.">
            {data.items.map((perk) => (
              <OnePerk key={perk.id} perk={perk} hooks={hooks} mediaUrl={mediaUrl} />
            ))}
          </List>
        </>
      ) : null}
    </Screen>
  );
}

const perksLine = (perks: readonly Perk[]): string => {
  const codes = perks.filter((one) => one.code).length;
  if (!codes) return "Show this screen at the counter.";
  return codes === perks.length
    ? "Use the code when you pay."
    : "Show this screen, or use the code.";
};

function OnePerk({ perk, hooks, mediaUrl }: { perk: Perk } & PerksParts) {
  const ask = hooks.usePerkCode();
  const [code, setCode] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  async function show() {
    setProblem(null);
    try {
      setCode((await ask.mutateAsync({ id: perk.id })).code);
    } catch (error) {
      setProblem(friendErrorWords(error));
    }
  }
  return (
    <View style={styles.perk}>
      <View style={styles.row}>
        <Face
          name={perk.name}
          source={perk.picture && mediaUrl ? { uri: mediaUrl(perk.picture, 160) } : undefined}
        />
        <View style={styles.words}>
          <Text size="body" weight="semibold">
            {perk.words}
          </Text>
          <Text size="small" tone="muted">
            {perk.name}
          </Text>
          {perk.code ? null : (
            <Text size="small" tone="muted">
              Show this at the counter
            </Text>
          )}
        </View>
        {perk.code && !code ? (
          <Button quiet label="Show code" busy={ask.isPending} onPress={() => void show()} />
        ) : null}
      </View>
      {code ? (
        <View accessibilityLiveRegion="polite">
          <Text size="heading" weight="semibold" selectable>
            {code}
          </Text>
        </View>
      ) : null}
      {problem ? (
        <View accessibilityRole="alert">
          <Text tone="danger">{problem}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  perk: { gap: 8, paddingHorizontal: 16, paddingVertical: 14 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  words: { flex: 1, minWidth: 0, gap: 2 },
});
