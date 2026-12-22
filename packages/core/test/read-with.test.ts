// `readWith` in the host (ADR 0402, amended 2026-12-22, issue #909): a field one extension adds to
// another's object joins that object's signedIn or customerVia read, of exactly the records that
// declaration opens, and nothing else. A signedIn with no fields of its own opens a record's
// identity and the fields that join it. A runtime extension cannot declare it. The manifest's
// rules are in packages/sdk/test/read-with.test.ts.
import { beforeAll, describe, expect, it } from "vitest";
import { checkManifest } from "../src/extensions/install.ts";
import { type ActingUser, type CustomerPrincipal, getObject, invoke } from "../src/index.ts";
import { call, outside } from "./customer-fixtures.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, unique } from "./helpers.ts";

let admin: ActingUser;
const BASE = extId("club");
const ADDS = extId("adds");
const KLASS = `${BASE}.klass`;
const LINE = `${BASE}.line`;
const PASS = `${BASE}.pass`;
const PLAN = `${BASE}.plan`;

const adds = manifest(ADDS, {
  fields: {
    [KLASS]: {
      shared: { type: "text", label: "Shared", readWith: ["signedIn"] },
      viaPass: { type: "text", label: "Via pass", readWith: ["customerVia"] },
      hidden: { type: "text", label: "Hidden" },
    },
    [LINE]: { number: { type: "number", label: "Number", readWith: ["signedIn"] } },
  },
} as never);

async function create(object: string, values: Record<string, unknown>) {
  return (await invoke("record.create", { object, values }, context(admin))).id;
}

async function member(label: string): Promise<CustomerPrincipal> {
  const person = await invoke(
    "person.create",
    { givenName: label, familyName: unique("Member") },
    context(admin),
  );
  return { kind: "customer", customerId: `cus_${unique(label)}`, personId: person.id };
}

const read = async (object: string, id: string, who: CustomerPrincipal) => {
  const outcome = await call("fixture.myGet", { object, id }, outside(who));
  return outcome.ok ? (outcome.value as { values: Record<string, unknown> }).values : outcome;
};

let a: CustomerPrincipal;
let mine: string;
let other: string;
let line: string;

beforeAll(async () => {
  admin = await createUser("admin");
  await reconcile(
    manifest(BASE, {
      objects: {
        klass: {
          label: "Class",
          plural: "Classes",
          titleField: "name",
          fields: {
            name: { type: "text", label: "Name", required: true },
            room: { type: "text", label: "Room" },
          },
          signedIn: { read: ["name"] },
          customerVia: { from: PASS, field: "klass", read: ["name", "room"] },
        },
        line: {
          label: "Line",
          plural: "Lines",
          titleField: "name",
          fields: { name: { type: "text", label: "Name", required: true } },
          // Its identity alone: the fields added to it that join it.
          signedIn: { read: [] },
        },
        // A customer's own records, shared with every signed-in customer.
        plan: {
          label: "Plan",
          plural: "Plans",
          titleField: "name",
          fields: {
            name: { type: "text", label: "Name", required: true },
            holder: { type: "relation", label: "Holder", to: "person" },
          },
          customer: { field: "holder", read: ["name"], write: [] },
          signedIn: { read: ["name"] },
        },
        pass: {
          label: "Pass",
          plural: "Passes",
          titleField: "code",
          fields: {
            code: { type: "text", label: "Code", required: true },
            holder: { type: "relation", label: "Holder", to: "person" },
            klass: { type: "relation", label: "Class", to: KLASS },
          },
          customer: { field: "holder", read: ["code", "klass"], write: [] },
        },
      },
    } as never),
  );
  await reconcile(adds);
  a = await member("A");
  const values = (n: number) => ({
    [`${ADDS}.shared`]: `shared-${n}`,
    [`${ADDS}.viaPass`]: `via-${n}`,
    [`${ADDS}.hidden`]: `Secret-${n}`,
  });
  mine = await create(KLASS, { name: "Handstands", room: "Room A", ...values(1) });
  other = await create(KLASS, { name: "Mobility", room: "Room B", ...values(2) });
  line = await create(LINE, { name: "Line-name-secret", [`${ADDS}.number`]: 2 });
  await create(PASS, { code: unique("pass"), holder: a.personId, klass: mine });
});

describe("readWith joins the object's own declaration", () => {
  it("is in the declarations' reads in the registry", () => {
    expect(getObject(KLASS)?.signedIn?.read).toEqual(["name", `${ADDS}.shared`]);
    expect(getObject(KLASS)?.customerVia?.read).toEqual(["name", "room", `${ADDS}.viaPass`]);
    expect(getObject(LINE)?.signedIn?.read).toEqual([`${ADDS}.number`]);
  });

  it("a member reads each added field of the records its declaration opens, and no other", async () => {
    expect(await read(KLASS, mine, a)).toMatchObject({
      name: "Handstands",
      room: "Room A",
      [`${ADDS}.shared`]: "shared-1",
      [`${ADDS}.viaPass`]: "via-1",
    });
    const theirs = (await read(KLASS, other, a)) as Record<string, unknown>;
    expect(theirs).toMatchObject({ name: "Mobility", [`${ADDS}.shared`]: "shared-2" });
    expect(theirs.room ?? null).toBeNull();
    expect(theirs[`${ADDS}.viaPass`] ?? null).toBeNull();
    expect(JSON.stringify([await read(KLASS, mine, a), theirs])).not.toContain("Secret-");
  });

  it("a signedIn with no fields of its own opens the identity and the joined field alone", async () => {
    const values = (await read(LINE, line, a)) as Record<string, unknown>;
    expect(values[`${ADDS}.number`]).toBe(2);
    expect(JSON.stringify(values)).not.toContain("Line-name-secret");
  });

  it("is refused at install when the object does not declare it, or has a customer of its own", async () => {
    const wrong = manifest(extId("wrong"), {
      fields: {
        [PASS]: { note: { type: "text", label: "Note", readWith: ["signedIn"] } },
        [PLAN]: { note: { type: "text", label: "Note", readWith: ["signedIn"] } },
      },
    } as never);
    const { issues } = await checkManifest(db.query, wrong.id, wrong, new Date().toISOString(), {
      source: "shipped",
    });
    const found = issues
      .filter((i) => i.path.endsWith(".readWith"))
      .map((i) => [i.path, i.message]);
    expect(found).toEqual([
      [
        `fields.${PASS}.note.readWith`,
        `${PASS} declares no signedIn: nothing reads this field with it`,
      ],
      [
        `fields.${PLAN}.note.readWith`,
        `${PLAN} declares a customer, whose customer.read cannot list a field another extension adds: read it with customerVia, or not at all`,
      ],
    ]);
    // The one installed above holds up.
    const ok = await checkManifest(db.query, ADDS, adds, new Date().toISOString(), {
      source: "shipped",
    });
    expect(ok.issues.filter((i) => i.path.endsWith(".readWith"))).toEqual([]);
  });

  it("a runtime extension cannot declare it", async () => {
    const { issues } = await checkManifest(db.query, ADDS, adds, new Date().toISOString(), {
      source: "runtime",
    });
    expect(issues).toContainEqual(
      expect.objectContaining({
        code: "outside_audience",
        path: `fields.${KLASS}.shared.readWith`,
      }),
    );
  });
});
