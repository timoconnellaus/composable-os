// The Approvals inbox's wording: action titles, readable diffs, bulk grouping and the decision
// summaries (dependency cascades, failures).
import { describe, expect, it } from "vitest";
import {
  actionTitle,
  diffLines,
  groupPreview,
  isRecordId,
  type ObjectWords,
  type PreviewEntry,
  pendingActionTitle,
  readAgainSuggestion,
  summariseDecision,
  unnamed,
} from "../src/components/approvals/describe.ts";
import { formatDateTime } from "../src/lib/format.ts";

const update = (id: string, diff: PreviewEntry["diff"]): PreviewEntry => ({
  object: "person",
  id,
  action: "update",
  diff,
});

describe("actionTitle", () => {
  it("counts the operation's own records", () => {
    const preview = [1, 2, 3].map((n) => update(`per_${n}`, {}));
    expect(actionTitle("person.updateMany", preview)).toBe("Update 3 people");
    expect(actionTitle("person.create", [update("per_pending_1", {})])).toBe("Create person");
    expect(actionTitle("organisation.deleteMany", [])).toBe("Delete organisation");
    expect(actionTitle("activity.log", [])).toBe("Log activity");
    expect(actionTitle("person.changeJob", [])).toBe("Change job of person");
  });
});

describe("actionTitle for outbound items", () => {
  it("uses the gatekeeper's title, then the action kind, then the connection", () => {
    expect(
      actionTitle("integration.outbound", [], {
        title: "Send mail to ada@ext.test",
        actionKind: { tag: "fake.send", label: "Send mail" },
      }),
    ).toBe("Send mail to ada@ext.test");
    expect(
      actionTitle("integration.outbound", [], {
        title: " ",
        actionKind: { tag: "slack.post", label: "Post to Slack" },
      }),
    ).toBe("Post to Slack");
    expect(actionTitle("integration.outbound", [], { connectionTitle: "Sales inbox" })).toBe(
      "Outbound action on Sales inbox",
    );
    expect(actionTitle("integration.outbound", [])).toBe("Outbound action");
  });
});

describe("diffLines", () => {
  it("labels fields from the registry and shows added, removed and changed values", () => {
    const lines = diffLines(
      update("per_1", {
        location: { before: "Hobart", after: "Perth" },
        jobTitle: { before: null, after: "CTO" },
        tags: { before: ["a", "b"], after: ["b", "sydney-2026"] },
        emails: { before: [{ email: "x@example.com" }], after: [] },
      }),
    );
    expect(lines).toEqual([
      { kind: "change", label: "Location", text: "Perth", before: "Hobart" },
      expect.objectContaining({ kind: "add", text: "CTO" }),
      { kind: "add", label: "Tags", text: "sydney-2026" },
      { kind: "remove", label: "Tags", text: "a" },
      { kind: "remove", label: "Emails", text: "x@example.com" },
    ]);
  });

  it("describes deletes without a diff", () => {
    expect(diffLines({ object: "person", id: "per_1", action: "delete", diff: {} })).toEqual([
      { kind: "remove", label: "", text: "Moved to Trash" },
    ]);
  });
});

describe("groupPreview", () => {
  it("groups records that change the same way and drops differing old values", () => {
    const groups = groupPreview([
      update("per_1", { location: { before: "A", after: "Perth" } }),
      update("per_2", { location: { before: "B", after: "Perth" } }),
      update("per_3", { location: { before: "C", after: "Hobart" } }),
    ]);
    expect(groups).toHaveLength(2);
    expect(groups[0]?.ids).toEqual(["per_1", "per_2"]);
    expect(groups[0]?.lines[0]).toEqual({ kind: "change", label: "Location", text: "Perth" });
    expect(groups[1]?.lines[0]).toMatchObject({ before: "C", text: "Hobart" });
  });
});

describe("unnamed", () => {
  it("names a record with no name to show by its kind, never its id (U14)", () => {
    expect(unnamed("person", "per_01JBCDEFGHJKMNPQRSTVWXYZ12")).toBe("Person");
    expect(unnamed("", "per_pending_01JBCDEFGHJKMNPQRSTVWXYZ12")).toBe("New person");
    expect(unnamed("shop.variant", VARIANT, objects)).toBe("Variant");
    expect(unnamed("shop.variant", VARIANT)).toBe("Variant");
  });
});

// Issue #695: an approval card names each record the way the record's page does.
const VARIANT = "rec_01M8ABCDEFGHJKMNPQRSTVWXYZ";
const TEE = "rec_01M8BBCDEFGHJKMNPQRSTVWXYZ";
const HOODIE = "rec_01M8CBCDEFGHJKMNPQRSTVWXYZ";
const WORDS: Record<string, ObjectWords> = {
  "shop.variant": {
    label: "Variant",
    plural: "Variants",
    fields: [
      { name: "item", label: "Item", fieldType: "relation", options: { to: "shop.item" } },
      { name: "name", label: "Name", fieldType: "text", options: null },
      { name: "price", label: "Price", fieldType: "currency", options: null },
      { name: "cost", label: "Supplier cost", fieldType: "currency", options: { currency: "USD" } },
      { name: "weight", label: "Weight (g)", fieldType: "number", options: null },
      { name: "margin", label: "Margin", fieldType: "percent", options: null },
      {
        name: "restockDay",
        label: "Restock day",
        fieldType: "number",
        options: { format: "weekday" },
      },
      { name: "onSaleFrom", label: "On sale from", fieldType: "date", options: null },
      { name: "countedAt", label: "Last counted", fieldType: "datetime", options: null },
      { name: "tracked", label: "Track stock", fieldType: "boolean", options: null },
      {
        name: "status",
        label: "Status",
        fieldType: "select",
        options: { choices: [{ value: "on_sale", label: "On sale" }] },
      },
    ],
  },
  "shop.item": { label: "Item", plural: "Items", fields: [] },
};
const objects = (name: string) => WORDS[name];
const names = new Map([
  [VARIANT, "Club tee, M"],
  [TEE, "Club tee"],
  [HOODIE, "Club hoodie"],
]);

/** Every word a card would show for these groups, its heading's kind included. */
function shown(groups: ReturnType<typeof groupPreview>): string[] {
  return groups.flatMap((g) => g.lines.flatMap((l) => [l.label, l.text, l.before ?? ""]));
}

describe("an approval card names records, never ids (issue #695)", () => {
  const moveVariant: PreviewEntry = {
    object: "shop.variant",
    id: VARIANT,
    action: "update",
    diff: { item: { before: TEE, after: HOODIE } },
  };

  it("names a relation's records before and after", () => {
    expect(diffLines(moveVariant, { names, objects })).toEqual([
      { kind: "change", label: "Item", text: "Club hoodie", before: "Club tee" },
    ]);
  });

  it("says a record it cannot name by its kind", () => {
    const lines = diffLines(moveVariant, { objects });
    expect(lines).toEqual([{ kind: "change", label: "Item", text: "an item", before: "an item" }]);
    expect(diffLines(moveVariant).flatMap((l) => [l.text, l.before])).not.toContain(TEE);
  });

  it("names records in lists and links", () => {
    const lines = diffLines(
      {
        object: "task",
        id: "tsk_01M8ABCDEFGHJKMNPQRSTVWXYZ",
        action: "update",
        diff: { links: { before: [], after: [{ object: "shop.variant", id: VARIANT }] } },
      },
      { names, objects },
    );
    expect(lines).toEqual([{ kind: "add", label: "Links", text: "Club tee, M" }]);
  });

  it("titles the action by the object's label, not its key", () => {
    expect(
      pendingActionTitle(
        { operation: "record.update", preview: [moveVariant], input: { object: "shop.variant" } },
        objects,
      ),
    ).toBe("Update variant");
    expect(actionTitle("record.update", [moveVariant, { ...moveVariant, id: TEE }])).toBe(
      "Update 2 variants",
    );
  });

  it("says a stock correction as the stock of its record, with its reason", () => {
    const groups = groupPreview(
      [
        {
          object: "stock_movement",
          id: "stm_01M8ABCDEFGHJKMNPQRSTVWXYZ",
          action: "create",
          diff: {
            object: { before: null, after: "shop.variant" },
            record: { before: null, after: VARIANT },
            place: { before: null, after: "default" },
            kind: { before: null, after: "adjusted" },
            quantity: { before: null, after: 12 },
            reason: { before: null, after: "A box of 12 arrived from the supplier" },
          },
        },
      ],
      { names, objects },
    );
    expect(groups).toHaveLength(1);
    expect(groups[0]?.about).toEqual({ object: "shop.variant", id: VARIANT });
    expect(groups[0]?.lines).toEqual([
      { kind: "add", label: "Correction", text: "+12" },
      { kind: "note", label: "Reason", text: "A box of 12 arrived from the supplier" },
    ]);
    expect(shown(groups).filter(isRecordId)).toEqual([]);
    expect(shown(groups).join(" ")).not.toMatch(/shop\.variant|adjusted|default/);
  });

  it("says a record moved to Trash in words: dates, money and choices as its page shows them", () => {
    const lines = diffLines(
      {
        object: "shop.variant",
        id: VARIANT,
        action: "delete",
        diff: {
          item: { before: TEE, after: null },
          price: { before: 70, after: null },
          cost: { before: 12.5, after: null },
          weight: { before: 1250, after: null },
          margin: { before: 35, after: null },
          restockDay: { before: 3, after: null },
          onSaleFrom: { before: "2026-11-02", after: null },
          countedAt: { before: "2026-12-01T09:30:00.000Z", after: null },
          tracked: { before: true, after: null },
          status: { before: "on_sale", after: null },
          deletedAt: { before: null, after: "2026-12-03T19:58:00.000Z" },
          deletedBy: { before: null, after: "usr_01M8ABCDEFGHJKMNPQRSTVWXYZ" },
        },
      },
      { names, objects, currency: "EUR" },
    );
    const words = lines.flatMap((l) => [l.label, l.text, l.before ?? ""]).join("\n");
    expect(lines[0]).toEqual({ kind: "remove", label: "", text: "Moved to Trash" });
    expect(lines).toContainEqual({ kind: "remove", label: "Item", text: "Club tee" });
    // Money in the host's base currency, never a default; a field's own currency says its code.
    expect(lines).toContainEqual({ kind: "remove", label: "Price", text: "€70.00" });
    expect(lines).toContainEqual({ kind: "remove", label: "Supplier cost", text: "$12.50 USD" });
    expect(lines).toContainEqual({ kind: "remove", label: "Weight (g)", text: "1,250" });
    expect(lines).toContainEqual({ kind: "remove", label: "Margin", text: "35%" });
    expect(lines).toContainEqual({ kind: "remove", label: "Restock day", text: "Wednesday" });
    expect(lines).toContainEqual({
      kind: "remove",
      label: "Last counted",
      text: formatDateTime("2026-12-01T09:30:00.000Z"),
    });
    expect(formatDateTime("2026-12-01T09:30:00.000Z")).toMatch(/1 Dec 2026/);
    expect(lines).toContainEqual({ kind: "remove", label: "On sale from", text: "2 Nov 2026" });
    expect(lines).toContainEqual({ kind: "remove", label: "Track stock", text: "Yes" });
    expect(lines).toContainEqual({ kind: "remove", label: "Status", text: "On sale" });
    // When it went to Trash, and who moved it, the action's own line already says.
    expect(words).not.toMatch(/Deleted|usr_/);
    // No raw date or time anywhere, nor a field's key or a choice's code.
    expect(words).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(words).not.toMatch(/countedAt|onSaleFrom|on_sale/);
  });

  it("says a date the screen has no field for as a date, never raw", () => {
    const lines = diffLines(update("per_1", { renewsOn: { before: null, after: "2027-01-15" } }));
    expect(lines).toEqual([{ kind: "add", label: "Renews on", text: "15 Jan 2027" }]);
  });

  it("recognises record ids", () => {
    expect(isRecordId(VARIANT)).toBe(true);
    expect(isRecordId("per_pending_01M8ABCDEFGHJKMNPQRSTVWXYZ")).toBe(true);
    expect(isRecordId("Club tee")).toBe(false);
  });
});

describe("summariseDecision", () => {
  it("reports dependents rejected by cascade", () => {
    const out = summariseDecision(
      "reject",
      [
        { actionId: "pac_1", status: "rejected", statusReason: "Rejected by Ada" },
        {
          actionId: "pac_2",
          status: "rejected",
          statusReason: "Rejected because an action it depends on was rejected",
        },
        {
          actionId: "pac_3",
          status: "rejected",
          statusReason: "Rejected because an action it depends on was rejected",
        },
      ],
      ["pac_1"],
    );
    expect(out.cascaded).toBe(2);
    expect(out.headline).toBe(
      "Rejected 1 change. Rejecting this also rejected 2 dependent actions.",
    );
  });

  it("lists failures and skips on approval", () => {
    const out = summariseDecision(
      "approve",
      [
        { actionId: "pac_1", status: "applied", statusReason: null },
        { actionId: "pac_2", status: "failed", statusReason: "Failed: No person per_x" },
        { actionId: "pac_3", status: "skipped", statusReason: "Skipped: pac_2 was not applied" },
      ],
      null,
    );
    expect(out.headline).toBe("Applied 1 change, 1 failed, 1 skipped.");
    expect(out.problems.map((p) => p.actionId)).toEqual(["pac_2", "pac_3"]);
  });
});

describe("a publish request's read-again suggestion (ADR 0702)", () => {
  it("is read from the diff and shown as the approver's choice, not as a field line", () => {
    const asked = update("rec_1", {
      publishedVersion: { before: 1, after: 2 },
      readAgain: { before: null, after: false },
      draftFingerprint: { before: "abc", after: "abc" },
    });
    expect(readAgainSuggestion([asked])).toBe(false);
    expect(diffLines(asked).map((l) => l.label)).not.toContain("Read again");
    expect(
      readAgainSuggestion([update("rec_2", { name: { before: "a", after: "b" } })]),
    ).toBeNull();
  });
});
