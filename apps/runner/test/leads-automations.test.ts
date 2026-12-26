// Leads' two shipped automations end to end through the real engine (events → consumer → workflow
// → executor), and where Leads' code ran: in the sandbox, or in the host process when this file is
// run a second time there (ADR 2600).

import { type ActingUser, installShippedExtensions } from "@composable-os/core";
import type { Sandbox } from "@composable-os/db/sandbox";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { runDateRelative } from "../src/automations/schedule.ts";
import { namedInHost } from "../src/executor/in-host.ts";
import { dispatch, runWorkflows, withEvents } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import { call, createAdmin, db, host, unique } from "./helpers.ts";

let admin: ActingUser;

/** The Leads workers the sandbox was asked for. */
const asked: string[] = [];

beforeAll(async () => {
  const sandbox = env.SANDBOX as unknown as Sandbox;
  const get = sandbox.get.bind(sandbox);
  vi.spyOn(sandbox, "get").mockImplementation((id, code) => {
    if (id?.startsWith("ext:") && id.includes(":leads:")) asked.push(id);
    return get(id, code);
  });
  admin = await createAdmin();
  await installShippedExtensions({ db, host });
  for (const id of ["leads.notifyNewLead", "leads.remindNewLead"]) {
    await call(admin, "automation.enable", { id });
  }
});

async function createLead(values: Record<string, unknown>, at?: string) {
  const org = await call<{ id: string }>(admin, "organisation.create", { name: unique("Co") });
  return withEvents<{ id: string }>(
    admin,
    "record.create",
    { object: "leads.lead", values: { organisation: org.id, ...values } },
    at ? { clock: () => new Date(at) } : {},
  );
}

/** What the runs about a lead told whom. */
const told = (leadId: string) =>
  rawSql.all<{ user_id: string; title: string }>(
    `SELECT n.user_id, n.title FROM core_notifications n
     JOIN core_automation_runs r ON r.id = n.source ->> 'runId'
     WHERE r.record_id = ? ORDER BY n.created_at, n.id`,
    leadId,
  );

describe("Leads automations", () => {
  it("tells the owner of a new lead, and nobody when it has no owner", async () => {
    const name = unique("Lead");
    const owned = await createLead({ name, owner: admin.id });
    await runWorkflows(() => dispatch(owned.messages));
    expect(await told(owned.result.id)).toEqual([
      { user_id: admin.id, title: `New lead: ${name}` },
    ]);

    const nobodys = await createLead({ name: unique("Lead") });
    await runWorkflows(() => dispatch(nobodys.messages));
    expect(await told(nobodys.result.id)).toEqual([]);
  });

  it("two days on, reminds the owner of a lead still new, and not of one contacted", async () => {
    const name = unique("Lead");
    const at = "2027-03-01T02:00:00Z";
    const still = await createLead({ name, owner: admin.id }, at);
    const contacted = await createLead({ owner: admin.id, status: "contacted" }, at);
    await runWorkflows(() => runDateRelative(env, "2027-03-03", new Date().toISOString()));
    expect(await told(still.result.id)).toEqual([
      { user_id: admin.id, title: `${name} is still new` },
    ]);
    expect(await told(contacted.result.id)).toEqual([]);
  });

  it("ran them, and its tools, where the setting says", async () => {
    asked.length = 0;
    const lead = await createLead({ owner: admin.id });
    await runWorkflows(() => dispatch(lead.messages));
    const automations = asked.length;
    await call(admin, "x.leads.convert", { leadId: lead.result.id });
    const inHost = namedInHost(env as unknown as { COS_IN_HOST_PACKS?: string }, "leads");
    expect(await told(lead.result.id)).toHaveLength(1);
    expect(automations > 0).toBe(!inHost);
    expect(asked.length > automations).toBe(!inHost);
  });
});
