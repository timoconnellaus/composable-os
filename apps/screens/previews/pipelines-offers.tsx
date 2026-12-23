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
const saidNo = hooksFor({
  ...customerAnswer,
  answer: "no",
  from: "“Book a plumber” form, not signed in",
});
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

/** A yes from the website's form, a no from one sent without signing in, and nobody asked yet. */
export default function Preview() {
  return (
    <div className="grid gap-6">
      <OffersByText words={words} pipelines={said} personId="per_1" />
      <OffersByText words={words} pipelines={saidNo} personId="per_2" />
      <OffersByText words={words} pipelines={notAsked} personId="per_3" />
    </div>
  );
}
