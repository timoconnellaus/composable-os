import {
  createLevelsHooks,
  LEVELS_HOOKS_CALL,
  type LevelsOperations,
} from "@composable-os/pack-levels/client";
import { LevelsSetup } from "../../../packs/levels/blocks/levels-setup/setup.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { juniors, sets } from "./data/levels.ts";

const levels = createLevelsHooks(
  react,
  fakeClient<LevelsOperations>(LEVELS_HOOKS_CALL, { "x.levels.sets": sets }),
);

export const width = 1100;

/** Orange belt open, with what it takes. */
export const click = "Orange belt";

export default function Preview() {
  return <LevelsSetup levels={levels} recordId={juniors.id} />;
}
