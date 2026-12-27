import {
  COMMUNITY_HOOKS_CALL,
  type CommunityOperations,
  createCommunityHooks,
} from "@composable-os/pack-community/client";
import { ChallengePageScreen } from "../../../packs/community/blocks/community-native-challenges/challenge-page.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { joined } from "./data/challenges.ts";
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
      id={joined.challenge.id}
      back="Home"
      onBack={() => undefined}
    />
  );
}
