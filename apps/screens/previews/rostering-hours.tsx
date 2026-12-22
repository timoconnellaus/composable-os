import {
  createRosteringHooks,
  ROSTERING_HOOKS_CALL,
  type RosteringOperations,
} from "@composable-os/pack-rostering/client";
import { Hours } from "../../../packs/rostering/blocks/rostering-hours/hours.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { hoursAnswers } from "./data/hours.ts";

const rostering = createRosteringHooks(
  react,
  fakeClient<RosteringOperations>(ROSTERING_HOOKS_CALL, hoursAnswers),
);

export const width = 1280;

export default function Preview() {
  return <Hours rostering={rostering} />;
}
