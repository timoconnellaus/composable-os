import {
  COMMUNITY_HOOKS_CALL,
  type CommunityOperations,
  createCommunityHooks,
} from "@composable-os/pack-community/client";
import { ChallengePageScreen } from "../../../packs/community/blocks/community-native-challenges/challenge-page.tsx";
import { chatsPart } from "../../../packs/community/blocks/community-native-chats/chats-part.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { joined } from "./data/challenges.ts";
import { chatsProps } from "./data/chats.ts";
import { pictureUrl } from "./data/content.ts";
import { photos } from "./data/photos.ts";

const community = createCommunityHooks(
  react,
  fakeClient<CommunityOperations>(COMMUNITY_HOOKS_CALL, {
    "x.community.challenge": joined,
    "x.community.joinChallenge": { result: "joined" },
  }),
);

export default function Preview() {
  return (
    <ChallengePageScreen
      community={community}
      photos={photos}
      mediaUrl={pictureUrl}
      chat={chatsPart(chatsProps).group}
      id={joined.challenge.id}
      back="Home"
      onBack={() => undefined}
    />
  );
}
