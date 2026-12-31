import {
  createLevelsHooks,
  LEVELS_HOOKS_CALL,
  type LevelsOperations,
} from "@composable-os/pack-levels/client";
import { PersonLevels } from "../../../packs/levels/blocks/levels-person/person-levels.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { mia, nextGradings } from "./data/levels.ts";

const levels = createLevelsHooks(
  react,
  fakeClient<LevelsOperations>(LEVELS_HOOKS_CALL, {
    "x.levels.person": mia,
    "x.levels.nextGradings": nextGradings,
  }),
);

export const width = 640;

export default function Preview() {
  return <PersonLevels levels={levels} personId="Mia Ellis" />;
}
