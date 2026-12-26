import {
  COMMUNITY_HOOKS_CALL,
  type CommunityOperations,
  createCommunityHooks,
} from "@composable-os/pack-community/client";
import { PostsScreen } from "../../../packs/community/blocks/community-posts/posts-screen.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { gymPosts } from "./data/community.ts";

const community = createCommunityHooks(
  react,
  fakeClient<CommunityOperations>(COMMUNITY_HOOKS_CALL, {
    "x.community.gymPosts": gymPosts,
    "x.community.gymPost": { id: "pst_new" },
    "photo.checkUpload": { ok: true },
  }),
);

export const width = 768;

export default function Preview() {
  return <PostsScreen community={community} />;
}
