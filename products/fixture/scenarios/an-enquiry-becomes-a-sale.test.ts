// A sale on the fixture product (stage 92 Part D; stage 91 Part H's scenario, on the platform's own
// product): an enquiry comes in as a lead, a salesperson works it, converts it to a deal in the New
// business pipeline, takes it through its stages to Won, and the owner sees the sale. Leads and
// Deals, two packs, through their operations, as the people who do it; nothing is read from a
// table.
import { beforeAll, describe, expect, it } from "vitest";
import { type ProductHost, productHost } from "../../src/testing/index.ts";

interface Rec {
  id: string;
  title: string;
  values: Record<string, unknown>;
}

let business: ProductHost;
let stages: Record<string, string>;

beforeAll(async () => {
  business = await productHost("fixture");
  const list = await business.staff.call<{ items: Rec[] }>("record.list", {
    object: "deals.stage",
    limit: 50,
  });
  stages = Object.fromEntries(list.items.map((s) => [s.title, s.id]));
}, 300_000);

describe("an enquiry becomes a sale", () => {
  let leadId: string;
  let dealId: string;
  let person: string;
  let organisation: string;

  it("comes in as a new lead, for the person and company who asked", async () => {
    const { staff } = business;
    organisation = (await staff.call<{ id: string }>("organisation.create", { name: "Harbour Co" }))
      .id;
    person = (
      await staff.call<{ id: string }>("person.create", {
        givenName: "Rosa",
        familyName: "Quinn",
        emails: [{ email: "rosa@harbour.test" }],
      })
    ).id;
    const lead = await staff.call<Rec>("record.create", {
      object: "leads.lead",
      values: { name: "Office fit-out", person, organisation, owner: staff.id },
    });
    leadId = lead.id;
    expect(lead.values.status).toBe("new");
    // The salesperson calls back: the lead is contacted, and its timeline says so.
    const contacted = await staff.call<Rec>("record.update", {
      object: "leads.lead",
      id: leadId,
      values: { status: "contacted" },
    });
    expect(contacted.values.status).toBe("contacted");
  });

  it("is converted to a deal at the first stage of New business, with nothing copied", async () => {
    const out = await business.staff.call<{ dealId: string; created: boolean }>("x.leads.convert", {
      leadId,
      value: 12000,
      expectedClose: "2027-02-26",
    });
    expect(out.created).toBe(true);
    dealId = out.dealId;
    const deal = await business.staff.call<Rec>("record.get", { object: "deals.deal", id: dealId });
    expect(deal.title).toBe("Office fit-out");
    expect(deal.values).toMatchObject({
      organisation,
      owner: business.staff.id,
      stage: stages.Lead,
      status: "open",
      value: 12000,
      "leads.lead": leadId,
    });
    const lead = await business.staff.call<Rec>("record.get", { object: "leads.lead", id: leadId });
    expect(lead.values).toMatchObject({ status: "converted", deal: dealId });
  });

  it("moves through its stages to Won, each asking for what it needs", async () => {
    const { staff } = business;
    const move = (values: Record<string, unknown>) =>
      staff.call<Rec>("record.update", { object: "deals.deal", id: dealId, values });
    await move({ stage: stages.Qualified });
    const proposal = await move({ stage: stages.Proposal });
    expect(proposal.values).toMatchObject({ probability: 50, weightedValue: 6000 });
    // Negotiation needs the company, which the conversion carried.
    await move({ stage: stages.Negotiation });
    // Lost asks why: the salesperson is told, and the deal stays open.
    const refused = await staff.refused("record.update", {
      object: "deals.deal",
      id: dealId,
      values: { stage: stages.Lost },
    });
    expect(refused).toMatchObject({
      code: "invalid_input",
      details: { rule: "stage_required_fields", field: "lostReason" },
    });
    const won = await move({ stage: stages.Won });
    expect(won.values).toMatchObject({ status: "won", probability: 100 });
    expect(String(won.values.closedAt).slice(0, 10)).toBe(new Date().toISOString().slice(0, 10));
  });

  it("is the owner's sale: on the company's deals, and won in the pipeline's numbers", async () => {
    const deals = await business.admin.call<{ items: Rec[] }>("record.list", {
      object: "deals.deal",
      filter: { field: "organisation", op: "eq", value: organisation },
    });
    expect(deals.items.map((d) => [d.id, d.values.status])).toEqual([[dealId, "won"]]);
    const deal = deals.items[0] as Rec;
    const metrics = await business.admin.call<{ velocity: { won: number; wonValue: number } }>(
      "x.deals.stageMetrics",
      { pipelineId: deal.values.pipeline },
    );
    expect(metrics.velocity).toMatchObject({ won: 1, wonValue: 12000 });
  });
});
