import {
  COMMUNITY_HOOKS_CALL,
  type CommunityOperations,
  createCommunityHooks,
} from "@composable-os/pack-community/client";
import { ToCheckScreen } from "../../../packs/community/blocks/community-check/check-screen.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { checkItem, photosToCheck, toCheck } from "./data/community.ts";

const community = createCommunityHooks(
  react,
  fakeClient<CommunityOperations>(COMMUNITY_HOOKS_CALL, {
    "x.community.toCheck": toCheck,
    "x.community.checkItem": checkItem,
    "photo.toCheck": photosToCheck,
  }),
);

export default function Preview() {
  return <ToCheckScreen community={community} />;
}
