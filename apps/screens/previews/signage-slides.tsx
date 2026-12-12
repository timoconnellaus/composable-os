import {
  createSignageHooks,
  SIGNAGE_HOOKS_CALL,
  type SignageOperations,
} from "@composable-os/pack-signage/client";
import { SlideLibrary } from "../../../packs/signage/blocks/signage-slides/slides.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { SLIDES } from "./data/signage.tsx";

const signage = createSignageHooks(
  react,
  fakeClient<SignageOperations>(SIGNAGE_HOOKS_CALL, {
    "x.signage.slides": { slides: SLIDES },
  }),
);

export const width = 1024;

export default function Preview() {
  return <SlideLibrary signage={signage} />;
}
