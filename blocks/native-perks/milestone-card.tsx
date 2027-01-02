// "100 visits!" (stage 189): a card on Home for the milestone the member has just reached, with what
// came with it, until they close it. Theirs alone: a shout-out to everybody is a post, and only for
// somebody who said yes to them.
//
//   home: [milestonePart(createFriendsHooks(react, api)), …]
import { type FriendsHooks, reachedLine, reachedWords } from "@composable-os/client";
import { useState } from "react";
import { View } from "react-native";
import { Button } from "../native-base/button.tsx";
import { NoticeCard } from "../native-base/notice-card.tsx";
import type { TabPart } from "../native-base/tab-parts.tsx";

type Hooks = Pick<FriendsHooks, "useRewards" | "useRewardSeen">;

/** The card as a part of Home. */
export const milestonePart = (friends: Hooks): TabPart => ({
  key: "milestone",
  render: () => <MilestoneCard friends={friends} />,
});

export function MilestoneCard({ friends }: { friends: Hooks }) {
  const read = friends.useRewards();
  const seen = friends.useRewardSeen();
  const [closed, setClosed] = useState<string | null>(null);
  const reached = read.data?.reached;
  if (!reached || reached.id === closed) return null;
  return (
    <View style={{ gap: 8 }}>
      <NoticeCard title={`${reachedWords(reached)}!`} line={reachedLine(reached)} />
      <Button
        quiet
        label="Close"
        onPress={() => {
          // Closed at once. One that is not kept shows again the next time Home opens.
          setClosed(reached.id);
          void seen.mutateAsync({ id: reached.id }).catch(() => undefined);
        }}
      />
    </View>
  );
}
