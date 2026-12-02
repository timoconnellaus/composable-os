// Message files and the glossary (stage 86 Part H): the formatter's subset of ICU (arguments,
// plural, select, glossary terms), the translator's fallback and overrides, and the types that
// make an unknown key fail typecheck.
import { describe, expect, it } from "vitest";
import {
  checkMessages,
  DEFAULT_GLOSSARY,
  defineMessages,
  formatMessage,
  type Glossary,
  glossaryWord,
  MessageSyntaxError,
  manifestLabel,
  manifestLabelKey,
  parseMessage,
  type Translation,
  translator,
} from "../src/messages.ts";

const gym: Glossary = {
  person: { one: "member", other: "members" },
  coach: { one: "trainer", other: "trainers" },
};

describe("formatMessage: arguments", () => {
  it("fills a parameter, a number as written", () => {
    expect(formatMessage("Open {slice}", { slice: "Shop" })).toBe("Open Shop");
    expect(formatMessage("{a} and {b}", { a: 1, b: "two" })).toBe("1 and two");
  });

  it("leaves a missing parameter as it is written", () => {
    expect(formatMessage("Open {slice}")).toBe("Open {slice}");
  });

  it("is plain text with no arguments, apostrophes and all", () => {
    expect(formatMessage("You don't have permission.")).toBe("You don't have permission.");
    expect(formatMessage("Search everything…")).toBe("Search everything…");
  });

  it("quotes a brace with apostrophes, and '' is one apostrophe", () => {
    expect(formatMessage("Write '{name}' for a name")).toBe("Write {name} for a name");
    expect(formatMessage("It''s {x}", { x: 1 })).toBe("It's 1");
  });

  it("allows spaces inside an argument", () => {
    expect(formatMessage("Hi { name }", { name: "Ada" })).toBe("Hi Ada");
  });
});

describe("formatMessage: plural", () => {
  const orders = "{count, plural, =0 {No orders} one {# order} other {# orders}}";

  it("chooses one, other and an exact =0", () => {
    expect(formatMessage(orders, { count: 0 })).toBe("No orders");
    expect(formatMessage(orders, { count: 1 })).toBe("1 order");
    expect(formatMessage(orders, { count: 2 })).toBe("2 orders");
  });

  it("writes # as the locale writes the number", () => {
    expect(formatMessage(orders, { count: 1200 })).toBe("1,200 orders");
    expect(formatMessage(orders, { count: 1200 }, { locale: "de" })).toBe("1.200 orders");
  });

  it("an exact case wins over its category", () => {
    expect(
      formatMessage("{n, plural, =1 {just one} one {# thing} other {# things}}", { n: 1 }),
    ).toBe("just one");
  });

  it("falls back to other when the locale's category has no case", () => {
    // Polish 2 is "few": no case for it, so other.
    expect(formatMessage("{n, plural, one {# a} other {# b}}", { n: 2 }, { locale: "pl" })).toBe(
      "2 b",
    );
    expect(
      formatMessage("{n, plural, one {# a} few {# c} other {# b}}", { n: 2 }, { locale: "pl" }),
    ).toBe("2 c");
  });

  it("takes an offset off #", () => {
    expect(
      formatMessage(
        "{n, plural, offset:1 =0 {nobody} =1 {you} one {you and # other} other {you and # others}}",
        {
          n: 3,
        },
      ),
    ).toBe("you and 2 others");
  });

  it("holds arguments, terms and selects inside a case", () => {
    expect(
      formatMessage(
        "{count, plural, one {# {term:person} in {place}} other {# {term:people} in {place}}}",
        { count: 2, place: "Yoga" },
        { glossary: gym },
      ),
    ).toBe("2 members in Yoga");
  });

  it("reads a missing or odd count as 0", () => {
    expect(formatMessage(orders, {})).toBe("No orders");
    expect(formatMessage(orders, { count: "x" })).toBe("No orders");
  });

  it("keeps # literal outside a plural", () => {
    expect(formatMessage("Order #{n}", { n: 42 })).toBe("Order #42");
  });
});

describe("formatMessage: select", () => {
  const delivery = "{kind, select, post {Post} collect {Collect} other {Deliver}}";

  it("chooses the case by value, else other", () => {
    expect(formatMessage(delivery, { kind: "post" })).toBe("Post");
    expect(formatMessage(delivery, { kind: "collect" })).toBe("Collect");
    expect(formatMessage(delivery, { kind: "drone" })).toBe("Deliver");
    expect(formatMessage(delivery, {})).toBe("Deliver");
  });

  it("nests a plural in a select", () => {
    expect(
      formatMessage(
        "{kind, select, post {{n, plural, one {# parcel} other {# parcels}}} other {nothing}}",
        { kind: "post", n: 3 },
      ),
    ).toBe("3 parcels");
  });
});

describe("formatMessage: glossary terms", () => {
  it("reads a term's one form, and its other form by the default plural", () => {
    expect(formatMessage("Book a {term:class}")).toBe("Book a class");
    expect(formatMessage("{term:people} waiting")).toBe("people waiting");
    expect(formatMessage("{term:person} joined", {}, { glossary: gym })).toBe("member joined");
    expect(formatMessage("{term:people} waiting", {}, { glossary: gym })).toBe("members waiting");
  });

  it("reads a product's own term by its key and its own other form", () => {
    const own: Glossary = { member: { one: "member", other: "members" } };
    expect(formatMessage("{term:member}/{term:members}", {}, { glossary: own })).toBe(
      "member/members",
    );
  });

  it("capitalises {Term:x}", () => {
    expect(formatMessage("{Term:person} since {date}", { date: "May" }, { glossary: gym })).toBe(
      "Member since May",
    );
    expect(formatMessage("{Term:coaches}", {}, { glossary: gym })).toBe("Trainers");
  });

  it("writes a term no glossary holds as it is", () => {
    expect(formatMessage("{term:widget}")).toBe("widget");
  });

  it("keeps the defaults under a product's partial glossary", () => {
    expect(glossaryWord("session", gym)).toBe("session");
    expect(glossaryWord("passes", gym)).toBe("passes");
    expect(Object.keys(DEFAULT_GLOSSARY).sort()).toEqual([
      "class",
      "coach",
      "pass",
      "person",
      "session",
    ]);
  });
});

describe("parsing", () => {
  it("refuses a malformed message, and formatMessage returns it as written", () => {
    for (const bad of [
      "{",
      "Hi {name",
      "}",
      "{n, plural, one {#}}",
      "{n, choice, a {x} other {y}}",
      "{n, plural, one {# a} other {# b}",
    ]) {
      expect(() => parseMessage(bad)).toThrow(MessageSyntaxError);
      expect(formatMessage(bad, { n: 1, name: "x" })).toBe(bad);
    }
  });

  it("checkMessages names each key that does not parse", () => {
    expect(checkMessages({ "a.ok": "Fine {x}", "a.bad": "Broken {x" })).toEqual([
      { key: "a.bad", error: expect.stringContaining("Expected") },
    ]);
  });
});

describe("translator", () => {
  const en = defineMessages({
    "orders.markSent": "Mark sent",
    "orders.count": "{count, plural, one {# order} other {# orders}}",
    "orders.buyer": "{Term:person}",
  });

  it("reads the English file, in the product's glossary", () => {
    const t = translator(en, { glossary: gym });
    expect(t("orders.markSent")).toBe("Mark sent");
    expect(t("orders.count", { count: 3 })).toBe("3 orders");
    expect(t("orders.buyer")).toBe("Member");
  });

  it("falls back to English for a key a partial language file lacks", () => {
    const fr: Translation<typeof en> = { "orders.markSent": "Marquer envoyé" };
    const t = translator(en, { overrides: fr, locale: "fr" });
    expect(t("orders.markSent")).toBe("Marquer envoyé");
    expect(t("orders.count", { count: 1 })).toBe("1 order");
  });

  it("lets a client app's own file override a key, over a language file", () => {
    const fr: Translation<typeof en> = { "orders.markSent": "Marquer envoyé" };
    const clientApp: Translation<typeof en> = { "orders.markSent": "Posted" };
    const t = translator(en, { overrides: [fr, clientApp] });
    expect(t("orders.markSent")).toBe("Posted");
  });

  it("types its keys: an unknown key or an unknown key in a language file fails typecheck", () => {
    const t = translator(en);
    // @ts-expect-error: not a key of the file.
    expect(t("orders.nope")).toBe("orders.nope");
    // @ts-expect-error: a language file may hold only the English file's keys.
    const wrong: Translation<typeof en> = { "orders.markSentt": "x" };
    expect(wrong).toBeTruthy();
  });
});

describe("manifest labels", () => {
  it("derives a label's key from the pack and its path", () => {
    expect(manifestLabelKey("shop", "object.item.label")).toBe("shop.object.item.label");
    expect(manifestLabelKey("shop", "object.item.field.price.label")).toBe(
      "shop.object.item.field.price.label",
    );
  });

  it("reads the manifest's English unless a translation holds its key", () => {
    expect(manifestLabel("shop", "object.item.label", "Item")).toBe("Item");
    expect(
      manifestLabel("shop", "object.item.plural", "Items", {
        "shop.object.item.plural": "Articles",
      }),
    ).toBe("Articles");
  });

  it("puts a label's glossary terms in the product's words", () => {
    expect(
      manifestLabel("bookings", "object.booking.field.person.label", "{Term:person}", undefined, {
        glossary: gym,
      }),
    ).toBe("Member");
  });
});
