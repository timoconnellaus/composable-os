// COS-13: the approval card in a reviewer's words (Today's "Waiting for you" and Approvals'
// "Awaiting review" share it). No risk key: a short phrase only where the title cannot say it; a
// deletion names its record and shows only the facts its list row shows; the preview in the app's
// own type, old struck and new in green, no "+" or "−" marks; a decided card's counts.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ChangePreview } from "../src/components/approvals/change-preview.tsx";
import {
  afterDecision,
  countsLine,
  groupPreview,
  keepNames,
  listRowFacts,
  type ObjectWords,
  type PreviewEntry,
  pendingActionTitle,
  riskPhrase,
} from "../src/components/approvals/describe.ts";

const RED_CAP_S = "rec_01M8ABCDEFGHJKMNPQRSTVWXYZ";
const RED_CAP = "rec_01M8BBCDEFGHJKMNPQRSTVWXYZ";
const BLUE_M = "rec_01M8CBCDEFGHJKMNPQRSTVWXYZ";
const SAM = "per_01M8DBCDEFGHJKMNPQRSTVWXYZ";

const WORDS: Record<string, ObjectWords> = {
  "shop.variant": {
    label: "Variant",
    plural: "Variants",
    fields: [
      { name: "name", label: "Name", fieldType: "text", options: null },
      { name: "item", label: "Product", fieldType: "relation", options: { to: "shop.item" } },
      { name: "onHand", label: "On hand", fieldType: "number", options: null },
      { name: "held", label: "Held", fieldType: "number", options: null },
      { name: "available", label: "Available", fieldType: "number", options: null },
      { name: "price", label: "Price", fieldType: "currency", options: null },
      {
        name: "state",
        label: "State",
        fieldType: "select",
        options: { choices: [{ value: "active", label: "Active" }] },
      },
    ],
  },
  "shop.item": { label: "Item", plural: "Items", fields: [] },
};
const objects = (name: string) => WORDS[name];
const names = new Map([
  [RED_CAP_S, "Red cap, S"],
  [RED_CAP, "Red cap"],
  [BLUE_M, "Blue hoodie, M"],
  [SAM, "Sam Lee"],
]);

/** The Stock list the Shop ships: its row shows the variant's item and what is on hand. */
const STOCK_VIEW = {
  ownerId: "extension:shop",
  spec: {
    type: "table" as const,
    columns: ["name", "item", "onHand", "held", "available", "reorderAt", "supplier"],
  },
};
const listFacts = (object: string) =>
  object === "shop.variant" ? listRowFacts([STOCK_VIEW], "name") : undefined;

const deleteRedCap: PreviewEntry = {
  object: "shop.variant",
  id: RED_CAP_S,
  action: "delete",
  diff: {
    name: { before: "Red cap, S", after: null },
    item: { before: RED_CAP, after: null },
    onHand: { before: 0, after: null },
    held: { before: 0, after: null },
    available: { before: 0, after: null },
    state: { before: "active", after: null },
    deletedAt: { before: null, after: "2026-12-07T05:00:00.000Z" },
  },
};

const deleteSam: PreviewEntry = {
  object: "person",
  id: SAM,
  action: "delete",
  diff: {
    displayName: { before: "Sam Lee", after: null },
    emails: { before: [{ email: "sam@example.com" }], after: null },
    deletedAt: { before: null, after: "2026-12-07T05:00:00.000Z" },
  },
};

const action = (
  risk: string,
  operation = "record.update",
  outbound: Parameters<typeof riskPhrase>[0]["outbound"] = null,
) => ({ risk, operation, outbound });

const outbound = (vendor: string, tag: string | null, label = "") => ({
  vendor,
  title: "",
  actionKind: tag ? { tag, label } : null,
});

describe("a change's risk, in a reviewer's words (examples 1 and 2)", () => {
  it("says nothing for a write, a bulk write or a destructive change: the title says it", () => {
    expect(riskPhrase(action("write"))).toBeNull();
    expect(riskPhrase(action("bulk-write", "record.updateMany"))).toBeNull();
    expect(riskPhrase(action("destructive", "record.delete"))).toBeNull();
  });

  it("says a change that sends something outside the business sends it", () => {
    expect(
      riskPhrase(
        action("outbound", "integration.outbound", outbound("email-send", "email.send", "Email")),
      ),
    ).toBe("Sends an email");
    expect(riskPhrase(action("outbound", "quote.send"))).toBe("Sends an email");
    expect(
      riskPhrase(action("outbound", "integration.outbound", outbound("slack", "chat.postMessage"))),
    ).toBe("Sends a message");
    expect(riskPhrase(action("outbound", "integration.outbound", outbound("text", null)))).toBe(
      "Sends a message",
    );
    expect(
      riskPhrase(
        action(
          "outbound",
          "integration.outbound",
          outbound("payments", "payments.refund", "Refund a payment"),
        ),
      ),
    ).toBe("Sends money back");
    expect(
      riskPhrase(
        action(
          "outbound",
          "integration.outbound",
          outbound("payments", "payments.subscription.pause", "Pause a subscription"),
        ),
      ),
    ).toBe("Goes outside the business");
  });

  it("says a change to the app's set-up changes it", () => {
    expect(riskPhrase(action("schema", "schema.addField"))).toBe("Changes how the app is set up");
    expect(riskPhrase(action("extension", "extension.apply"))).toBe(
      "Changes how the app is set up",
    );
  });

  it("never shows a risk class key (U14)", () => {
    const risks = ["read", "write", "bulk-write", "destructive", "outbound", "schema", "extension"];
    for (const risk of risks) {
      const phrase = riskPhrase(action(risk)) ?? "";
      expect(phrase).not.toMatch(/\b(?:write|bulk-write|destructive|outbound|schema|extension)\b/);
    }
  });
});

describe("a deletion: its name and its list row's facts (examples 3 and 4)", () => {
  it("names the record in the title", () => {
    expect(
      pendingActionTitle(
        { operation: "record.delete", preview: [deleteRedCap], input: { object: "shop.variant" } },
        objects,
        names,
      ),
    ).toBe("Delete variant Red cap, S");
    expect(
      pendingActionTitle({ operation: "person.deleteMany", preview: [deleteSam] }, objects, names),
    ).toBe("Delete person Sam Lee");
  });

  it("keeps a change of many records titled by its count", () => {
    const many = [RED_CAP_S, BLUE_M].map((id) => ({ ...deleteRedCap, id, action: "update" }));
    expect(
      pendingActionTitle(
        { operation: "record.updateMany", preview: many, input: { object: "shop.variant" } },
        objects,
        names,
      ),
    ).toBe("Update 2 variants");
  });

  it("takes the facts from the list the object's pack ships, the title left out, two at most", () => {
    expect(listRowFacts([STOCK_VIEW], "name")).toEqual(["item", "onHand"]);
    // A person's own saved view is theirs, not the list row the pack declared.
    expect(listRowFacts([{ ...STOCK_VIEW, ownerId: "usr_1" }], "name")).toEqual([]);
    expect(listRowFacts([], "name")).toEqual([]);
  });

  it("shows only those facts, each as its list shows it, and no Name, State, Held or Available", () => {
    const [group] = groupPreview([deleteRedCap], { names, objects, listFacts });
    expect(group?.lines).toEqual([
      { kind: "fact", label: "Product", text: "Red cap" },
      { kind: "fact", label: "On hand", text: "0" },
    ]);
  });

  it("shows the name only when the object's list declares no facts, and never Moved to Trash", () => {
    const [person] = groupPreview([deleteSam], { names, objects, listFacts });
    expect(person?.lines).toEqual([]);
    const html = renderToStaticMarkup(
      <ChangePreview
        groups={groupPreview([deleteSam], { names, objects, listFacts })}
        names={names}
        objects={objects}
        named
      />,
    );
    expect(html).not.toContain("Moved to Trash");
    expect(html).not.toContain("sam@example.com");
  });
});

describe("the preview, in the app's own type (example 9)", () => {
  const restock: PreviewEntry = {
    object: "shop.variant",
    id: BLUE_M,
    action: "update",
    diff: { onHand: { before: 4, after: 12 } },
  };

  it("reads On hand 4 → 12, old struck and new in green, with no monospace and no marks", () => {
    const html = renderToStaticMarkup(
      <ChangePreview
        groups={groupPreview([restock], { names, objects })}
        names={names}
        objects={objects}
        named
      />,
    );
    expect(html).not.toContain("font-mono");
    expect(html).toMatch(/<dt[^>]*>On hand<\/dt>/);
    expect(html).toMatch(/<del[^>]*>4<\/del>/);
    expect(html).toMatch(/<ins[^>]*text-green[^>]*>12<\/ins>/);
    // The title already names the variant: the preview does not say it again.
    expect(html).not.toContain("Blue hoodie, M");
    const text = html.replace(/<[^>]+>/g, " ");
    expect(text).not.toMatch(/(?:^|\s)[+−-]\s/);
  });

  it("writes an added or removed value without a + or − mark", () => {
    const html = renderToStaticMarkup(
      <ChangePreview
        groups={groupPreview(
          [
            {
              object: "person",
              id: SAM,
              action: "update",
              diff: { tags: { before: ["old"], after: ["new"] } },
            },
          ],
          { names, objects },
        )}
        names={names}
        objects={objects}
        named
      />,
    );
    const text = html.replace(/<[^>]+>/g, " ");
    expect(text).toContain("new");
    expect(text).toContain("old");
    expect(text).not.toMatch(/[+−]/);
  });

  it("keeps a bulk group's count and its list, in the records' own word", () => {
    const many = Array.from({ length: 14 }, (_, n) => ({
      object: "shop.variant",
      id: `rec_01M8${String(n).padStart(2, "0")}CDEFGHJKMNPQRSTVWXY`,
      action: "update",
      diff: { price: { before: 45, after: 49 } },
    }));
    const html = renderToStaticMarkup(
      <ChangePreview
        groups={groupPreview(many, { names, objects, currency: "USD" })}
        names={names}
        objects={objects}
        named
      />,
    );
    expect(html.replace(/<[^>]+>/g, "")).toContain("on 14 variants · show list");
    expect(html).toMatch(/<del[^>]*>\$45\.00<\/del>/);
  });
});

describe("a decided card (examples 5 to 7)", () => {
  const pending = (id: string) => ({ id, status: "pending" });
  const actions = [pending("a1"), pending("a2"), pending("a3")];

  it("counts what the decision did, at once: no change still needs review", () => {
    const decided = afterDecision(actions, [
      { actionId: "a1", status: "applied", statusReason: null },
      { actionId: "a2", status: "applied", statusReason: null },
      { actionId: "a3", status: "applied", statusReason: null },
    ]);
    expect(decided.every((a) => a.status === "applied")).toBe(true);
    expect(countsLine(decided)).toBe("3 changes · 3 applied");
  });

  it("counts a rejection and a failure the same way", () => {
    const rejected = afterDecision(actions.slice(0, 2), [
      { actionId: "a1", status: "rejected", statusReason: null },
      { actionId: "a2", status: "rejected", statusReason: null },
    ]);
    expect(countsLine(rejected)).toBe("2 changes · 2 rejected");
    const mixed = afterDecision(actions, [
      { actionId: "a1", status: "applied", statusReason: null },
      { actionId: "a2", status: "failed", statusReason: "Failed: gone" },
    ]);
    expect(countsLine(mixed)).toBe("3 changes · 1 needs review · 1 applied · 1 failed");
  });
});

// Verify on PR #792: once a deletion applied, the host no longer names a record in Trash, and the
// decided card read "Delete person" over "Person Person".
describe("a decided deletion keeps its record's name", () => {
  it("keeps a name the card has read, when the set is read again without it", () => {
    const before = new Map([[SAM, "Sam Lee"]]);
    const kept = keepNames(new Map(), before);
    // Read again after the deletion applied: the host has no name for the record in Trash.
    const after = keepNames(kept, new Map());
    expect(after.get(SAM)).toBe("Sam Lee");
    expect(
      pendingActionTitle({ operation: "person.deleteMany", preview: [deleteSam] }, objects, after),
    ).toBe("Delete person Sam Lee");
    // A name the host gives now wins over one kept from before (a rename).
    expect(keepNames(kept, new Map([[SAM, "Samuel Lee"]])).get(SAM)).toBe("Samuel Lee");
  });

  it("never says a record's kind twice when it has no name to show", () => {
    const html = renderToStaticMarkup(
      <ChangePreview
        groups={groupPreview([deleteSam], { objects, listFacts })}
        names={new Map()}
        objects={objects}
      />,
    );
    expect(html.replace(/<[^>]+>/g, " ")).not.toMatch(/Person\s+Person/);
    const update = renderToStaticMarkup(
      <ChangePreview
        groups={groupPreview(
          [
            {
              object: "person",
              id: SAM,
              action: "update",
              diff: { jobTitle: { before: null, after: "CTO" } },
            },
          ],
          { objects },
        )}
        names={new Map()}
        objects={objects}
      />,
    );
    const text = update.replace(/<[^>]+>/g, " ");
    expect(text).not.toMatch(/Person\s+Person/);
    expect(text).toContain("Person");
    expect(text).toContain("CTO");
  });
});
