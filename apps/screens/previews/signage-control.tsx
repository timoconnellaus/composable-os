import {
  createSignageHooks,
  SIGNAGE_HOOKS_CALL,
  type SignageOperations,
} from "@composable-os/pack-signage/client";
import { ScreenControl } from "../../../packs/signage/blocks/signage-control/control.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { SCREENS, VIEWS } from "./data/signage.tsx";

const signage = createSignageHooks(
  react,
  fakeClient<SignageOperations>(SIGNAGE_HOOKS_CALL, {
    "screen.list": { screens: SCREENS, views: VIEWS },
  }),
);

export const width = 1024;

export default function Preview() {
  return <ScreenControl signage={signage} />;
}
