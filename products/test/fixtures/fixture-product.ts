// A fixture product with setup (stage 91): the CRM with Jobs, whose setup uses every kind of
// entry and reference. No shipped product has setup yet, so the check's tests (and step 2's
// install-time run) use this one. It passes `checkProduct`; `fixtureReleased()` is its record.
import { crm } from "../../crm/product.ts";
import {
  defineProduct,
  type Product,
  type ReleasedProduct,
  type SetupEntry,
  setupEntryHash,
  setupKind,
} from "../../src/index.ts";

export const fixtureSetup = [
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
  { key: "core:assistant", settings: { pack: "core", values: { assistantName: "Sam" } } },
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

const places = crm.menu.places;
const at = places.findIndex((p) => p.key === "sales") + 1;
const menuKeys = (keys: readonly string[]) =>
  keys.flatMap((key) => (key === "sales" ? ["sales", "jobs"] : [key]));

export const fixtureProduct: Product = defineProduct({
  id: "fixture",
  label: "Fixture",
  packs: [...crm.packs, "jobs"],
  menu: {
    ...crm.menu,
    places: [
      ...places.slice(0, at),
      {
        key: "jobs",
        label: "Jobs",
        icon: "hammer",
        holds: [{ list: "jobs.job" }, { list: "jobs.visit" }, { list: "jobs.site" }],
      },
      ...places.slice(at),
    ],
    menus: Object.fromEntries(
      Object.entries(crm.menu.menus).map(([role, keys]) => [role, menuKeys(keys)]),
    ),
    settings: {
      ...crm.menu.settings,
      jobs: {
        packs: ["jobs"],
        lists: ["jobs.pipeline", "jobs.stage", "jobs.visittype", "jobs.rate"],
      },
    },
    recordTabs: Object.fromEntries(
      Object.entries(crm.menu.recordTabs ?? {}).map(([object, tabs]) => [
        object,
        object === "person" || object === "organisation"
          ? [...tabs, { key: "jobs", label: "Jobs" }]
          : tabs,
      ]),
    ),
  },
  setup: fixtureSetup,
});

/** The fixture's record in `released.json` terms, as if every entry had shipped. */
export function fixtureReleased(): ReleasedProduct {
  return {
    packs: fixtureProduct.packs,
    setup: Object.fromEntries(
      fixtureSetup.map((entry) => [
        entry.key,
        { kind: setupKind(entry), hash: setupEntryHash(entry) },
      ]),
    ),
  };
}
