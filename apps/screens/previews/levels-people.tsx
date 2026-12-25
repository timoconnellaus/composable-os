import {
  createLevelsHooks,
  LEVELS_HOOKS_CALL,
  type LevelsOperations,
} from "@composable-os/pack-levels/client";
import { LevelsPeople } from "../../../packs/levels/blocks/levels-people/levels-people.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { people, sets } from "./data/levels.ts";

const levels = createLevelsHooks(
  react,
  fakeClient<LevelsOperations>(LEVELS_HOOKS_CALL, {
    "x.levels.sets": sets,
    "x.levels.people": people,
  }),
);

export default function Preview() {
  return <LevelsPeople levels={levels} />;
}
