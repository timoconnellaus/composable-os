// A queued call with nothing (or not everything) to preview shows its inputs, and its title carries
// how many records it touches (ADR 0022 amendment, 2026-11-22): the agent's reason is never the
// only description of what approving will do. The inbox and the chat's card share these pieces.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  actionTitle,
  type ObjectLookup,
  readableInputs,
} from "../src/components/approvals/describe.ts";
import { DryRunNotes, ToolCallPreview } from "../src/components/approvals/tool-call-preview.tsx";

describe("a queued call with no preview", () => {
  it("lists its inputs, and says it runs on approval", () => {
    const html = renderToStaticMarkup(
      <ToolCallPreview
        input={{ id: "aut_1", object: "person", recordIds: ["a", "b"] }}
        pending
        ranAtQueue={false}
        tool={false}
      />,
    );
    expect(html).toContain('data-testid="call-inputs"');
    expect(html).toContain("It runs, once you approve, with:");
    // In words: no key, no JSON, no id (U14).
    expect(html).toContain("Records");
    expect(html).not.toContain("recordIds");
    expect(html).not.toContain("[&quot;");
    expect(html).not.toContain("aut_1");
  });

  it("shows an amount kept in cents as money", () => {
    const html = renderToStaticMarkup(
      <ToolCallPreview
        input={{ amount: 2000, why: "Helped pack up" }}
        pending
        ranAtQueue={false}
        tool={false}
        cents="AUD"
      />,
    );
    expect(html).toContain("20.00");
    expect(html).not.toContain("2000");
  });

  it("titles a bulk call by its count", () => {
    expect(actionTitle("automation.run", [], {}, 500)).toBe("Run automation (500 records)");
  });

  it("says a tool queued before the fix may already have run", () => {
    const html = renderToStaticMarkup(<ToolCallPreview input={{ id: "x" }} pending ranAtQueue />);
    expect(html).toContain('data-testid="tool-ran-at-queue"');
    expect(html).toContain("Rejecting it is recommended");
  });

  it("shows the dry run's notes", () => {
    const html = renderToStaticMarkup(<DryRunNotes notes={["Runs on approval: it uses x"]} />);
    expect(html).toContain("Runs on approval: it uses x");
  });
});

// Issue #695: a card with no preview (a tool, or a call that runs on approval) shows its inputs,
// and names the records in them as their pages do: never an id or an object's key.
describe("the records a call's inputs name (issue #695)", () => {
  const VARIANT = "rec_01M8ZQ4V7X2K9T3N5B6C8D0E1F";
  const ITEM = "rec_01M8ZQ4V7X2K9T3N5B6C8D0E2G";
  const PERSON = "per_01M8ZQ4V7X2K9T3N5B6C8D0E3H";
  const ID_RE = /\b[a-z]{2,4}_(?:pending_)?[0-9A-HJKMNP-TV-Z]{26}\b/;
  const objects: ObjectLookup = (object) =>
    object === "shop.variant"
      ? { label: "Variant", plural: "Variants", fields: [] }
      : object === "shop.item"
        ? { label: "Item", plural: "Items", fields: [] }
        : undefined;
  const names = new Map([
    [VARIANT, "Club tee, M"],
    [PERSON, "Ada Lovelace"],
  ]);

  function card(input: unknown, tool: boolean, context: { names?: Map<string, string> } = {}) {
    return renderToStaticMarkup(
      <ToolCallPreview
        input={input}
        pending
        ranAtQueue={false}
        tool={tool}
        objects={objects}
        {...context}
      />,
    );
  }

  for (const tool of [true, false]) {
    const kind = tool ? "a queued tool" : "a call that runs on approval";

    it(`${kind}: names the record, never its id or its object's key`, () => {
      const html = card({ object: "shop.variant", id: VARIANT }, tool, { names });
      expect(html).toContain("Variant");
      expect(html).toContain("Club tee, M");
      expect(html).not.toMatch(ID_RE);
      expect(html).not.toContain("shop.variant");
      expect(html).not.toMatch(/>id</);
      expect(html).not.toMatch(/>object</);
    });

    it(`${kind}: a record with no name to show reads as its kind`, () => {
      const html = card({ object: "shop.variant", id: VARIANT }, tool);
      expect(html).toContain("a variant");
      expect(html).not.toMatch(ID_RE);
      expect(html).not.toContain("shop.variant");
    });
  }

  it("names records in lists, links and core ids, and spells keys out", () => {
    const rows = readableInputs(
      {
        object: "shop.variant",
        ids: [VARIANT, ITEM],
        personId: PERSON,
        link: { object: "shop.item", id: ITEM },
        reason: "Gone quiet",
        quantity: 2,
        draft: true,
        options: { note: "Rush", leadId: "rec_01M8ZQ4V7X2K9T3N5B6C8D0E4J" },
      },
      { names, objects },
    );
    expect(rows).toEqual([
      { name: "Variants", value: "Club tee, M, a variant" },
      { name: "Person", value: "Ada Lovelace" },
      { name: "Link", value: "an item" },
      { name: "Reason", value: "Gone quiet" },
      { name: "Quantity", value: "2" },
      { name: "Draft", value: "Yes" },
      { name: "Options", value: "Note: Rush; Lead: a record" },
    ]);
  });

  it("names an object on its own by its label", () => {
    expect(readableInputs({ object: "shop.item", status: "open" }, { objects })).toEqual([
      { name: "Kind", value: "Item" },
      { name: "Status", value: "open" },
    ]);
  });
});
