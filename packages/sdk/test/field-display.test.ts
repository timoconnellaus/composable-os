// How a field reads to a person (ADR 0023, amended 2026-11-30; U14 in docs/ui-rules.md): what the
// contract checks of a field's `format` (each fits its own field types) and `internal` (the
// host's own bookkeeping, which no form shows, so it cannot be required).
import { describe, expect, it } from "vitest";
import { defineExtension, toManifest, validateManifest } from "../src/index.ts";

function issues(fields: Record<string, unknown>) {
  const ext = defineExtension({
    id: "gym",
    version: "1.0.0",
    contractVersion: 1,
    objects: {
      visit: {
        label: "Visit",
        plural: "Visits",
        titleField: "title",
        fields: { title: { type: "text", label: "Title" }, ...fields } as never,
      },
    },
  });
  return validateManifest(toManifest(ext))
    .issues.filter((i) => i.path.startsWith("objects.visit.fields."))
    .map((i) => `${i.path}: ${i.message}`);
}

describe("field format", () => {
  it("takes a clock time and a weekday on a number field and an order on a text field", () => {
    expect(
      issues({
        minute: { type: "number", label: "Starts at", format: "timeOfDay", min: 0, max: 1440 },
        weekday: { type: "number", label: "Weekday", format: "weekday" },
        order: { type: "text", label: "Order", format: "order", readOnly: true },
      }),
    ).toEqual([]);
  });

  it("refuses a format on a field type it does not fit", () => {
    expect(
      issues({
        at: { type: "text", label: "At", format: "timeOfDay" },
        order: { type: "number", label: "Order", format: "order" },
      }),
    ).toEqual([
      "objects.visit.fields.at.format: The timeOfDay format is for number fields",
      "objects.visit.fields.order.format: The order format is for text fields",
    ]);
  });
});

describe("internal fields", () => {
  it("are allowed, read-only or not", () => {
    expect(
      issues({
        key: { type: "text", label: "Key", readOnly: true, internal: true },
        paidFrom: { type: "text", label: "Paid from", internal: true },
      }),
    ).toEqual([]);
  });

  it("cannot be required, since no form asks for them", () => {
    expect(issues({ key: { type: "text", label: "Key", required: true, internal: true } })).toEqual(
      [
        "objects.visit.fields.key.internal: An internal field cannot be required: no form shows it to fill in",
      ],
    );
  });
});
