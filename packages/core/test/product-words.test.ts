// Stage 78 step 10 (ADR 1400): a product's own words. A pack names what depends on the kind of
// business as a term (`{term:customer}`); what is stored keeps the reference, and what is read
// out (schema.objects, places.mine, the assistant's instructions) is in the words of the product
// the business runs: "member" and "coach" in a gym, the platform's words with no glossary.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { assistantInstructions, productWords } from "../src/assistant/prompt.ts";
import {
  type ActingUser,
  coreRegistry,
  createInvoker,
  currentGlossary,
  type ObjectInfo,
  PRODUCT_VAR,
  parseBespokeProduct,
  setDeployedProduct,
} from "../src/index.ts";
import type { MyPlaces } from "../src/operations/places.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, db } from "./helpers.ts";

const { invoke } = createInvoker(coreRegistry);
const ext = extId("wrd");

let admin: ActingUser;

const visits = () =>
  manifest(ext, {
    objects: {
      visit: {
        label: "{Term:customer} visit",
        plural: "{Term:customer} visits",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name" },
          host: { type: "text", label: "{Term:staffmember}" },
          who: {
            type: "select",
            label: "Open to",
            options: [
              { value: "members", label: "{Term:customers} only" },
              { value: "all", label: "Everyone" },
            ],
          },
        },
        place: { key: "visits" },
      },
    },
  });

const describeVisit = async () => {
  const { objects } = (await invoke(
    "schema.objects",
    { object: `${ext}.visit` },
    context(admin),
  )) as { objects: ObjectInfo[] };
  const object = objects[0] as ObjectInfo;
  const field = (name: string) => object.fields.find((f) => f.name === name);
  return {
    label: object.label,
    plural: object.plural,
    host: field("host")?.label,
    who: (field("who")?.options?.choices as { label: string }[] | undefined)?.map(
      (choice) => choice.label,
    ),
  };
};

const listLabels = async () => {
  const answer = (await invoke("places.mine", {}, context(admin))) as MyPlaces;
  return answer.places.flatMap((p) => p.tabs.flatMap((t) => t.parts)).map((part) => part.label);
};

beforeAll(async () => {
  admin = await createUser("admin");
  const m = visits();
  await reconcile(m);
  // The installed row `places.mine` reads its lists from, as an install writes it.
  const now = new Date().toISOString();
  await db.query
    .insertInto("core_extensions")
    .values({
      id: m.id,
      source: "runtime",
      status: "active",
      version: m.version,
      commit_oid: "test",
      manifest: JSON.stringify(m),
      user_id: admin.id,
      installed_at: now,
      updated_at: now,
    } as never)
    .execute();
});
afterAll(() => {
  setDeployedProduct(null);
});

describe("a pack's labels in the product's words", () => {
  it("keeps the reference in what is stored", async () => {
    const rows = (await rawSql.all(
      "SELECT definition FROM core_extension_objects WHERE name = ?",
      `${ext}.visit`,
    )) as { definition: unknown }[];
    expect(JSON.stringify(rows[0]?.definition)).toContain("{Term:customer} visit");
  });

  it("reads in the platform's words where the product gives none", async () => {
    setDeployedProduct({ [PRODUCT_VAR]: "fixture" });
    expect(currentGlossary().customer).toEqual({ one: "customer", other: "customers" });
    expect(await describeVisit()).toEqual({
      label: "Customer visit",
      plural: "Customer visits",
      host: "Staff member",
      who: ["Customers only", "Everyone"],
    });
    expect(await listLabels()).toContain("Customer visits");
    expect(productWords()).toBeNull();
  });

  it("reads in the gym's words in a gym, with nothing installed again", async () => {
    setDeployedProduct({ [PRODUCT_VAR]: "gym" });
    expect(currentGlossary().staffmember).toEqual({ one: "coach", other: "coaches" });
    expect(await describeVisit()).toEqual({
      label: "Member visit",
      plural: "Member visits",
      host: "Coach",
      who: ["Members only", "Everyone"],
    });
    expect(await listLabels()).toContain("Member visits");
  });

  it("tells the assistant the gym's words, and nothing where there are none", async () => {
    setDeployedProduct({ [PRODUCT_VAR]: "gym" });
    const input = { name: "Ada", user: { name: "Sam", role: "admin" } };
    const told = assistantInstructions(input);
    expect(told).toContain('- "member" (plural "members") for customer (customers).');
    expect(told).toContain('- "coach" (plural "coaches") for staff member (staff members).');
    setDeployedProduct({ [PRODUCT_VAR]: "fixture" });
    expect(assistantInstructions(input)).not.toContain("This business's words");
  });
});

describe("a client's own product (bespoke)", () => {
  const own = (glossary: unknown) => ({
    id: "studio",
    label: "Studio",
    packs: [],
    menu: {
      places: [{ key: "today", label: "Today", icon: "sun", holds: [] }],
      menus: { admin: ["today"] },
    },
    glossary,
  });

  it("keeps its own words for the platform's terms", () => {
    const product = parseBespokeProduct(own({ customer: { one: "client", other: "clients" } }));
    expect(product).toMatchObject({ glossary: { customer: { one: "client", other: "clients" } } });
  });

  it("is refused a word for something that is not a term", () => {
    expect(parseBespokeProduct(own({ coach: { one: "coach", other: "coaches" } }))).toContain(
      'its glossary is refused: "coach" is not a term',
    );
  });
});
