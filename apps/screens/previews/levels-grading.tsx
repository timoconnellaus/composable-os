import {
  createLevelsHooks,
  LEVELS_HOOKS_CALL,
  type LevelsOperations,
} from "@composable-os/pack-levels/client";
import { GradingDay } from "../../../packs/levels/blocks/levels-grading/grading-day.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { gradingDay } from "./data/levels.ts";

const levels = createLevelsHooks(
  react,
  fakeClient<LevelsOperations>(LEVELS_HOOKS_CALL, { "x.levels.grading": gradingDay }),
);

export const width = 640;

export default function Preview() {
  return <GradingDay levels={levels} eventId="evt_grading" />;
}
