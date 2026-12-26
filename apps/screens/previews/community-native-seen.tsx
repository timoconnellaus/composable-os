import {
  COMMUNITY_HOOKS_CALL,
  type CommunityOperations,
  createCommunityHooks,
} from "@composable-os/pack-community/client";
import { SeenScreen } from "../../../packs/community/blocks/community-native-seen/seen-screen.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { whatOthersSee } from "./data/community.ts";
import { photos } from "./data/photos.ts";

const community = createCommunityHooks(
  react,
  fakeClient<CommunityOperations>(COMMUNITY_HOOKS_CALL, {
    "x.community.whatOthersSee": whatOthersSee,
    "x.community.showMe": (input) => ({ ...whatOthersSee, ...input }),
  }),
);

export default function Preview() {
  return <SeenScreen community={community} photos={photos} onBack={() => undefined} />;
}
