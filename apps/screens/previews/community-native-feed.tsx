import {
  COMMUNITY_HOOKS_CALL,
  type CommunityOperations,
  createCommunityHooks,
} from "@composable-os/pack-community/client";
import { CommunityFeed } from "../../../packs/community/blocks/community-native-feed/feed-screen.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { blocked, comments, feed, groups } from "./data/community.ts";
import { pictureUrl } from "./data/content.ts";
import { photos } from "./data/photos.ts";

const community = createCommunityHooks(
  react,
  fakeClient<CommunityOperations>(COMMUNITY_HOOKS_CALL, {
    "x.community.feed": feed,
    "x.community.groups": groups,
    "x.community.blocked": blocked,
    "x.community.comments": comments,
    "x.community.write": { id: "pst_1" },
    "x.community.report": { reportId: "rep_1" },
  }),
);

export default function Preview() {
  return (
    <CommunityFeed
      community={community}
      photos={photos}
      mediaUrl={pictureUrl}
      openNews={() => undefined}
      zone="Europe/London"
      locale="en-GB"
    />
  );
}
