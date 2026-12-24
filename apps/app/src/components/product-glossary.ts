// The product's words on the staff app's own pages (ADR 1400): what the packs' messages (`packWords`,
// `say`) fill `{term:customer}` from.
//
// Read as the product's name is (product-name.ts): the server knows them per request (the
// client's own product, on a host of many) and writes them into the page's <head>; the browser
// reads them back from there, so the first paint and the page after it say the same words and no
// request is made for them.

import { currentGlossary } from "@composable-os/core";
import { type Glossary, glossaryDifferences, setGlossary } from "@composable-os/sdk/messages";
import { createIsomorphicFn } from "@tanstack/react-start";

/** The <meta name> the root document carries the product's words in. */
export const PRODUCT_GLOSSARY_META = "cos-product-glossary";

let read: Glossary | null = null;

/** The words from the page, read once: they are the page's for as long as it is open. */
function fromPage(): Glossary {
  if (read) return read;
  const tag = document.querySelector<HTMLMetaElement>(`meta[name="${PRODUCT_GLOSSARY_META}"]`);
  try {
    const written = tag?.getAttribute("content");
    read = written ? (JSON.parse(written) as Glossary) : {};
  } catch {
    read = {};
  }
  return read;
}

/** The product's words: on the server, for this request; in the browser, from the page. */
export const productGlossary = createIsomorphicFn()
  .server((): Glossary => currentGlossary())
  .client((): Glossary => fromPage());

/** What the page carries: only the words that are the product's own, or "" for none. */
export function glossaryContent(): string {
  const own = glossaryDifferences(productGlossary()).map(({ key, own: forms }) => [key, forms]);
  return own.length ? JSON.stringify(Object.fromEntries(own)) : "";
}

setGlossary(() => productGlossary());
