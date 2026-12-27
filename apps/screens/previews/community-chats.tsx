import {
  COMMUNITY_HOOKS_CALL,
  type CommunityOperations,
  createCommunityHooks,
} from "@composable-os/pack-community/client";
import { GroupChats } from "../../../packs/community/blocks/community-chats/chats-screen.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { staffChats } from "./data/staff-chats.ts";

const community = createCommunityHooks(
  react,
  fakeClient<CommunityOperations>(COMMUNITY_HOOKS_CALL, staffChats),
);

export const width = 1024;

export default function Preview() {
  return <GroupChats community={community} />;
}
