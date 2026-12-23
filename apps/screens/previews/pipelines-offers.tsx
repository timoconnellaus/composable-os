import {
  createPipelinesHooks,
  PIPELINES_HOOKS_CALL,
  type PipelinesOperations,
  pipelinesWords,
} from "@composable-os/pack-pipelines/client";
import { OffersByText } from "../../../packs/pipelines/blocks/pipelines-offers/offers.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { customerAnswer, tradeWords } from "./data/jobs.ts";

const hooksFor = (answer: typeof customerAnswer) =>
  createPipelinesHooks(
    react,
    fakeClient<PipelinesOperations>(PIPELINES_HOOKS_CALL, {
      "contact.offers": { items: [answer] },
    }),
  );
const said = hooksFor(customerAnswer);
const notAsked = hooksFor({
  ...customerAnswer,
  answer: null,
  how: null,
  from: null,
  at: null,
  wording: null,
});
const words = pipelinesWords(tradeWords);

export const width = 560;

/** Someone who said yes on the website's form, and someone nobody has asked. */
export default function Preview() {
  return (
    <div className="grid gap-6">
      <OffersByText words={words} pipelines={said} personId="per_1" />
      <OffersByText words={words} pipelines={notAsked} personId="per_2" />
    </div>
  );
}
