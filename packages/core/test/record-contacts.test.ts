// record.contacts' refusals and the visibility seam (ADR 0755 amended, the owner's decision of
// 2026-12-10), on a fixture object with two relations to a Person. Staff read each related
// Person's name and primary phone and nothing else; a Person in the Trash is nobody to reach and
// drops out; an object that does not exist, or a record that does not, is not found; to a
// customer the operation does not exist. A pack role's reach is tested with Jobs' crew
// (apps/runner/test/jobs.test.ts). Against real Postgres.
import { beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, type CustomerPrincipal, invokeByName } from "../src/index.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, refusal, unique } from "./helpers.ts";

let admin: ActingUser;
let OBJECT: string;

const contacts = (object: string, id: string, user = admin) =>
  invokeByName("record.contacts", { object, id }, context(user)) as Promise<{
    contacts: { as: string; name: string | null; phone: string | null; personId: string }[];
  }>;

async function person(givenName: string, phone: string): Promise<string> {
  const made = (await invokeByName(
    "person.create",
    {
      givenName,
      familyName: unique("Contact"),
      emails: [{ email: `${unique("c")}@contacts.test` }],
      phones: [{ number: phone, primary: true }, { number: "+61 400 000 999" }],
    },
    context(admin),
  )) as { id: string };
  return made.id;
}

beforeAll(async () => {
  admin = await createUser("admin");
  const id = extId("rc");
  await reconcile(
    manifest(id, {
      objects: {
        job: {
          label: "Job",
          plural: "Jobs",
          titleField: "name",
          fields: {
            name: { type: "text", label: "Name", required: true },
            client: { type: "relation", label: "Client", to: "person" },
            helper: { type: "relation", label: "Helper", to: "person" },
          },
        },
      },
    } as never),
  );
  OBJECT = `${id}.job`;
});

describe("record.contacts", () => {
  it("answers each related Person's name and primary phone; one in the Trash drops out", async () => {
    const client = await person("Ann", "+61 400 111 222");
    const helper = await person("Bob", "+61 400 333 444");
    const job = (await invokeByName(
      "record.create",
      { object: OBJECT, values: { name: "Fix the gate", client, helper } },
      context(admin),
    )) as { id: string };
    const both = await contacts(OBJECT, job.id);
    expect(both.contacts.map((c) => c.as).sort()).toEqual(["client", "helper"]);
    expect(JSON.stringify(both)).not.toMatch(/contacts\.test|000 999|000999/);

    await invokeByName("person.delete", { id: helper }, context(admin));
    const left = await contacts(OBJECT, job.id);
    expect(left.contacts.map((c) => c.personId)).toEqual([client]);
  });

  it("is not found for an object or a record that does not exist", async () => {
    expect((await refusal(contacts("nosuch.thing", "rec_01NOSUCH000000000000000000"))).code).toBe(
      "not_found",
    );
    expect((await refusal(contacts(OBJECT, "rec_01NOSUCH000000000000000000"))).code).toBe(
      "not_found",
    );
  });

  it("is no operation to a customer", async () => {
    const me: CustomerPrincipal = {
      kind: "customer",
      customerId: `cus_${unique()}`,
      personId: await person("Cat", "+61 400 555 666"),
    };
    const refused = await refusal(
      invokeByName(
        "record.contacts",
        { object: OBJECT, id: "rec_01NOSUCH000000000000000000" },
        { principal: me, db },
      ),
    );
    expect(refused.code).toBe("unknown_operation");
  });
});
