// The framework a product's demo is written in (stage 92 Part A): a dataset's `$setup` keys, read
// from its steps on one fixed day. The datasets themselves are their products' (products/<id>/demo).
import { describe, expect, it } from "vitest";
import { type DemoDataset, demoSetupKeys, ref, setup, setupKeys } from "../src/index.ts";

const dataset: DemoDataset = {
  key: "fixture",
  label: "Demo fixture",
  summary: "Two records",
  gaps: [],
  steps: (o) => [
    { key: "a", op: "record.create", input: { on: o.anchor, kind: setup("kind") } },
    { key: "b", op: "record.create", input: { after: ref("a"), place: setup("place") } },
  ],
};

describe("demo datasets", () => {
  it("name the setup keys their steps use, each once, by product", () => {
    expect(
      setupKeys(dataset.steps({ anchor: "2026-12-01", timeZone: "UTC", currency: "AUD", seed: 1 })),
    ).toEqual(["kind", "place"]);
    expect(demoSetupKeys({ fixture: dataset })).toEqual({ fixture: ["kind", "place"] });
    expect(demoSetupKeys({})).toEqual({});
  });
});
