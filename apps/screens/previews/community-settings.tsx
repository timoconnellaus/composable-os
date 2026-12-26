import {
  COMMUNITY_HOOKS_CALL,
  type CommunityOperations,
  createCommunityHooks,
} from "@composable-os/pack-community/client";
import { CommunitySettings } from "../../../packs/community/blocks/community-settings/settings-screen.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { photoSettings, settings } from "./data/community.ts";

const community = createCommunityHooks(
  react,
  fakeClient<CommunityOperations>(COMMUNITY_HOOKS_CALL, {
    "extensionSettings.list": settings,
    "extensionSettings.update": (input) => ({
      extension: "community",
      values: { ...settings.items[0]?.values, ...input.values },
    }),
    "photo.settings.get": photoSettings,
    "photo.settings.set": (input) => ({ ...photoSettings, ...input }),
    "x.community.starterWords": { words: ["one word", "another"] },
  }),
);

export const width = 768;

export default function Preview() {
  return <CommunitySettings community={community} />;
}
