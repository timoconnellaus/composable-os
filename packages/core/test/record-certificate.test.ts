// Stage 175 (ADR 2351): a certificate is read from its record each time, on a fixture awards pack:
// the name is the Person's today, there is none while the business gives none or once it is taken
// back, and a parent's stops opening when their link ends. Who else may not open one is in the
// isolation suite (GRADE).
import { type ExtensionManifest, validateManifest } from "@composable-os/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, type CustomerPrincipal, invoke } from "../src/index.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, refusal, unique } from "./helpers.ts";

const awards = (id: string): ExtensionManifest => {
  const choice = (...values: string[]) => ({
    type: "select",
    label: "Choice",
    options: values.map((value) => ({ value, label: value })),
  });
  return manifest(id, {
    objects: {
      set: {
        label: "Set",
        plural: "Sets",
        titleField: "name",
        fields: { name: { type: "text", label: "Name" }, gives: choice("yes", "no") },
      },
      level: {
        label: "Level",
        plural: "Levels",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name" },
          color: { type: "text", label: "Colour" },
        },
      },
      award: {
        label: "Award",
        plural: "Awards",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name" },
          person: { type: "relation", label: "Person", to: "person" },
          set: { type: "relation", label: "Set", to: `${id}.set` },
          level: { type: "relation", label: "Level", to: `${id}.level` },
          on: { type: "date", label: "On" },
          by: { type: "text", label: "By" },
          how: choice("passed", "elsewhere"),
          state: choice("given", "undone"),
        },
        states: {
          field: "state",
          initial: "given",
          moves: [{ from: "given", to: "undone", by: ["staff"], final: true }],
        },
        customer: { field: "person", read: ["name", "person", "on"], write: [], guardians: {} },
        certificate: {
          what: "name",
          on: "on",
          by: "by",
          colour: "level.color",
          states: ["given"],
          when: { path: "set.gives", in: ["yes"] },
          says: { field: "how", words: { passed: "has passed the grading for" } },
        },
      },
    },
  } as never);
};

const id = extId("aw");
const AWARD = `${id}.award`;
let admin: ActingUser;
let set: string;
let level: string;
const run = (name: string, input: unknown) =>
  invoke(name as never, input as never, context(admin)) as Promise<{ id: string }>;
const make = async (object: string, values: Record<string, unknown>) =>
  (await run("record.create", { object, values })).id;

beforeAll(async () => {
  admin = await createUser("admin");
  await reconcile(awards(id));
  set = await make(`${id}.set`, { name: "Juniors", gives: "yes" });
  level = await make(`${id}.level`, { name: "Orange belt", color: "#ff8a3d" });
}, 60_000);

const child = () => run("person.create", { givenName: "Leo", familyName: "Nair" });
const award = (person: string, over: Record<string, unknown> = {}) =>
  make(AWARD, {
    name: "Orange belt",
    person,
    set,
    level,
    on: "2027-02-20",
    by: "Rosa Delgado",
    how: "passed",
    ...over,
  });
interface Open {
  certificate: Record<string, string | null>;
}
const open = (recordId: string, ctx: object = context(admin)) =>
  invoke(
    "record.certificate",
    { object: AWARD, id: recordId } as never,
    ctx as never,
  ) as unknown as Promise<Open>;

async function parentOf(dependantId: string) {
  const { id: personId } = await run("person.create", { givenName: "Priya", familyName: "Nair" });
  const customerId = `cus_${unique("c")}`;
  await rawSql.run(
    `INSERT INTO core_customer (id, person_id, email, email_verified, created_at, updated_at)
     VALUES (?, ?, ?, true, ?, ?)`,
    customerId,
    personId,
    `${unique("m")}@customers.example`,
    "2026-03-05T00:00:00.000Z",
    "2026-03-05T00:00:00.000Z",
  );
  const link = await run("person.link.add", { guardianId: personId, dependantId });
  const principal: CustomerPrincipal = { kind: "customer", customerId, personId };
  return { link: link.id, ctx: { principal, db, origin: { surface: "client" } } };
}

describe("a certificate", () => {
  it("says what the record says, with the name as it is today", async () => {
    const leo = await child();
    const theirs = await award(leo.id);
    expect((await open(theirs)).certificate).toMatchObject({
      name: "Leo Nair",
      says: "has passed the grading for",
      what: "Orange belt",
      by: "Rosa Delgado",
      colour: "#ff8a3d",
      on: expect.stringContaining("2027"),
    });
    await run("person.update", { id: leo.id, familyName: "Nair-Lowe" });
    expect((await open(theirs)).certificate.name).toBe("Leo Nair-Lowe");
  });

  it("there is none where the business gives none, for a way with no words, or once taken back", async () => {
    const leo = await child();
    const shut = async (recordId: string) =>
      expect((await refusal(open(recordId))).code).toBe("not_found");
    await shut(await award(leo.id, { how: "elsewhere" }));
    await shut(
      await award(leo.id, { set: await make(`${id}.set`, { name: "Adults", gives: "no" }) }),
    );
    const back = await award(leo.id);
    await open(back);
    await run("record.update", { object: AWARD, id: back, values: { state: "undone" } });
    await shut(back);
    const nothing = invoke(
      "record.certificate",
      { object: `${id}.level`, id: level } as never,
      context(admin),
    );
    expect((await refusal(nothing)).code).toBe("not_found");
  });

  it("stops opening for a parent whose link ended", async () => {
    const leo = await child();
    const theirs = await award(leo.id);
    const parent = await parentOf(leo.id);
    expect((await open(theirs, parent.ctx)).certificate.name).toBe("Leo Nair");
    await run("person.link.end", { id: parent.link });
    expect((await refusal(open(theirs, parent.ctx))).code).toBe("not_found");
  });
});

describe("the declaration", () => {
  it("passes the contract, and its mistakes are named", () => {
    expect(validateManifest(awards("okaward")).issues).toEqual([]);
    const broken = awards("badaward");
    const object = broken.objects.award as unknown as Record<string, unknown>;
    object.certificate = {
      what: "on",
      on: "name",
      by: "person",
      colour: "level.nothing",
      states: ["nowhere"],
      when: { path: "set.name", in: ["yes"] },
      says: { field: "how", words: { danced: "has danced" } },
    };
    delete object.customer;
    const paths = validateManifest(broken).issues.map((issue) => issue.path);
    for (const key of ["", ".what", ".on", ".by", ".colour", ".states", ".when", ".says"]) {
      expect(paths).toContain(`objects.award.certificate${key}`);
    }
  });
});
