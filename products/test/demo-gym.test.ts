// The demo gym's dataset as data: the same steps for the same anchor and seed, unique keys, every
// ref naming an earlier step, dates relative to the anchor, and no set-up record of its own.

import { DEMO_SEED, demoSetupKeys, isFind, isRef } from "@composable-os/demo-data";
import { describe, expect, it } from "vitest";
import { DEMO_DATASETS, demoDataset } from "../src/built.ts";

const options = {
  anchor: "2026-12-01",
  timeZone: "Australia/Sydney",
  currency: "AUD",
  seed: DEMO_SEED,
};
const gym = demoDataset("gym");

function refsIn(value: unknown, out: string[] = []): string[] {
  if (isRef(value)) out.push(value.$ref);
  else if (isFind(value)) refsIn(value.$find.where, out);
  else if (Array.isArray(value)) for (const v of value) refsIn(v, out);
  else if (value && typeof value === "object") for (const v of Object.values(value)) refsIn(v, out);
  return out;
}

describe("the demo gym", () => {
  it("is the same for the same anchor and seed, and moves with the anchor", () => {
    if (!gym) throw new Error("gym is a dataset");
    expect(JSON.stringify(gym.steps(options))).toBe(JSON.stringify(gym.steps(options)));
    const later = gym.steps({ ...options, anchor: "2026-12-08" });
    expect(JSON.stringify(later)).not.toBe(JSON.stringify(gym.steps(options)));
    expect(later.length).toBeGreaterThan(500);
  });

  it("keys every step once and names only what an earlier step made", () => {
    if (!gym) throw new Error("gym is a dataset");
    const steps = gym.steps(options);
    const made = new Set<string>();
    const seen = new Set<string>();
    for (const step of steps) {
      expect(seen.has(step.key), step.key).toBe(false);
      seen.add(step.key);
      for (const key of refsIn(step.input))
        expect(made.has(key), `${step.key} names ${key}`).toBe(true);
      if (step.op === "record.import") {
        for (const r of (step.input as { records: { key: string }[] }).records) made.add(r.key);
      } else if (step.op === "demo.records") {
        for (const r of (step.input as { create?: { key: string }[] }).create ?? [])
          made.add(r.key);
      } else if (step.makes) made.add(step.key);
      // A class the host made is found and kept under its own key.
      for (const v of JSON.stringify(step.input).matchAll(/"key":"(class:[^"]+)"/g))
        made.add(v[1] as string);
    }
  });

  it("runs on top of the gym's setup: names its set-up records and makes none (stage 91)", () => {
    if (!gym) throw new Error("gym is a dataset");
    expect(demoSetupKeys(DEMO_DATASETS).gym).toEqual([
      "knowledge:section:safety",
      "knowledge:section:desk",
      "knowledge:helptopic:bookings",
      "knowledge:helptopic:memberships",
      "content:category:news",
    ]);
    // The objects whose records are the gym's setup (products/gym/setup.ts) are made by no step.
    const objects = gym
      .steps(options)
      .filter((s) => s.op === "record.import" || s.op === "record.create")
      .map((s) => (s.input as { object: string }).object);
    for (const setUp of ["knowledge.section", "knowledge.helptopic", "content.category"]) {
      expect(objects).not.toContain(setUp);
    }
  });

  it("uses only fictional addresses", () => {
    if (!gym) throw new Error("gym is a dataset");
    const emails = JSON.stringify(gym.steps(options)).match(/[\w.+-]+@[\w.-]+/g) ?? [];
    expect(emails.length).toBeGreaterThan(100);
    for (const e of emails) expect(e.endsWith("@example.com"), e).toBe(true);
  });
});
