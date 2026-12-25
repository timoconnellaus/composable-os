// Stage 91 step 1 (ADR 1160, Part B and J): a product's setup is checked against what the release's
// packs and core really offer, and `checkHistory` holds it to what releases shipped.
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { PRODUCTS } from "../src/built.ts";
import {
  type Catalog,
  CORE_SETTINGS_NOT_SETUP,
  CORE_SETUP_SETTINGS,
  checkHistory,
  checkProduct,
  type Product,
  productSetupHash,
  type Released,
  type SetupEntry,
  setupEntryHash,
  setupKind,
  setupPacks,
  setupReferences,
  setupRefusal,
} from "../src/index.ts";
import { carriedCatalog, carriedOperations } from "./carried.ts";

const gym = PRODUCTS.gym as Product;
const crm = PRODUCTS.crm as Product;
/** The fixture product (products/fixture): its setup uses every kind of entry and reference. */
const fixtureProduct = PRODUCTS.fixture as Product;
const fixtureSetup: readonly SetupEntry[] = fixtureProduct.setup ?? [];
const firstEntry = fixtureSetup[0] as SetupEntry;

let catalog: Catalog;
// Loading every pack and core's registry takes seconds; more on a busy CI runner.
beforeAll(async () => {
  // The fixture's demo is not this file's subject (products.test.ts holds the demo's check): it is
  // taken as having one that names no set-up record.
  const carried = await carriedCatalog();
  catalog = {
    ...carried,
    demos: { ...carried.demos, [fixtureProduct.id]: [] },
    scenarios: { ...carried.scenarios, [fixtureProduct.id]: ["fixture.test.ts"] },
  };
}, 60_000);

/** The fixture with `setup` in place of its own. */
const withSetup = (setup: readonly SetupEntry[]): Product => ({
  ...structuredClone(fixtureProduct),
  setup,
});
const messages = (product: Product) =>
  checkProduct(product, catalog).map((i) => `${i.path}: ${i.message}`);
const setupMessages = (setup: readonly SetupEntry[]) => messages(withSetup(setup));

/** The fixture's first entries (a pipeline), then `entry`. */
const afterPipeline = (...entries: SetupEntry[]): SetupEntry[] => [firstEntry, ...entries];

describe("setup in the product (stage 91 step 1)", () => {
  it("lets gym and crm pass (the gym with its set-up records), and the fixture with every kind of entry", () => {
    // The gym's records, the upgrade that carries an item's place into its Location, and a new
    // gym's booking rules.
    expect(new Set((gym as Product).setup?.map(setupKind))).toEqual(
      new Set(["record", "call", "settings"]),
    );
    expect((crm as Product).setup ?? []).toEqual([]);
    expect(messages(gym)).toEqual([]);
    expect(messages(crm)).toEqual([]);
    expect(messages(fixtureProduct)).toEqual([]);
    expect(new Set(fixtureSetup.map(setupKind))).toEqual(new Set(["record", "settings", "call"]));
  });

  it("refuses a repeated key, a malformed key and an entry of no or two kinds", () => {
    const got = setupMessages([
      firstEntry,
      firstEntry,
      { key: "Bad Key", settings: { pack: "core", values: { timezone: "Australia/Sydney" } } },
      { key: "nothing" } as unknown as SetupEntry,
      {
        key: "both",
        settings: { pack: "core", values: { timezone: "UTC" } },
        call: { op: "fieldOptions.add", input: {} },
      } as unknown as SetupEntry,
    ]);
    expect(got).toEqual([
      'setup.pipeline:small: the key "pipeline:small" is used twice',
      'setup.Bad Key: "Bad Key" is not a setup key (lowercase words, digits and : . - _)',
      "setup.nothing: an entry is exactly one of record, settings or call (has none)",
      "setup.both: an entry is exactly one of record, settings or call (has settings, call)",
    ]);
  });

  it("refuses a reference to a later entry, to itself, to a settings entry or to nothing", () => {
    const stage = (key: string, pipeline: unknown): SetupEntry => ({
      key,
      record: {
        object: "jobs.stage",
        values: { name: "Booked", pipeline, position: 1, type: "open" },
      },
    });
    expect(
      setupMessages([
        stage("stage:early", { $ref: "pipeline:small" }),
        firstEntry,
        stage("stage:self", { $ref: "stage:self" }),
        { key: "core:tz", settings: { pack: "core", values: { timezone: "UTC" } } },
        stage("stage:settings", { $ref: "core:tz" }),
        stage("stage:nowhere", { $ref: "pipeline:none" }),
      ]),
    ).toEqual([
      'setup.stage:early: $ref "pipeline:small" names a later entry: an entry refers only to earlier ones',
      'setup.stage:self: $ref "stage:self" names the entry itself',
      'setup.stage:settings: $ref "core:tz" names a settings entry, which makes no record',
      'setup.stage:nowhere: $ref "pipeline:none" names no entry of the setup',
    ]);
  });

  it("refuses a record of an object, field or seed that does not exist", () => {
    expect(
      setupMessages(
        afterPipeline(
          { key: "a", record: { object: "jobs.quote", values: { name: "x" } } },
          { key: "b", record: { object: "deals.pipeline", values: { colour: "red", name: "x" } } },
          { key: "c", record: { object: "ticketing.event", values: { name: "x" } } },
          {
            key: "d",
            record: { object: "jobs.pipeline", seed: "law", values: { name: "Matters" } },
          },
          { key: "e", record: { object: "person", values: { name: "x" } } },
        ),
      ),
    ).toEqual([
      'setup.a: pack jobs has no object "quote"',
      'setup.b: deals.pipeline has no field "colour" (values)',
      "setup.c: names pack ticketing, which the product does not list",
      'setup.d: jobs.pipeline seeds no record "law"',
      'setup.e: "person" is not a pack\'s object (<pack>.<object>)',
    ]);
  });

  it("refuses a computed field, a value not among a fixed select's options and a missing required field", () => {
    expect(
      setupMessages(
        afterPipeline(
          {
            key: "stage:bad",
            record: {
              object: "jobs.stage",
              values: { name: "Odd", pipeline: { $ref: "pipeline:small" }, type: "maybe" },
            },
          },
          {
            key: "job:closed",
            record: { object: "jobs.job", values: { title: "x", closedAt: "2026-01-01" } },
          },
        ),
      ),
    ).toEqual([
      'setup.stage:bad: field type: "maybe" is not one of its options (open, won, lost)',
      "setup.stage:bad: a new jobs.stage needs field position",
      "setup.job:closed: field closedAt of jobs.job is not written by setup (computed or kept by the pack)",
    ]);
  });

  it("refuses a reference in a field that holds no record, or to a record of another object", () => {
    expect(
      setupMessages(
        afterPipeline(
          {
            key: "pipeline:odd",
            record: {
              object: "jobs.pipeline",
              values: { name: "Odd", description: { $ref: "pipeline:small" } },
            },
          },
          {
            key: "stage:odd",
            record: {
              object: "jobs.stage",
              values: {
                name: "Odd",
                pipeline: { $seed: "deals.stage.nbLead" },
                position: 1,
                type: "open",
              },
            },
          },
        ),
      ),
    ).toEqual([
      "setup.pipeline:odd: field description is not a relation: it holds no record's id",
      "setup.stage:odd: field pipeline holds a jobs.pipeline, not a deals.stage",
    ]);
  });

  it("refuses a $seed that names no seed record of a listed pack", () => {
    const stage = (key: string, seed: string): SetupEntry => ({
      key,
      record: {
        object: "jobs.stage",
        values: { name: "x", pipeline: { $seed: seed }, position: 1, type: "open" },
      },
    });
    expect(
      setupMessages([
        stage("s1", "jobs.pipeline.law"),
        stage("s2", "ticketing.tickettype.general"),
        stage("s3", "jobs.pipeline"),
      ]),
    ).toEqual([
      'setup.s1: $seed "jobs.pipeline.law": jobs.pipeline seeds no record "law"',
      'setup.s2: $seed "ticketing.tickettype.general" is of pack ticketing, which the product does not list',
      'setup.s3: $seed "jobs.pipeline" is not <pack>.<object>.<seedKey>',
    ]);
  });

  it("refuses an upgrade record that makes a record without find, and a seed entry with find", () => {
    expect(
      setupMessages(
        afterPipeline(
          {
            key: "stage:new",
            upgrade: true,
            record: {
              object: "jobs.stage",
              values: {
                name: "New",
                pipeline: { $ref: "pipeline:small" },
                position: 3,
                type: "open",
              },
            },
          },
          {
            key: "rename",
            record: {
              object: "jobs.pipeline",
              seed: "trades",
              values: { name: "Trade work" },
              find: { name: "Trades" },
            },
          },
        ),
      ),
    ).toEqual([
      "setup.stage:new: an upgrade entry that makes a record says how to find one the business already has (find), so it applies to a business that edited its setup",
      "setup.rename: an entry that updates a seed record finds nothing: leave out find",
    ]);
  });

  it("refuses a setting that does not exist, of the wrong type, of an unlisted pack, or core's that are the business's own", () => {
    expect(
      setupMessages([
        { key: "s1", settings: { pack: "jobs", values: { colour: "red" } } },
        { key: "s2", settings: { pack: "jobs", values: { defaultPipeline: 3 } } },
        { key: "s3", settings: { pack: "ticketing", values: { x: 1 } } },
        { key: "s4", settings: { pack: "lifecycle", values: { x: 1 } } },
        { key: "s5", settings: { pack: "core", values: { orgName: "Acme", locale: "en" } } },
        { key: "s6", settings: { pack: "jobs", values: {} } },
      ]),
    ).toEqual([
      'setup.s1: pack jobs has no setting "colour"',
      "setup.s2: setting defaultPipeline is a text setting",
      "setup.s3: names pack ticketing, which the product does not list",
      "setup.s4: pack lifecycle has no settings",
      "setup.s5: core setting orgName is the business's own, never a product's",
      'setup.s5: core has no setting "locale" (assistantName, baseCurrency, country, timezone)',
      "setup.s6: a settings entry sets at least one value",
    ]);
  });

  it("refuses a call of an operation that does not exist, sends, or is never allowed", () => {
    const call = (key: string, op: string): SetupEntry => ({ key, call: { op, input: {} } });
    expect(
      setupMessages([
        call("c1", "pipeline.create"),
        call("c2", "order.refund"),
        call("c3", "notification.send"),
        call("c4", "user.invite"),
        call("c5", "approval.updateSettings"),
        call("c6", "extension.install"),
        call("c7", "automation.enable"),
        call("c8", "subscription.pause"),
        call("c9", "person.list"),
        call("c10", "person.delete"),
        call("c11", "record.create"),
        call("c12", "extensionSettings.update"),
        call("c13", "x.ticketing.checkIn"),
        call("c14", "x.jobs.noSuchTool"),
        call("c15", "x.jobs.jobSummary"),
        call("c16", "agreement.copy.send"),
      ]),
    ).toEqual([
      'setup.c1: no operation "pipeline.create" exists',
      "setup.c2: setup never calls order.refund (billing)",
      "setup.c3: setup never calls notification.send (sending)",
      "setup.c4: setup never calls user.invite (identity)",
      "setup.c5: setup never calls approval.updateSettings (approval policy)",
      "setup.c6: setup never calls extension.install (extension authoring)",
      "setup.c7: setup never calls automation.enable (a starter)",
      "setup.c8: setup never calls subscription.pause (billing)",
      "setup.c9: person.list is a read: setup only makes and sets things",
      "setup.c10: person.delete removes or ends something: setup only makes and sets things",
      "setup.c11: record.create is written as a record entry, so a later release can tell an untouched copy",
      "setup.c12: extensionSettings.update is written as a settings entry, so a later release can tell an untouched copy",
      "setup.c13: calls x.ticketing.checkIn, a tool of pack ticketing, which the product does not list",
      'setup.c14: no operation "x.jobs.noSuchTool" exists',
      "setup.c15: x.jobs.jobSummary is a read: setup only makes and sets things",
      "setup.c16: setup never calls agreement.copy.send (sending)",
    ]);
  });

  it("refuses every outbound operation in the release's registry", async () => {
    const outbound = (await carriedOperations()).filter((op) => op.risk === "outbound");
    expect(outbound.length).toBeGreaterThan(0);
    for (const op of outbound) {
      expect(setupRefusal(op.name, { risk: op.risk }), op.name).not.toBeNull();
    }
  });

  it("names only operations core's registry has", async () => {
    const { SETUP_KIND_OPERATIONS, SETUP_NEVER_OPERATIONS } = await import("../src/index.ts");
    for (const name of [
      ...Object.keys(SETUP_KIND_OPERATIONS),
      ...Object.keys(SETUP_NEVER_OPERATIONS),
    ]) {
      expect(catalog.operations, name).toHaveProperty([name]);
    }
  });

  it("keeps core's setup settings to what settings.update takes", async () => {
    const ops = await carriedOperations();
    const update = ops.find((op) => op.name === "settings.update") as unknown as {
      input: { shape: Record<string, unknown> };
    };
    expect(Object.keys(update.input.shape).sort()).toEqual(
      [...CORE_SETUP_SETTINGS, ...CORE_SETTINGS_NOT_SETUP].sort(),
    );
  });

  it("finds every reference in a value", () => {
    expect(
      setupReferences({ a: { $ref: "x" }, b: [{ $seed: "p.o.k" }, { c: { $ref: "y" } }] }),
    ).toEqual({ refs: ["x", "y"], seeds: ["p.o.k"] });
  });

  it("hashes what an entry does, not its key, upgrade or key order", () => {
    const a: SetupEntry = { key: "a", settings: { pack: "jobs", values: { x: 1, y: 2 } } };
    const b: SetupEntry = {
      key: "b",
      upgrade: true,
      settings: { values: { y: 2, x: 1 }, pack: "jobs" },
    };
    expect(setupEntryHash(a)).toBe(setupEntryHash(b));
    expect(setupEntryHash(a)).toMatch(/^[0-9a-z]{16}$/);
    expect(setupEntryHash(a)).not.toBe(
      setupEntryHash({ key: "a", settings: { pack: "jobs", values: { x: 1, y: 3 } } }),
    );
    expect(setupEntryHash({ key: "a", call: { op: "x", input: {} } })).not.toBe(
      setupEntryHash({ key: "a", record: { object: "x", values: {} } } as SetupEntry),
    );
  });
});

describe("setup in released.json (stage 91 step 1)", () => {
  const released = JSON.parse(
    readFileSync(new URL("../released.json", import.meta.url), "utf8"),
  ) as Released;
  const history = (product: Product, record: Released) =>
    checkHistory(product, record).map((i) => `${i.path}: ${i.message}`);
  const record = (): Released => ({
    fixture: structuredClone(released.fixture) as Released[string],
  });

  it("holds each product's packs and setup hashes", () => {
    for (const id of Object.keys(released)) {
      expect(Object.keys(released[id] ?? {}).sort()).toEqual(["features", "packs", "setup"]);
    }
    expect(history(fixtureProduct, record())).toEqual([]);
  });

  it("refuses a setup key the record does not have yet, saying what to add", () => {
    const r = record();
    const setup = { ...r.fixture?.setup };
    delete setup["core:assistant"];
    const entry = fixtureSetup.find((e) => e.key === "core:assistant") as SetupEntry;
    const packs = [...fixtureProduct.packs, ...(fixtureProduct.retired ?? [])];
    expect(history(fixtureProduct, { fixture: { packs, setup } })).toEqual([
      `setup.core:assistant: setup key core:assistant is not in products/released.json under fixture.setup: add "core:assistant": { "kind": "settings", "hash": "${setupEntryHash(entry)}" }`,
    ]);
  });

  it("refuses a released call whose input changed, and lets a record or settings change with its hash", () => {
    const p = withSetup(
      fixtureSetup.map((e): SetupEntry => {
        if (e.key === "leads:source:site-board") {
          return {
            key: e.key,
            call: {
              op: "fieldOptions.add",
              input: { object: "leads.lead", field: "source", label: "Sign" },
            },
          };
        }
        if (e.key === "core:assistant") {
          return { key: e.key, settings: { pack: "core", values: { assistantName: "Alex" } } };
        }
        return e;
      }),
    );
    const got = history(p, record());
    expect(got).toEqual([
      expect.stringMatching(
        /^setup\.core:assistant: setup entry core:assistant changed: set its hash/,
      ),
      "setup.leads:source:site-board: setup call leads:source:site-board changed since it was released: a call never runs again, so give the changed call a new key",
    ]);
    // The settings entry passes once its hash is updated; the call never does.
    const r = record();
    const fixture = r.fixture as {
      packs: readonly string[];
      setup: Record<string, { kind: "settings"; hash: string }>;
    };
    const changed = p.setup?.find((e) => e.key === "core:assistant") as SetupEntry;
    fixture.setup["core:assistant"] = { kind: "settings", hash: setupEntryHash(changed) };
    expect(history(p, r)).toEqual([
      "setup.leads:source:site-board: setup call leads:source:site-board changed since it was released: a call never runs again, so give the changed call a new key",
    ]);
  });

  it("refuses a released key reused for another kind, and keeps a dropped key", () => {
    const p = withSetup(
      fixtureSetup
        .filter((e) => e.key !== "stage:trades:inspection")
        .map(
          (e): SetupEntry =>
            e.key === "core:assistant"
              ? {
                  key: e.key,
                  call: {
                    op: "fieldOptions.add",
                    input: { object: "leads.lead", field: "source", label: "Radio" },
                  },
                }
              : e,
        ),
    );
    expect(history(p, record())).toEqual([
      "setup.core:assistant: setup key core:assistant was released as a settings entry: a key is never reused for another kind, so give this entry a new key",
    ]);
  });
});

describe("productSetupHash (the host's install record, step 2)", () => {
  const base = { id: "fixture", setup: fixtureSetup };
  it("is the same for the same setup, and changes with the product, an entry, its key or upgrade", () => {
    const hash = productSetupHash(base);
    expect(productSetupHash({ ...base })).toBe(hash);
    expect(productSetupHash({ ...base, id: "other" })).not.toBe(hash);
    expect(productSetupHash({ ...base, setup: fixtureSetup.slice(1) })).not.toBe(hash);
    const first = firstEntry;
    const rest = fixtureSetup.slice(1);
    expect(
      productSetupHash({ ...base, setup: [{ ...first, key: "pipeline:other" }, ...rest] }),
    ).not.toBe(hash);
    expect(productSetupHash({ ...base, setup: [{ ...first, upgrade: true }, ...rest] })).not.toBe(
      hash,
    );
    // A product with no setup still names itself: a client moved to it runs it.
    expect(productSetupHash({ id: "crm" })).not.toBe(productSetupHash({ id: "gym" }));
  });
});

describe("the packs a setup entry needs (setupPacks)", () => {
  it("names its object's, settings', tool's and seeds' packs, and none for core", () => {
    expect(
      setupPacks({
        key: "a",
        record: {
          object: "jobs.stage",
          values: { name: "Booked", pipeline: { $seed: "leads.source.board" } },
        },
      }),
    ).toEqual(["jobs", "leads"]);
    expect(setupPacks({ key: "b", settings: { pack: "jobs", values: {} } })).toEqual(["jobs"]);
    expect(setupPacks({ key: "c", settings: { pack: "core", values: {} } })).toEqual([]);
    expect(setupPacks({ key: "d", call: { op: "x.jobs.setReminder", input: {} } })).toEqual([
      "jobs",
    ]);
    expect(setupPacks({ key: "e", call: { op: "fieldOptions.add", input: {} } })).toEqual([]);
    // A core operation on a pack's object needs that pack: skipped where the client lacks it.
    expect(
      setupPacks({
        key: "f",
        call: { op: "fieldOptions.add", input: { object: "leads.lead", field: "source" } },
      }),
    ).toEqual(["leads"]);
    expect(
      setupPacks({ key: "g", call: { op: "fieldOptions.add", input: { object: "person" } } }),
    ).toEqual([]);
    expect(new Set(gym.setup?.flatMap(setupPacks))).toEqual(
      new Set(["knowledge", "equipment", "bookings", "content", "pipelines"]),
    );
  });
});
