// The challenges on Home (stage 184): one card among the posts, a line for each challenge on now,
// theirs first. Pressing one opens its page. Nothing while there is none.
//
//   communityPart({ …, cards: [challengesCard({ community, pay, photos, mediaUrl })] })
//
// Drawn from the mock-up .kim/mockups/gym/challenges/member-app.html (Home).
import {
  type Challenge,
  peopleWords,
  progressWords,
  shareOf,
  whenWords,
} from "@composable-os/pack-community/client";
import { t } from "@composable-os/pack-community/messages";
import { ChevronRight, Trophy } from "lucide-react-native";
import { useContext } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import type { FeedCard } from "../community-native-feed/feed-screen.tsx";
import { Icon } from "../native-base/icon.tsx";
import { TabPartsContext } from "../native-base/tab-parts.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";
import { ChallengePageScreen, type ChallengeProps } from "./challenge-page.tsx";

/** The card for the feed's `cards`. */
export const challengesCard = (props: ChallengeProps): FeedCard => ({
  key: "community.challenges",
  draw: () => <ChallengesCard {...props} />,
});

function ChallengesCard(props: ChallengeProps) {
  const read = props.community.useChallenges();
  const context = useContext(TabPartsContext)?.context;
  const on = read.data?.challenges ?? [];
  if (!on.length) return null;
  return (
    <ChallengesList
      challenges={on}
      onOpen={(id) =>
        context?.show((onBack) => (
          <ChallengePageScreen
            {...props}
            id={id}
            back={context.from}
            onBack={() => {
              void read.refetch?.();
              onBack();
            }}
          />
        ))
      }
    />
  );
}

/** What one says under its name: theirs so far, else how many are in. */
export function cardLine(one: Challenge): string {
  if (one.state !== "in") return `${peopleWords(one.people)} · ${whenWords(one)}`;
  if (one.made) return t("community.challenges.didIt");
  // A result in a test is on its own page, with the test it is of.
  return [
    one.counts === "test" ? t("community.challenges.youreIn") : progressWords(one),
    whenWords(one),
  ]
    .filter(Boolean)
    .join(" · ");
}

export function ChallengesList({
  challenges,
  onOpen,
}: {
  challenges: readonly Challenge[];
  onOpen: (id: string) => void;
}) {
  return (
    <View style={styles.card}>
      {challenges.map((one, i) => {
        const share = one.state === "in" ? shareOf(one) : null;
        const line = cardLine(one);
        return (
          <Pressable
            key={one.id}
            accessibilityRole="button"
            accessibilityLabel={`${t("community.challenges.one")}: ${one.name}. ${line}`}
            onPress={() => onOpen(one.id)}
            style={[styles.row, i > 0 ? styles.divided : null]}
          >
            <View style={styles.line}>
              <Icon icon={Trophy} size={28} tone="primary" />
              <View style={styles.words}>
                <Text size="heading" weight="semibold">
                  {one.name}
                </Text>
                <Text tone="muted">{line}</Text>
              </View>
              <Icon icon={ChevronRight} tone="muted" />
            </View>
            {share === null ? null : (
              <View style={styles.track} aria-hidden>
                <View style={[styles.done, { width: `${Math.round(share * 100)}%` }]} />
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: theme.color.surface, borderRadius: 12, overflow: "hidden" },
  row: { padding: 14, gap: 12 },
  divided: { borderTopWidth: 1, borderTopColor: theme.color.border },
  line: { flexDirection: "row", alignItems: "center", gap: 12 },
  words: { flex: 1, minWidth: 0, gap: 2 },
  track: {
    height: 8,
    borderRadius: 4,
    overflow: "hidden",
    backgroundColor: theme.color.border,
  },
  done: { height: 8, borderRadius: 4, backgroundColor: theme.color.primary },
});
