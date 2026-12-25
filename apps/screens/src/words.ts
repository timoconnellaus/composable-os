// The words the drawn screens and the docs pictures are in (ADR 1400): the gym's where the made-up
// business is a gym, which is all of them but the trades screens, which keep the platform's.
import { setGlossary } from "@composable-os/sdk/messages";
import { gym } from "../../../products/gym/product.ts";

/** Tells the page its words, for a screen drawn as a gym's (`true`) or a trade business's. */
export function wearWords(isGym: boolean): void {
  setGlossary(isGym ? gym.glossary : null);
}
