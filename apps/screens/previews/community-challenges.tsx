import {
  COMMUNITY_HOOKS_CALL,
  type CommunityOperations,
  createCommunityHooks,
} from "@composable-os/pack-community/client";
import { ChallengesScreen } from "../../../packs/community/blocks/community-challenges/challenges-screen.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { challengeList, challengePeople } from "./data/challenges.ts";

const community = createCommunityHooks(
  react,
  fakeClient<CommunityOperations>(COMMUNITY_HOOKS_CALL, {
    "x.community.challengeList": challengeList,
    "x.community.challengePeople": challengePeople,
  }),
);

export const width = 1024;

export default function Preview() {
  return <ChallengesScreen community={community} />;
}
