// The rest of "Bring a friend" (stage 189): a visit to give a friend, what both get when a friend
// joins, the member's own link, and how far each friend who used it has got. Built from the drawing
// (.kim/mockups/gym/guests/member-app.html, screen "friends"). A visit to give is not drawn: it sits
// under "For a visit", as the free guest visits do.
import {
  type FriendsHooks,
  friendBefore,
  friendErrorWords,
  friendInvite,
  friendStage,
  friendStays,
  type MyFriends,
  type MyRewards,
  rewardFor,
  rewardStands,
  type VisitToGive,
  visitInvite,
  visitLine,
} from "@composable-os/client";
import { type ReactNode, useState } from "react";
import { Share, StyleSheet, View } from "react-native";
import { Button } from "../native-base/button.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { List } from "../native-base/list.tsx";
import { Banner } from "../native-base/notice.tsx";
import { Row } from "../native-base/row.tsx";
import { Text } from "../native-base/text.tsx";

/** Opens the phone's own way to send something. Closing it sends nothing, and says nothing. */
const pass = (message: string) => void Share.share({ message }).catch(() => undefined);

function useSending(make: {
  mutateAsync: (input: Record<string, never>) => Promise<{ url: string }>;
}) {
  const [problem, setProblem] = useState<string | null>(null);
  return {
    problem: problem ? (
      <View accessibilityRole="alert">
        <Banner tone="attention" message={problem} />
      </View>
    ) : null,
    /** Sends the link there is, or makes one first. */
    async send(url: string | null, words: (url: string) => string) {
      setProblem(null);
      try {
        pass(words(url ?? (await make.mutateAsync({})).url));
      } catch (error) {
        setProblem(friendErrorWords(error));
      }
    },
  };
}

export function GiveVisit({
  visit,
  friends,
  timezone,
}: {
  visit: VisitToGive;
  friends: FriendsHooks;
  timezone: string;
}) {
  const link = friends.useVisitLink();
  const { problem, send } = useSending(link);
  return (
    <View style={styles.group}>
      <List>
        <Row title={visit.title} detail={visitLine(visit, timezone)} />
      </List>
      {problem}
      {visit.url || visit.left ? (
        <Button
          quiet
          size="large"
          label={visit.url ? "Send the link again" : "Give it to a friend"}
          busy={link.isPending}
          onPress={() => void send(visit.url, visitInvite)}
        />
      ) : null}
    </View>
  );
}

export function FriendsWhoJoin({ data, friends }: { data: MyFriends; friends: FriendsHooks }) {
  const link = friends.useFriendLink();
  const { problem, send } = useSending(link);
  const { terms, invites } = data;
  return (
    <>
      {terms ? (
        <View style={styles.group}>
          <GroupHeading label="To join" />
          <List>
            <Row title={terms.words} detail={friendStays(terms)} />
          </List>
          <Text tone="muted">{friendBefore(terms)}</Text>
          {data.most ? (
            <Text tone="muted">{`${data.had} of ${data.most} had in the last 12 months.`}</Text>
          ) : null}
          {problem}
          <Button
            size="large"
            label="Send your link"
            busy={link.isPending}
            onPress={() => void send(data.url, friendInvite)}
          />
        </View>
      ) : null}
      {invites.length ? (
        <Lines
          heading="Your invites"
          lines={invites.map((one) => ({
            id: one.id,
            title: one.name,
            detail: friendStage(one, data.timezone),
          }))}
        />
      ) : null}
    </>
  );
}

/** What they were given for anything but a friend, who is among the invites. */
export function GivenToYou({ mine, timezone }: { mine: MyRewards; timezone: string }) {
  const given = mine.rewards.filter((one) => one.why !== "friend" && one.state !== "taken_back");
  if (!given.length) return null;
  return (
    <Lines
      heading="What you've been given"
      lines={given.map((one) => ({
        id: one.id,
        title: rewardFor(one),
        detail: rewardStands(one, timezone),
      }))}
    />
  );
}

function Lines({
  heading,
  lines,
}: {
  heading: string;
  lines: readonly { id: string; title: string; detail: string }[];
}): ReactNode {
  return (
    <View style={styles.group}>
      <GroupHeading label={heading} />
      <List>
        {lines.map((one) => (
          <Row key={one.id} title={one.title} detail={one.detail} />
        ))}
      </List>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 8 },
});
