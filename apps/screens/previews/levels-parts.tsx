import {
  createLevelsHooks,
  LEVELS_HOOKS_CALL,
  type LevelsOperations,
} from "@composable-os/pack-levels/client";
import { PersonLevelsView } from "../../../packs/levels/blocks/levels-parts/person-view.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { juniors, mia, nextGradings } from "./data/levels.ts";

const levels = createLevelsHooks(
  react,
  fakeClient<LevelsOperations>(LEVELS_HOOKS_CALL, {
    "x.levels.person": mia,
    "x.levels.nextGradings": nextGradings,
  }),
);

export const width = 480;

export default function Preview() {
  return <PersonLevelsView levels={levels} personId="Mia Ellis" setId={juniors.id} />;
}
