import {
  createLevelsHooks,
  LEVELS_HOOKS_CALL,
  type LevelsOperations,
} from "@composable-os/pack-levels/client";
import { MyLevels } from "../../../packs/levels/blocks/levels-mine/my-levels.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { family, invitations, opens } from "./data/levels.ts";

const levels = createLevelsHooks(
  react,
  fakeClient<LevelsOperations>(LEVELS_HOOKS_CALL, {
    "x.levels.mine": family,
    "x.levels.myGradings": invitations,
    "x.levels.nextClasses": opens,
  }),
);

export const width = 640;

export default function Preview() {
  return <MyLevels levels={levels} onBook={() => {}} onBookClass={() => {}} />;
}
