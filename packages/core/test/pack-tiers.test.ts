// Stage 78 step 4 (ADR 0980, ADR 1130 decision 3): a pack's tier, declared and checked. A general
// pack never requires a domain pack, nor names a domain pack's object outside a part that needs
// it; the install check refuses both, naming the two packs. Every pack the release carries
// declares a tier, and passes the rule beside every other (Courses by its dated exception).
import { TIER_EXCEPTIONS, type TieredPack, tierIssues, toManifest } from "@composable-os/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import { checkManifest } from "../src/extensions/install.ts";
import { extId, manifest } from "./extension-helpers.ts";
import { createUser, db } from "./helpers.ts";
import { releasePackExtensions } from "./release-packs.ts";

const manifests = releasePackExtensions.map((extension) => toManifest(extension));
const releasePacks: TieredPack[] = manifests.map((m) => ({
  id: m.id,
  tier: m.tier,
  objects: Object.keys(m.objects),
}));
const NOW = new Date().toISOString();

const thing = {
  label: "Thing",
  plural: "Things",
  titleField: "name",
  fields: { name: { type: "text", label: "Name", required: true } },
};

describe("the release's packs", () => {
  it("each declares a tier: Programs is domain, every other pack general", () => {
    const tiers = Object.fromEntries(manifests.map((m) => [m.id, m.tier]));
    expect(tiers.programs).toBe("domain");
    for (const [id, tier] of Object.entries(tiers)) {
      if (id !== "programs") expect(tier, id).toBe("general");
    }
  });

  it("each passes the tier rule beside every other", () => {
    for (const m of manifests) expect(tierIssues(m, releasePacks), m.id).toEqual([]);
  });

  it("Courses is the one known breach, by an explicit, dated exception until step 6", () => {
    expect(Object.keys(TIER_EXCEPTIONS)).toEqual(["courses"]);
    expect(TIER_EXCEPTIONS.courses).toMatchObject({
      domain: ["programs"],
      since: "2026-12-03",
      until: "stage 78 step 6",
    });
    // The same manifest under another id breaks the rule: its requires and its Programs objects.
    const courses = manifests.find((m) => m.id === "courses");
    const issues = tierIssues({ ...courses, id: "elsewhere" }, releasePacks);
    expect(issues[0]).toEqual({
      path: "requires.0",
      message:
        "elsewhere is a general pack and may not require programs, a domain pack (ADR 0980): name what it needs of programs in a part that needs it",
    });
    expect(issues.map((i) => i.path)).toContain("permissions.read.1");
    expect(issues.find((i) => i.path === "permissions.read.1")?.message).toBe(
      "elsewhere is a general pack and names programs.program, an object of the domain pack programs, outside a part that needs programs (ADR 0980)",
    );
  });
});

describe("the tier rule (tierIssues)", () => {
  const domain: TieredPack = { id: "dom", tier: "domain", objects: ["thing"] };

  it("checks only a general pack: a domain pack may require one, and one with no tier is not checked", () => {
    const requiring = { id: "x", requires: ["dom"], fields: { "dom.thing": {} } };
    expect(tierIssues({ ...requiring, tier: "domain" }, [domain])).toEqual([]);
    expect(tierIssues(requiring, [domain])).toEqual([]);
    expect(tierIssues({ ...requiring, tier: "general" }, [domain]).map((i) => i.path)).toEqual([
      "requires.0",
      "fields.dom.thing",
    ]);
  });

  it("a general pack may require a general pack and name its objects", () => {
    const other: TieredPack = { id: "gen", tier: "general", objects: ["thing"] };
    expect(
      tierIssues({ id: "x", tier: "general", requires: ["gen"], fields: { "gen.thing": {} } }, [
        other,
      ]),
    ).toEqual([]);
  });

  it("names a domain object inside a part that needs its pack, or an automation only with it", () => {
    const m = {
      id: "x",
      tier: "general",
      parts: { withDom: { needs: ["dom"], fields: { "dom.thing": { note: {} } } } },
      automations: {
        onlyWithDom: { onlyWith: ["dom"], trigger: { object: "dom.thing" } },
        always: { trigger: { object: "dom.thing" } },
      },
      views: { list: { object: "dom.thing" } },
    };
    expect(tierIssues(m, [domain]).map((i) => i.path)).toEqual([
      "automations.always.trigger.object",
    ]);
    // Each object once, at the first place it is named outside a part.
    expect(
      tierIssues({ ...m, automations: {}, parts: { other: { needs: ["gen"], x: "dom.thing" } } }, [
        domain,
      ]).map((i) => i.path),
    ).toEqual(["parts.other.x"]);
  });
});

describe("the install check (ADR 0980)", () => {
  let domainId: string;

  beforeAll(async () => {
    const owner = await createUser("admin");
    domainId = extId("dom");
    await db.query
      .insertInto("core_extensions")
      .values({
        id: domainId,
        source: "shipped",
        status: "active",
        version: "1.0.0",
        commit_oid: "test",
        manifest: JSON.stringify(
          manifest(domainId, { tier: "domain", objects: { thing } } as never),
        ),
        user_id: owner.id,
        installed_at: NOW,
        updated_at: NOW,
      } as never)
      .execute();
  });

  it("refuses a general pack that requires an installed domain pack, naming both", async () => {
    const id = extId("gen");
    const m = manifest(id, { tier: "general", requires: [domainId], objects: { thing } } as never);
    const { issues } = await checkManifest(db.query, id, m, NOW);
    expect(issues).toContainEqual({
      stage: "contract",
      code: "contract",
      path: "requires.0",
      message: `${id} is a general pack and may not require ${domainId}, a domain pack (ADR 0980): name what it needs of ${domainId} in a part that needs it`,
    });
  });

  it("refuses a general pack that names a domain pack's object, naming both", async () => {
    const id = extId("gen");
    const m = manifest(id, {
      tier: "general",
      objects: {
        note: {
          ...thing,
          fields: {
            ...thing.fields,
            about: { type: "relation", label: "About", to: `${domainId}.thing` },
          },
        },
      },
    } as never);
    const { issues } = await checkManifest(db.query, id, m, NOW);
    // The row stands in for an install, so the relation's target is unknown to the schema too.
    const tier = issues.filter((i) => i.message.includes("is a general pack"));
    expect(tier.map((i) => `${i.path}: ${i.message}`)).toEqual([
      `objects.note.fields.about.to: ${id} is a general pack and names ${domainId}.thing, an object of the domain pack ${domainId}, outside a part that needs ${domainId} (ADR 0980)`,
    ]);
  });

  it("lets a domain pack require one, and a pack that declares no tier through", async () => {
    for (const tier of ["domain", undefined]) {
      const id = extId("dom");
      const m = manifest(id, {
        ...(tier ? { tier } : {}),
        requires: [domainId],
        objects: { thing },
      } as never);
      const { issues } = await checkManifest(db.query, id, m, NOW);
      expect(issues, String(tier)).toEqual([]);
    }
  });

  it("reads the packs `cos ext check` installed beside it, as well as the installed ones", async () => {
    const id = extId("gen");
    const m = manifest(id, {
      tier: "general",
      requires: ["besidedom"],
      objects: { thing },
    } as never);
    const { issues } = await checkManifest(db.query, id, m, NOW, {
      installed: ["besidedom"],
      beside: [{ id: "besidedom", tier: "domain", objects: ["thing"] }],
    });
    expect(issues.map((i) => i.path)).toEqual(["requires.0"]);
    // The same pack beside it as general: nothing to refuse.
    const general = await checkManifest(db.query, id, m, NOW, {
      installed: ["besidedom"],
      beside: [{ id: "besidedom", tier: "general", objects: ["thing"] }],
    });
    expect(general.issues).toEqual([]);
  });
});
