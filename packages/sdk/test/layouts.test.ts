// The view types a list offers (ADR 1051): a board by a state, a stage or a field declaring
// `board`; a calendar by the date the object declares; a gallery by an image field. The check
// refuses a pack's view of a type its object does not support.
import { describe, expect, it } from "vitest";
import { defineExtension, layoutsOf, toManifest, validateManifest } from "../src/index.ts";

function shop(views: Record<string, unknown>, calendar?: unknown) {
  return defineExtension({
    id: "till",
    version: "1.0.0",
    contractVersion: 1,
    objects: {
      item: {
        label: "Item",
        plural: "Items",
        role: "setup",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name", required: true },
          category: { type: "select", label: "Category", options: [{ value: "a", label: "A" }] },
          picture: { type: "image", label: "Picture" },
          addedOn: { type: "date", label: "Added on" },
        },
      },
      night: {
        label: "Night",
        plural: "Nights",
        role: "setup",
        titleField: "name",
        ...(calendar === undefined ? {} : { calendar }),
        fields: {
          name: { type: "text", label: "Name", required: true },
          startsAt: { type: "datetime", label: "Starts" },
          status: {
            type: "select",
            label: "Status",
            board: true,
            options: [
              { value: "draft", label: "Draft" },
              { value: "on", label: "On" },
            ],
          },
        },
      },
    },
    views: views as never,
  } as never);
}

const issues = (views: Record<string, unknown>, calendar?: unknown) =>
  validateManifest(toManifest(shop(views, calendar)))
    .issues.filter((i) => /views|calendar|board/.test(i.path))
    .map((i) => `${i.path}: ${i.message}`);

describe("the view types a list offers (ADR 1051)", () => {
  it("derives them from declarations only", () => {
    const m = toManifest(shop({}, { date: "startsAt" }));
    expect(layoutsOf(m.objects.item as never)).toEqual({
      board: [],
      calendar: null,
      gallery: ["picture"],
    });
    expect(layoutsOf(m.objects.night as never)).toEqual({
      board: ["status"],
      calendar: { date: "startsAt" },
      gallery: [],
    });
  });

  it("refuses a calendar or a board of items, and a calendar by another date", () => {
    expect(
      issues(
        {
          byDay: { label: "By day", object: "till.item", type: "calendar", dateField: "addedOn" },
          byCategory: {
            label: "By category",
            object: "till.item",
            type: "board",
            groupBy: "category",
          },
          nights: {
            label: "Nights",
            object: "till.night",
            type: "calendar",
            dateField: "startsAt",
          },
        },
        { date: "startsAt" },
      ),
    ).toEqual([
      "views.byDay.type: till.item declares no `calendar` date: it is not shown by date",
      "views.byCategory.type: till.item has no state, stage or field declaring `board` to group a board by",
    ]);
  });

  it("refuses a calendar date that is not a date", () => {
    expect(issues({}, { date: "name" })).toEqual([
      'objects.night.calendar.date: "name" must be a date or datetime field of night',
    ]);
  });
});
