import {
  createLevelsHooks,
  LEVELS_HOOKS_CALL,
  type LevelsOperations,
} from "@composable-os/pack-levels/client";
import { ClassLevels } from "../../../packs/levels/blocks/levels-class/class-levels.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { classLevels, mia, nextGradings } from "./data/levels.ts";

const levels = createLevelsHooks(
  react,
  fakeClient<LevelsOperations>(LEVELS_HOOKS_CALL, {
    "x.levels.classLevels": classLevels,
    "x.levels.person": mia,
    "x.levels.nextGradings": nextGradings,
  }),
);

export const width = 1100;

/** Mia open beside the class. */
export const click = "Mia Ellis";

export default function Preview() {
  // The page's own box, as the admin gives a screen: the panel is as tall as what scrolls.
  return (
    <div className="h-[760px] overflow-y-auto">
      <ClassLevels levels={levels} classId="cls_1" />
    </div>
  );
}
