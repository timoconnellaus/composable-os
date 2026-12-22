import { createTextsHooks, TEXTS_HOOKS_CALL, type TextsOperations } from "@composable-os/client";
import {
  createPipelinesHooks,
  PIPELINES_HOOKS_CALL,
  type PipelinesOperations,
} from "@composable-os/pack-pipelines/client";
import { PipelinesBoard } from "../../../packs/pipelines/blocks/pipelines-board/board.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { board, gymWords, staff } from "./data/pipelines.ts";

const pipelines = createPipelinesHooks(
  react,
  fakeClient<PipelinesOperations>(PIPELINES_HOOKS_CALL, {
    "x.pipelines.board": board,
    "user.list": { items: staff, nextCursor: null },
  }),
);
const texts = createTextsHooks(react as never, fakeClient<TextsOperations>(TEXTS_HOOKS_CALL, {}));

export const width = 1280;

export default function Preview() {
  return <PipelinesBoard pipelines={pipelines} texts={texts} words={gymWords} />;
}
