import {
  createOffersHooks,
  OFFERS_HOOKS_CALL,
  type OffersOperations,
} from "@composable-os/pack-offers/client";
import { Offers } from "../../../packs/offers/blocks/offers-editor/offers.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { offers, proofKinds, records } from "./data/offers.ts";

const hooks = createOffersHooks(
  react,
  fakeClient<OffersOperations>(OFFERS_HOOKS_CALL, {
    "x.offers.discounts": offers,
    "record.list": records,
    "proof.kinds": proofKinds,
  }),
);

export const width = 1280;

export default function Preview() {
  return <Offers offers={hooks} recordId="of_intro" />;
}
