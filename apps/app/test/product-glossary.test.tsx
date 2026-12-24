// The product's words reach the browser (ADR 1400): the server writes them into the page's <head>
// and the browser reads the same words back, whatever characters they hold.
import { applyGlossary, type Glossary, resolveGlossary } from "@composable-os/sdk/messages";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  glossaryContent,
  glossaryFromContent,
  PRODUCT_GLOSSARY_META,
} from "../src/components/product-glossary.ts";

/** What the browser reads of a page whose product says `glossary`. */
const browserReads = (glossary: Glossary): Glossary => {
  const html = renderToStaticMarkup(
    <meta name={PRODUCT_GLOSSARY_META} content={glossaryContent(glossary)} />,
  );
  const attribute = /content="([^"]*)"/.exec(html)?.[1] ?? "";
  const entities: Record<string, string> = {
    "&quot;": '"',
    "&#x27;": "'",
    "&lt;": "<",
    "&gt;": ">",
    "&amp;": "&",
  };
  return glossaryFromContent(
    attribute.replace(/&(?:quot|#x27|lt|gt|amp);/g, (e) => entities[e] as string),
  );
};

const GYM: Glossary = {
  business: { one: "gym", other: "gyms" },
  customer: { one: "member", other: "members" },
  staffmember: { one: "coach", other: "coaches" },
};

describe("the product's words on a page", () => {
  it("are the same in the browser as on the server", () => {
    expect(resolveGlossary(browserReads(GYM))).toEqual(resolveGlossary(GYM));
    expect(applyGlossary("{Term:staffmembers} and {term:customers}", browserReads(GYM))).toBe(
      "Coaches and members",
    );
  });

  it("keep quotes, ampersands and a closing tag as written", () => {
    const odd: Glossary = {
      customer: { one: `</head> "guest" & co's`, other: `<b>guests</b>` },
    };
    expect(browserReads(odd)).toEqual(odd);
  });

  it("are the platform's when the product names none, or the page's tag cannot be read", () => {
    expect(glossaryContent({})).toBe("");
    expect(browserReads({})).toEqual({});
    expect(glossaryFromContent(null)).toEqual({});
    expect(glossaryFromContent("not json")).toEqual({});
  });
});
