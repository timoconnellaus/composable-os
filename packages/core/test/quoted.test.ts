// `quoted` (stage 104 step 18, ADR 1850): what a customer accepting a quote changes on a record is
// a shipped pack's to declare, or the org's own extension's, never a runtime extension's. What the
// host does with it is proved with the real Jobs pack: apps/runner/test/jobs-quotes.test.ts.
import { describe, expect, it } from "vitest";
import { checkManifest } from "../src/extensions/install.ts";
import { db } from "./helpers.ts";

const ID = "quotedproof";
const manifest = {
  id: ID,
  version: "1.0.0",
  contractVersion: 1,
  objects: {
    job: {
      label: "Job",
      plural: "Jobs",
      titleField: "title",
      fields: {
        title: { type: "text", label: "Title", required: true },
        acceptedAt: { type: "datetime", label: "Accepted at", readOnly: true },
      },
      quoted: { acceptedAt: "acceptedAt" },
    },
  },
};

const issues = async (source: "runtime" | "shipped") =>
  (await checkManifest(db.query, ID, manifest, new Date().toISOString(), { source })).issues;

describe("who may declare quoted", () => {
  it("a runtime extension cannot; a shipped pack can", async () => {
    expect(await issues("runtime")).toContainEqual(
      expect.objectContaining({ code: "outside_audience", path: "objects.job.quoted" }),
    );
    expect(await issues("shipped")).toEqual([]);
  });
});
