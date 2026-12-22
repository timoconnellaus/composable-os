// `sellable.recurring.notice` (ADR 1751): the plan's pack names a number setting of its own that
// holds the weeks of notice on cancel. It must be a person's to change, none until one sets it,
// and bounded.
import { describe, expect, it } from "vitest";
import { MAX_NOTICE_WEEKS, validateManifest } from "../src/index.ts";

function gym(setting: Record<string, unknown> | undefined) {
  return {
    id: "gym",
    version: "1.0.0",
    contractVersion: 1,
    permissions: {},
    ...(setting ? { settings: { noticeWeeks: setting } } : {}),
    objects: {
      plan: {
        label: "Plan",
        plural: "Plans",
        titleField: "title",
        fields: {
          title: { type: "text", label: "Title", required: true },
          price: { type: "currency", label: "Price", currency: "AUD" },
        },
        sellable: {
          price: "price",
          recurring: { interval: "week", notice: { setting: "noticeWeeks" } },
        },
      },
    },
  };
}

const good = {
  type: "number",
  label: "Notice to cancel (weeks)",
  default: 0,
  min: 0,
  max: 12,
  personApproves: true,
};

const issues = (setting: Record<string, unknown> | undefined) =>
  validateManifest(gym(setting)).issues.map((i) => `${i.path}: ${i.message}`);

describe("sellable.recurring.notice", () => {
  it("accepts a bounded number setting a person approves, none by default", () => {
    expect(issues(good)).toEqual([]);
    const { default: _none, ...noDefault } = good;
    expect(issues(noDefault)).toEqual([]);
  });

  it("refuses a setting that is missing, not a number, an AI's to change, unbounded or on by default", () => {
    const at = "objects.plan.sellable.recurring.notice.setting";
    expect(issues(undefined)).toEqual([`${at}: "noticeWeeks" must be a number setting of gym`]);
    expect(issues({ ...good, type: "text", default: "0" })).toEqual([
      `${at}: "noticeWeeks" must be a number setting of gym`,
    ]);
    expect(issues({ ...good, personApproves: false })).toEqual([
      `${at}: "noticeWeeks" must be a setting a person approves (personApproves): the notice on cancel is never an AI's to change`,
    ]);
    const bounds = `${at}: "noticeWeeks" must be bounded from 0 to at most ${MAX_NOTICE_WEEKS} weeks, and none (0 or no default) until a person sets it`;
    expect(issues({ ...good, max: MAX_NOTICE_WEEKS + 1 })).toEqual([bounds]);
    const { max: _max, ...noMax } = good;
    expect(issues(noMax)).toEqual([bounds]);
    expect(issues({ ...good, min: -1 })).toEqual([bounds]);
    expect(issues({ ...good, default: 4 })).toEqual([bounds]);
  });
});
