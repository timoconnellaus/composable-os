// The host's own words (stage 86 Part H): `coreWords()` is `t` over core's message file
// (`packages/core/messages/en.ts`) with the product's glossary, read per request, so a client's
// mail and notifications say "member" where its product does. Server side only.
import { DEFAULT_GLOSSARY, type Glossary, type Translate, translator } from "@composable-os/sdk";
import en from "../messages/en.ts";
import { currentProduct } from "./product.ts";

/** Core's English message file. */
export const CORE_MESSAGES = en;

/**
 * The product's glossary for the code running now: its terms over the platform's neutral ones.
 * Read defensively: a product written before stage 86 has none.
 */
export function productGlossary(): Glossary {
  const glossary = (currentProduct() as { glossary?: Glossary } | null)?.glossary;
  return glossary ? { ...DEFAULT_GLOSSARY, ...glossary } : DEFAULT_GLOSSARY;
}

/** `t` over core's words, in the current product's glossary. */
export function coreWords(): Translate<typeof en> {
  return translator(en, { glossary: productGlossary() });
}
