// Factory s89-5 (stage 89 step 5): with `deals.participant` retired, Leads' convert still puts
// the lead's person on the new deal, now as a party in the role Other, through the real runtime.

import type { ActingUser } from "@composable-os/core";
import { installShippedExtensions } from "@composable-os/core";
import { beforeAll, describe, expect, it } from "vitest";
import { call, createAdmin, db, host, unique } from "./helpers.ts";

let admin: ActingUser;

beforeAll(async () => {
  admin = await createAdmin();
  await installShippedExtensions({ db, host });
});

async function lead(withPerson: boolean) {
  const org = await call<{ id: string }>(admin, "organisation.create", { name: unique("Co") });
  const person = withPerson
    ? await call<{ id: string }>(admin, "person.create", { displayName: unique("P") })
    : null;
  const created = await call<{ id: string }>(admin, "record.create", {
    object: "leads.lead",
    values: { organisation: org.id, ...(person ? { person: person.id } : {}) },
  });
  return { id: created.id, person: person?.id ?? null };
}

const parties = async (dealId: string) =>
  (
    await call<{
      items: { personId: string | null; organisationId: string | null; role: string }[];
    }>(admin, "party.list", { object: "deals.deal", recordId: dealId })
  ).items.map((p) =>
    p.personId ? `person:${p.personId}:${p.role}` : `organisation:${p.organisationId}:${p.role}`,
  );

describe("Leads' convert on parties", () => {
  it("given a lead with a person, when it is converted, then the person is on the new deal as a party in the role Other", async () => {
    const l = await lead(true);
    const out = await call<{ dealId: string }>(admin, "x.leads.convert", { leadId: l.id });
    expect(await parties(out.dealId)).toEqual([`person:${l.person}:other`]);
  });

  it("given a lead with only an organisation, when it is converted, then the deal has no parties", async () => {
    const l = await lead(false);
    const out = await call<{ dealId: string }>(admin, "x.leads.convert", { leadId: l.id });
    expect(await parties(out.dealId)).toEqual([]);
  });
});
