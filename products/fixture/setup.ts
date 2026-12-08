// The fixture product's set-up records (stage 91, ADR 1160; stage 92 Part D): every kind of entry
// and reference a product's setup may hold, so the platform's own tests reach each of them. A
// pipeline of its own with its stages (`$ref`), a pack's seed record renamed, the pack's and
// core's settings, a call for what has no record or setting shape, and an upgrade entry on a
// seeded record (`$seed`) that reaches a running business.
import type { SetupEntry } from "../src/index.ts";

export const setup = [
  // A pipeline of its own, with its stages.
  {
    key: "pipeline:small",
    record: {
      object: "jobs.pipeline",
      values: { name: "Small jobs", position: 3, description: "Work done in a day." },
    },
  },
  {
    key: "stage:small:booked",
    record: {
      object: "jobs.stage",
      values: { name: "Booked", pipeline: { $ref: "pipeline:small" }, position: 1, type: "open" },
    },
  },
  {
    key: "stage:small:done",
    record: {
      object: "jobs.stage",
      values: { name: "Done", pipeline: { $ref: "pipeline:small" }, position: 2, type: "won" },
    },
  },
  // The pack's seed record, renamed.
  {
    key: "jobs:projects-renamed",
    record: { object: "jobs.pipeline", seed: "projects", values: { name: "Fit-outs" } },
  },
  // Settings: the pack's, and core's.
  {
    key: "jobs:settings",
    settings: { pack: "jobs", values: { defaultPipeline: { $ref: "pipeline:small" } } },
  },
  // Core's: the assistant's name, as it is by default, so the dev server and the e2e suite, which
  // run this setup, read the screens they always have.
  { key: "core:assistant", settings: { pack: "core", values: { assistantName: "Assistant" } } },
  // A call for what has no record or setting shape: an option on an editable select.
  {
    key: "leads:source:site-board",
    call: {
      op: "fieldOptions.add",
      input: { object: "leads.lead", field: "source", label: "Site board" },
    },
  },
  // An upgrade: a stage on the pack's seeded pipeline, unless the business has one of that name.
  {
    key: "stage:trades:inspection",
    upgrade: true,
    record: {
      object: "jobs.stage",
      values: {
        name: "Inspection",
        pipeline: { $seed: "jobs.pipeline.trades" },
        position: 14,
        type: "open",
      },
      find: { name: "Inspection", pipeline: { $seed: "jobs.pipeline.trades" } },
    },
  },
] as const satisfies readonly SetupEntry[];
