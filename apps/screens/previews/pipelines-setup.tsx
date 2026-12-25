import { createTextsHooks, TEXTS_HOOKS_CALL, type TextsOperations } from "@composable-os/client";
import {
  createPipelinesHooks,
  PIPELINES_HOOKS_CALL,
  type PipelinesOperations,
} from "@composable-os/pack-pipelines/client";
import { PipelinesSetup } from "../../../packs/pipelines/blocks/pipelines-setup/setup.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { gymWords, moves, newStepPlan, pipelinesList, staff } from "./data/pipelines.ts";

const pipelines = createPipelinesHooks(
  react,
  fakeClient<PipelinesOperations>(PIPELINES_HOOKS_CALL, {
    "x.pipelines.pipelines": { items: pipelinesList },
    "x.pipelines.moves": { items: moves },
    "journey.signals": { items: [] },
    "x.pipelines.templates": { items: [] },
    "user.list": { items: staff, nextCursor: null },
    "followUp.plan.get": newStepPlan,
  }),
);
const texts = createTextsHooks(react as never, fakeClient<TextsOperations>(TEXTS_HOOKS_CALL, {}));

export const width = 1024;

export default function Preview() {
  return (
    <PipelinesSetup pipelines={pipelines} texts={texts} words={gymWords} recordId="pip_enquiries" />
  );
}

/** The owner opens the follow-ups on the pipeline's steps. */
export const click = "Follow-ups";
