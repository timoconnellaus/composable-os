// Stage 39 step 5: the Jobs pack against @composable-os/sdk/testing's in-memory host. Its manifest
// passes the contract checks with the stages, states, staffed shift, crew reach and permissions
// the host enforces; nothing is opened to customers or the public; every tool composes the host's
// record operations and moves a record only from a current read. apps/runner/test/jobs.test.ts
// and jobs-rostering.test.ts run the same pack in the real host: the facts, the crew moving with
// its visit, the clash, the crew's reach, what is unbilled, the CSV, and what an AI may do.
import {
  checkGrant,
  type ExtensionManifest,
  toManifest,
  validateManifest,
} from "@composable-os/sdk";
import { createTestHost, ExtensionToolError } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import { addMonths, DUE_SQL, isSiteTyped } from "../automations.ts";
import extension from "../index.ts";
import { SERVICE } from "../tools.ts";

const JOB = "jobs.job";
const SITE = "jobs.site";
const VISIT = "jobs.visit";
const PLACE = "jobs.assignment";
const LINE = "jobs.line";
const VARIATION = "jobs.variation";
const VISIT_TYPE = "jobs.visittype";
const CREW = { kind: "staff" as const, userId: "usr_crew", name: "Ari Crew" };

type Rows = Record<string, ({ id: string } & Record<string, unknown>)[]>;

function hostWith(
  records: Rows = {},
  sql: (input: Record<string, unknown>) => unknown = () => ({ rows: [] }),
  operations: Record<string, (input: Record<string, unknown>) => unknown> = {},
) {
  const calls: Record<string, unknown>[] = [];
  const host = createTestHost(extension, {
    records,
    operations: {
      "query.sql": (input) => {
        calls.push(input);
        return sql(input);
      },
      // A move asks the host what it would go against (ADR 1780); here it will not say.
      "extensionSettings.list": () => ({ items: [{ extension: "jobs", values: {} }] }),
      "staffing.fit": () => {
        throw Object.assign(new Error("Only someone who rosters asks"), { code: "forbidden" });
      },
      ...operations,
    },
  });
  return { host, calls };
}

const rowOf = (
  host: ReturnType<typeof hostWith>["host"],
  object: string,
  id: string,
): Record<string, unknown> => host.records.get(object)?.get(id) ?? {};
const rowsOf = (host: ReturnType<typeof hostWith>["host"], object: string) => [
  ...(host.records.get(object)?.values() ?? []),
];

const base = (): Rows => ({
  [JOB]: [{ id: "job_1", title: "Rewire", site: "site_1", billing: "fixed", stage: "stg_1" }],
  [SITE]: [{ id: "site_1", name: "1 Example St", line1: "1 Example St", suburb: "Newtown" }],
  [VISIT_TYPE]: [{ id: "vt_1", name: "Electrical", defaultMinutes: 90 }],
});

describe("the Jobs pack (test host)", () => {
  it("passes the contract checks, with the job on stages and the host's facts read-only", () => {
    const { host } = hostWith();
    expect(host.issues).toEqual([]);
    const { job, stage, visit, assignment, line, variation } = host.manifest.objects;
    expect(job?.stages?.field).toBe("stage");
    for (const fact of ["acceptedAt", "acceptedBy", "signedOffAt", "invoicedAt"]) {
      expect(job?.fields[fact]?.readOnly, fact).toBe(true);
    }
    const seeded = Object.values(stage?.seed ?? {}) as { name: string; requiredFields: string[] }[];
    const needs = Object.fromEntries(seeded.map((s) => [s.name, s.requiredFields]));
    expect(needs.Accepted).toEqual(["acceptedAt"]);
    expect(needs["Signed off"]).toEqual(["signedOffAt"]);
    expect(needs.Invoiced).toEqual(["invoicedAt"]);
    expect(seeded).toHaveLength(18);
    // A crew place is a shift whose times are its visit's, cancelled with it.
    expect(assignment?.staffed).toMatchObject({
      who: { field: "staff" },
      timesFrom: "visit",
      live: ["booked"],
      private: true,
    });
    expect(assignment?.states?.follows).toEqual({
      relation: "visit",
      when: { cancelled: "cancelled" },
      from: ["booked"],
    });
    // Every move of a visit, a crew place, a line and a variation is a tool's or the host's.
    for (const object of [visit, assignment, line, variation]) {
      for (const move of object?.states?.moves ?? []) expect(move.by).toEqual(["host"]);
    }
    // A line's words, numbers and what it belongs to are the pack's tools' only.
    for (const field of ["description", "job", "kind", "variation", "quantity", "unitPrice"]) {
      expect(line?.fields[field]?.readOnly, field).toBe(true);
    }
    expect(line?.states?.follows).toEqual({
      relation: "variation",
      when: { approved: "approved", declined: "void", withdrawn: "void" },
      from: ["draft"],
    });
    // What decides the crew's reach is a person's to change (ADR 0755).
    for (const [object, field] of [
      [assignment, "staff"],
      [assignment, "visit"],
      [assignment, "state"],
      [assignment, "starts"],
      [assignment, "ends"],
      [visit, "job"],
      [visit, "starts"],
      [visit, "ends"],
    ] as const) {
      expect(object?.fields[field]?.personApproves, field).toBe(true);
    }
  });

  it("holds prices to a restricted grant, gives the crew its reach, and opens nothing outside", () => {
    const { host } = hostWith();
    const m = host.manifest;
    expect(m.restricted).toEqual(["jobs:prices"]);
    expect(m.grantable).toEqual(["jobs:prices"]);
    const crew = m.roles?.crew;
    expect(crew?.permissions).toEqual(["jobs:crew"]);
    expect(crew?.read).toEqual([JOB, VISIT, PLACE, VISIT_TYPE]);
    expect(Object.keys(crew?.mine ?? {}).sort()).toEqual([PLACE, JOB, VISIT].sort());
    expect(crew?.mine?.[JOB]).toMatchObject({
      through: PLACE,
      who: "staff",
      path: "visit.job",
      live: ["booked"],
      within: { from: "starts", to: "ends", days: 7 },
      // The client's name and phone (the owner, 2026-12-10): the customer and the tenant only.
      contacts: { fields: ["customer"], parties: ["tenant"] },
    });
    expect(crew?.mine?.[VISIT]?.contacts).toBeUndefined();
    const tools = m.tools;
    for (const name of [
      "addLine",
      "editLine",
      "approveLine",
      "voidLine",
      "unbilled",
      "exportUnbilled",
    ]) {
      expect(tools[name]?.permission, name).toBe("jobs:prices");
    }
    // An AI asks and a person decides.
    for (const name of [
      "bookVisit",
      "moveVisit",
      "cancelVisit",
      "assignCrew",
      "removeCrew",
      "editLine",
      "approveLine",
      "voidLine",
      "withdrawVariation",
    ]) {
      expect(tools[name]?.personApproves, name).toBe(true);
    }
    // A person's own act only.
    for (const name of [
      "recordAcceptance",
      "approveVariation",
      "declineVariation",
      "startApproval",
      "startSignOff",
      "markOnTheWay",
      "markOnSite",
      "markDone",
      "markMissed",
      "exportUnbilled",
    ]) {
      expect(tools[name]?.humanOnly, name).toBe(true);
    }
    expect(tools.exportUnbilled?.auditReads).toBe(true);
    expect(tools.exportUnbilled?.redactResult).toEqual(["csv"]);
    // Ordinary writes the assistant may make.
    for (const name of ["enquire", "addMaterial", "addLine", "proposeVariation"]) {
      expect(tools[name]?.humanOnly, name).toBeFalsy();
      expect(tools[name]?.personApproves, name).toBeFalsy();
    }
    for (const [name, tool] of Object.entries(tools)) {
      expect(tool.audiences ?? ["staff"], name).toEqual(["staff"]);
    }
    for (const object of Object.values(m.objects)) {
      expect(object.customer).toBeUndefined();
      expect(object.public).toBeUndefined();
      expect(object.signedIn).toBeUndefined();
    }
  });
});

// What the contract refuses of the crew's reach (ADR 0756, beside ADR 0755's checks): the visit's
// times the host copies onto a crew place move the window, so they are a person's to change; and a
// cascade may take a crew place out of its live states, never into them.
describe("the crew's reach, as the contract holds it", () => {
  const issuesWith = (change: (m: ExtensionManifest) => void) => {
    const copy = structuredClone(toManifest(extension));
    change(copy);
    return validateManifest(copy).issues.map((i) => `${i.path}: ${i.message}`);
  };

  it("passes as declared", () => {
    expect(issuesWith(() => {})).toEqual([]);
  });

  for (const field of ["starts", "ends"]) {
    it(`refuses a visit's ${field} a person does not approve: it is copied onto the window`, () => {
      const found = issuesWith((m) => {
        const visit = m.objects.visit as { fields: Record<string, { personApproves?: boolean }> };
        delete visit.fields[field]?.personApproves;
      });
      expect(found.join("\n")).toMatch(
        new RegExp(`roles\\.crew\\.mine\\..*within.*"${field}" of jobs\\.visit, copied`),
      );
    });
  }

  it("refuses a cascade that would bring a crew place back into a live state", () => {
    const found = issuesWith((m) => {
      const states = m.objects.assignment?.states as { follows: { from: string[] } } & {
        moves: { from: string | string[]; to: string; by: string[] }[];
      };
      states.follows.from = ["booked", "cancelled"];
      states.moves.push({ from: "cancelled", to: "booked", by: ["host"] });
      (states.follows as unknown as { when: Record<string, string> }).when = {
        cancelled: "cancelled",
        booked: "booked",
      };
    });
    expect(found.join("\n")).toMatch(/states\.follows moves a record from a state outside live/);
  });

  it("refuses contacts that are not a job's relation to a Person or one of its party roles", () => {
    const found = issuesWith((m) => {
      const mine = m.roles?.crew?.mine as Record<string, { contacts?: unknown }>;
      (mine[JOB] as { contacts: unknown }).contacts = {
        fields: ["site"],
        parties: ["neighbour"],
      };
    });
    const text = found.join("\n");
    expect(text).toMatch(
      /contacts\.fields\.0: "site" must be a relation field \(one record\) of jobs\.job to person/,
    );
    expect(text).toMatch(/contacts\.parties\.0: "neighbour" is not a party role of jobs\.job/);
  });

  it("refuses auditReads on a tool that writes (every write is audited already)", () => {
    const found = issuesWith((m) => {
      (m.tools.addLine as { auditReads?: true }).auditReads = true;
    });
    expect(found.join("\n")).toMatch(/tools\.addLine\.auditReads: auditReads is for a read tool/);
  });
});

describe("enquire", () => {
  it("makes a site for the customer and a job there; the same request finds it again", async () => {
    const { host } = hostWith();
    const input = {
      title: "Rewire the kitchen",
      customerId: "per_1",
      site: { line1: "2 Example St", suburb: "Newtown" },
      requestId: "req-00000001",
    };
    const out = await host.runTool<{ jobId: string; siteId: string; existing: boolean }>(
      "enquire",
      input,
    );
    expect(rowOf(host, SITE, out.siteId)).toMatchObject({
      name: "2 Example St",
      customer: "per_1",
    });
    expect(rowOf(host, JOB, out.jobId)).toMatchObject({
      title: "Rewire the kitchen",
      site: out.siteId,
      customer: "per_1",
      requestKey: "enquire:usr_admin:req-00000001",
    });
    const again = await host.runTool<{ jobId: string; existing: boolean }>("enquire", input);
    expect(again).toMatchObject({ jobId: out.jobId, existing: true });
    expect(rowsOf(host, SITE)).toHaveLength(1);
  });

  /** A host that makes a person with a record as the real one does, refusing someone on file. */
  const withPeople = (
    onFile: { id: string; name: string; mobile: string; email?: string }[] = [],
    records: Rows = {},
  ) => {
    let made = 0;
    const built = hostWith(records, undefined, {
      "person.createWith": (input) => {
        const person = input.person as {
          phones?: { number: string }[];
          emails?: { email: string }[];
        };
        // An email someone holds is refused whatever the caller says.
        const holders = onFile.filter((p) => person.emails?.some((e) => e.email === p.email));
        if (holders.length) {
          throw Object.assign(new Error("Someone already has that email address"), {
            code: "conflict",
            details: { rule: "person_exists", people: holders },
          });
        }
        const same = onFile.filter((p) => person.phones?.some((ph) => ph.number === p.mobile));
        if (same.length && input.allowDuplicates !== true) {
          throw Object.assign(new Error("This may be someone already on file"), {
            code: "conflict",
            details: { rule: "possible_duplicates", people: same },
          });
        }
        made += 1;
        const personId = `per_new${made}`;
        const object = String(input.object);
        const table = built.host.records.get(object) ?? new Map();
        built.host.records.set(object, table);
        const id = `${object}_new${made}`;
        table.set(id, { id, ...(input.values as object), [String(input.field)]: personId });
        const people = built.host.records.get("person") ?? new Map();
        built.host.records.set("person", people);
        people.set(personId, { id: personId, ...person });
        return { personId, id };
      },
    });
    return built.host;
  };

  it("a new customer typed in with the job is made with their site, and the job is theirs", async () => {
    const host = withPeople();
    const out = await host.runTool<{ jobId: string; siteId: string }>("enquire", {
      title: "Power point not working",
      customer: { firstName: "Mel", mobile: "0400 000 001" },
      site: { line1: "9 Example Rd" },
      urgent: true,
    });
    const site = rowOf(host, SITE, out.siteId);
    expect(site).toMatchObject({ name: "9 Example Rd" });
    expect(rowOf(host, "person", String(site.customer))).toMatchObject({
      givenName: "Mel",
      phones: [{ number: "0400 000 001", label: "mobile", primary: true }],
    });
    expect(rowOf(host, JOB, out.jobId)).toMatchObject({
      customer: site.customer,
      site: out.siteId,
      urgent: true,
    });
    // With no site (a plain project), the person is made with the job itself.
    const plain = await host.runTool<{ jobId: string }>("enquire", {
      title: "Plan the fit-out",
      customer: { firstName: "Sam", lastName: "Lee", email: "sam@example.com" },
    });
    const job = rowOf(host, JOB, plain.jobId);
    expect(rowOf(host, "person", String(job.customer))).toMatchObject({
      givenName: "Sam",
      familyName: "Lee",
    });
  });

  it("someone who may be on file is refused with who, and nothing is made; confirmed, they are new", async () => {
    const host = withPeople([{ id: "per_1", name: "Mel Tran", mobile: "0400 000 001" }]);
    const input = {
      title: "Power point not working",
      customer: { firstName: "Mel", mobile: "0400 000 001" },
      site: { line1: "9 Example Rd" },
    };
    await expect(host.runTool("enquire", input)).rejects.toMatchObject({
      code: "conflict",
      details: { rule: "possible_duplicates", people: [{ id: "per_1" }] },
    });
    expect(rowsOf(host, JOB)).toHaveLength(0);
    expect(rowsOf(host, SITE)).toHaveLength(0);
    await host.runTool("enquire", { ...input, confirmNew: true });
    expect(rowsOf(host, JOB)).toHaveLength(1);
  });

  it("a new customer is made with their job, so a refused job leaves nobody and no site", async () => {
    const host = withPeople();
    const made: string[] = [];
    const out = await host.runTool<{ jobId: string }>("enquire", {
      title: "Power point not working",
      customer: { firstName: "Mel", mobile: "0400 000 001" },
      site: { line1: "9 Example Rd" },
    });
    for (const id of host.records.get(JOB)?.keys() ?? []) made.push(id);
    // The job is the record the person was made with (the fake names it after its object).
    expect(out.jobId).toBe(`${JOB}_new1`);
    expect(made).toEqual([out.jobId]);
    // A way to price and a billing basis that disagree: nothing is made at all.
    await expect(
      host.runTool("enquire", {
        title: "x",
        customer: { firstName: "Sam", mobile: "0400 000 002" },
        site: { line1: "1 Example Rd" },
        pricing: "fixed",
        billing: "time",
      }),
    ).rejects.toMatchObject({ code: "invalid_input" });
    expect(rowsOf(host, "person")).toHaveLength(1);
    expect(rowsOf(host, SITE)).toHaveLength(1);
  });

  it("the same request again makes no second customer, site or job", async () => {
    const host = withPeople();
    const input = {
      title: "Power point not working",
      customer: { firstName: "Mel", mobile: "0400 000 001" },
      site: { line1: "9 Example Rd" },
      requestId: "req-00000002",
    };
    const out = await host.runTool<{ jobId: string; siteId: string }>("enquire", input);
    const again = await host.runTool<{ jobId: string; siteId: string; existing: boolean }>(
      "enquire",
      input,
    );
    expect(again).toMatchObject({ jobId: out.jobId, siteId: out.siteId, existing: true });
    expect(rowsOf(host, "person")).toHaveLength(1);
    expect(rowsOf(host, SITE)).toHaveLength(1);
    expect(rowsOf(host, JOB)).toHaveLength(1);
  });

  it("a job whose site was never made is given it when the request comes again", async () => {
    // The write stopped half way: the customer and the job are there, the site is not.
    const host = withPeople([], {
      [JOB]: [
        {
          id: "job_half",
          title: "Power point not working",
          customer: "per_9",
          requestKey: "enquire:usr_admin:req-00000003",
        },
      ],
    });
    const out = await host.runTool<{ jobId: string; siteId: string; existing: boolean }>(
      "enquire",
      {
        title: "Power point not working",
        customer: { firstName: "Mel", mobile: "0400 000 001" },
        site: { line1: "9 Example Rd" },
        requestId: "req-00000003",
      },
    );
    expect(out).toMatchObject({ jobId: "job_half", existing: true });
    expect(rowOf(host, SITE, out.siteId)).toMatchObject({
      line1: "9 Example Rd",
      customer: "per_9",
    });
    expect(rowOf(host, JOB, "job_half")).toMatchObject({ site: out.siteId });
    expect(rowsOf(host, "person")).toHaveLength(0);
  });

  it("someone who holds the email typed is refused, confirmed or not", async () => {
    const host = withPeople([
      { id: "per_1", name: "Mel Tran", mobile: "0400 000 001", email: "mel@example.com" },
    ]);
    const input = {
      title: "Power point not working",
      customer: { firstName: "Mel", email: "mel@example.com" },
      site: { line1: "9 Example Rd" },
    };
    for (const confirmNew of [false, true]) {
      await expect(host.runTool("enquire", { ...input, confirmNew })).rejects.toMatchObject({
        code: "conflict",
        details: { rule: "person_exists", people: [{ id: "per_1" }] },
      });
    }
    expect(rowsOf(host, JOB)).toHaveLength(0);
    expect(rowsOf(host, SITE)).toHaveLength(0);
  });

  it("may ask the host for a person with a job, and writes no person any other way", () => {
    const { permissions } = hostWith().host.manifest;
    const ask = (operation: string, object?: string) =>
      checkGrant("jobs", permissions, {
        operation,
        risk: "write" as const,
        object: object ?? null,
      });
    // The host checks the grant with the operation's object, a person.
    expect(ask("person.createWith", "person").ok).toBe(true);
    expect(ask("record.create", JOB).ok).toBe(true);
    for (const operation of ["person.create", "person.update", "person.updateMany"]) {
      expect(ask(operation, "person").ok).toBe(false);
    }
  });

  it("a new customer needs a mobile or an email, and is not given with a customer id", async () => {
    const host = withPeople();
    await expect(
      host.runTool("enquire", { title: "x", customer: { firstName: "Mel" } }),
    ).rejects.toMatchObject({ code: "invalid_input", details: { field: "mobile" } });
    await expect(
      host.runTool("enquire", {
        title: "x",
        customerId: "per_1",
        customer: { firstName: "Mel", mobile: "0400 000 001" },
      }),
    ).rejects.toMatchObject({ code: "invalid_input" });
    expect(rowsOf(host, "person")).toHaveLength(0);
  });

  it("refuses a site id and a new site together", async () => {
    const { host } = hostWith();
    await expect(
      host.runTool("enquire", { title: "x", siteId: "site_1", site: { line1: "y" } }),
    ).rejects.toMatchObject({ code: "invalid_input" });
  });
});

describe("jobSummary", () => {
  it("answers the job, its site, visits with crew, variations and line counts, and no price", async () => {
    const { host } = hostWith({
      ...base(),
      [VISIT]: [{ id: "vis_1", job: "job_1", visitType: "vt_1", state: "booked" }],
      [PLACE]: [{ id: "pl_1", visit: "vis_1", staff: "usr_crew", state: "booked" }],
      [VARIATION]: [{ id: "var_1", job: "job_1", title: "Extra", state: "proposed" }],
      [LINE]: [
        { id: "ln_1", job: "job_1", kind: "estimate", state: "draft", unitPrice: 100 },
        { id: "ln_2", job: "job_1", kind: "estimate", state: "draft", unitPrice: 100 },
      ],
    });
    const out = await host.runTool<Record<string, unknown>>("jobSummary", { jobId: "job_1" });
    expect(out).toMatchObject({
      id: "job_1",
      site: { id: "site_1", address: "1 Example St, Newtown" },
      visits: [{ id: "vis_1", crew: [{ id: "pl_1", staff: "usr_crew" }] }],
      variations: [{ id: "var_1", state: "proposed" }],
      lines: [{ kind: "estimate", state: "draft", count: 2 }],
    });
    expect(JSON.stringify(out)).not.toContain("unitPrice");
  });

  it("finds the visits still to come on a job with more than it lists", async () => {
    const DAY = 86_400_000;
    const at = (days: number, hours = 0) =>
      new Date(Date.now() + days * DAY + hours * 3_600_000).toISOString();
    const visit = (id: string, days: number, state: string) => ({
      id,
      job: "job_1",
      state,
      starts: at(days),
      ends: at(days, 1),
    });
    const { host } = hostWith({
      ...base(),
      [VISIT]: [
        ...Array.from({ length: 70 }, (_, i) => visit(`old_${i + 1}`, -(i + 1), "done")),
        visit("off", 1, "cancelled"),
        visit("next", 2, "booked"),
        visit("later", 9, "booked"),
      ],
    });
    const out = await host.runTool<{ visits: { id: string }[]; moreVisits: boolean }>(
      "jobSummary",
      { jobId: "job_1" },
    );
    const ids = out.visits.map((v) => v.id);
    expect(ids).toHaveLength(50);
    expect(ids.slice(-3)).toEqual(["old_1", "next", "later"]);
    expect(ids[0]).toBe("old_48");
    expect(out.moreVisits).toBe(true);
  });

  it("keeps the visit its crew is on now, however many are still to come", async () => {
    const at = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();
    const visit = (id: string, from: number, state: string) => ({
      id,
      job: "job_1",
      state,
      starts: at(from),
      ends: at(from + 1),
    });
    const { host } = hostWith({
      ...base(),
      [VISIT]: [
        visit("left", -72, "on_site"),
        visit("now", -3, "on_site"),
        ...Array.from({ length: 60 }, (_, i) => visit(`next_${i + 1}`, 24 * (i + 1), "booked")),
      ],
    });
    const out = await host.runTool<{ visits: { id: string }[] }>("jobSummary", { jobId: "job_1" });
    expect(out.visits).toHaveLength(50);
    expect(out.visits.slice(0, 2).map((v) => v.id)).toEqual(["now", "next_1"]);
  });
});

describe("recordAcceptance", () => {
  it("sets the fact as the office's, approves the lines named, and moves the stage in one write", async () => {
    const { host } = hostWith({
      ...base(),
      [LINE]: [
        { id: "ln_1", job: "job_1", kind: "estimate", state: "draft" },
        { id: "ln_2", job: "job_1", kind: "estimate", state: "draft" },
      ],
    });
    const out = await host.runTool<{ approvedLines: string[]; stage: string }>("recordAcceptance", {
      jobId: "job_1",
      how: "Signed paper",
      estimateLines: ["ln_1"],
      stageId: "stg_acc",
    });
    expect(out.approvedLines).toEqual(["ln_1"]);
    expect(rowOf(host, LINE, "ln_1").state).toBe("approved");
    expect(rowOf(host, LINE, "ln_2").state).toBe("draft");
    expect(rowOf(host, JOB, "job_1")).toMatchObject({
      acceptedBy: "office",
      acceptedHow: "Signed paper",
      acceptedByName: "Admin",
      stage: "stg_acc",
    });
  });

  it("refuses a line that is not an estimate line of this job", async () => {
    const { host } = hostWith({
      ...base(),
      [LINE]: [{ id: "ln_9", job: "job_2", kind: "estimate", state: "draft" }],
    });
    await expect(
      host.runTool("recordAcceptance", { jobId: "job_1", how: "x", estimateLines: ["ln_9"] }),
    ).rejects.toMatchObject({ code: "invalid_input" });
  });
});

describe("visits and crew", () => {
  it("bookVisit takes the visit type's length and puts each crew member on it", async () => {
    const { host } = hostWith(base());
    const out = await host.runTool<{ visitId: string; crew: { id: string }[] }>("bookVisit", {
      jobId: "job_1",
      visitTypeId: "vt_1",
      starts: "2031-06-02T00:00:00.000Z",
      crew: [{ staffId: "usr_a", lead: true }, { staffId: "usr_b" }],
      requestId: "req-visit-01",
    });
    expect(rowOf(host, VISIT, out.visitId)).toMatchObject({
      job: "job_1",
      ends: "2031-06-02T01:30:00.000Z",
      requestKey: "visit:job_1:req-visit-01",
    });
    expect(out.crew).toHaveLength(2);
    expect(rowOf(host, PLACE, out.crew[0]?.id as string)).toMatchObject({
      visit: out.visitId,
      staff: "usr_a",
      lead: true,
    });
  });

  it("moveVisit keeps the length; assignCrew and removeCrew write the crew place", async () => {
    const { host } = hostWith({
      ...base(),
      [VISIT]: [
        {
          id: "vis_1",
          job: "job_1",
          starts: "2031-06-02T00:00:00.000Z",
          ends: "2031-06-02T02:00:00.000Z",
          state: "booked",
        },
      ],
    });
    const moved = await host.runTool<{ ends: string }>("moveVisit", {
      visitId: "vis_1",
      starts: "2031-06-03T00:00:00.000Z",
    });
    expect(moved.ends).toBe("2031-06-03T02:00:00.000Z");
    const placed = await host.runTool<{ id: string }>("assignCrew", {
      visitId: "vis_1",
      staffId: "usr_a",
    });
    await host.runTool("removeCrew", { placeId: placed.id });
    expect(rowOf(host, PLACE, placed.id).state).toBe("cancelled");
  });

  it("cancelVisit and the marks move a visit from where it is", async () => {
    for (const [tool, from, to] of [
      ["cancelVisit", "booked", "cancelled"],
      ["markOnTheWay", "booked", "on_the_way"],
      ["markOnSite", "on_the_way", "on_site"],
      ["markDone", "on_site", "done"],
      ["markMissed", "booked", "missed"],
    ] as const) {
      const { host } = hostWith({ [VISIT]: [{ id: "vis_1", job: "job_1", state: from }] });
      const out = await host.runTool<{ state: string; changed: boolean }>(
        tool,
        { visitId: "vis_1" },
        { caller: CREW },
      );
      expect(out, tool).toMatchObject({ state: to, changed: true });
    }
  });
});

describe("the crew's day", () => {
  it("myVisits lists the caller's booked places with the visit, the job, its site and its client", async () => {
    const soon = new Date(Date.now() + 86_400_000).toISOString();
    const end = new Date(Date.now() + 2 * 86_400_000).toISOString();
    const asked: Record<string, unknown>[] = [];
    const contacts = (input: Record<string, unknown>) => {
      asked.push(input);
      return {
        contacts: [
          {
            as: "customer",
            label: "Customer",
            via: "field",
            personId: "per_1",
            name: "Lee Owner",
            phone: "0400 000 001",
          },
          {
            as: "tenant",
            label: "Tenant",
            via: "party",
            personId: "per_2",
            name: "Chloe Davies",
            phone: "0405 555 334",
          },
        ],
      };
    };
    const { host } = hostWith(
      {
        ...base(),
        [VISIT]: [
          { id: "vis_1", job: "job_1", starts: soon, ends: end, state: "booked", crewNotes: "Dog" },
        ],
        [PLACE]: [
          {
            id: "pl_1",
            visit: "vis_1",
            staff: "usr_crew",
            starts: soon,
            ends: end,
            state: "booked",
          },
          {
            id: "pl_2",
            visit: "vis_1",
            staff: "usr_other",
            starts: soon,
            ends: end,
            state: "booked",
          },
        ],
      },
      undefined,
      { "record.contacts": contacts },
    );
    const out = await host.runTool<{ visits: Record<string, unknown>[] }>(
      "myVisits",
      {},
      { caller: CREW },
    );
    // The tenant is who lets the crew in; the host answers only the job's declared contacts.
    expect(asked).toEqual([{ object: JOB, id: "job_1" }]);
    expect(out.visits[0]?.client).toEqual({
      as: "tenant",
      label: "Tenant",
      name: "Chloe Davies",
      phone: "0405 555 334",
    });
    expect(out.visits).toHaveLength(1);
    expect(out.visits[0]).toMatchObject({
      id: "vis_1",
      placeId: "pl_1",
      crewNotes: "Dog",
      job: { id: "job_1", title: "Rewire" },
      site: { address: "1 Example St, Newtown" },
    });
  });

  it("myJob shows materials by quantity, never a price", async () => {
    const { host } = hostWith({
      ...base(),
      [LINE]: [
        {
          id: "ln_1",
          job: "job_1",
          kind: "material",
          quantity: 3,
          unit: "m",
          unitPrice: 9,
          state: "draft",
        },
        {
          id: "ln_2",
          job: "job_1",
          kind: "estimate",
          quantity: 1,
          unitPrice: 500,
          state: "approved",
        },
      ],
    });
    const out = await host.runTool<{ materials: unknown[] }>(
      "myJob",
      { jobId: "job_1" },
      { caller: CREW },
    );
    expect(out.materials).toEqual([
      expect.objectContaining({ id: "ln_1", quantity: 3, unit: "m" }),
    ]);
    expect(JSON.stringify(out)).not.toMatch(/unitPrice|500/);
  });
});

describe("photos on a visit", () => {
  const PHOTO = "jobs.photo";
  const rows = () => ({
    ...base(),
    [VISIT]: [{ id: "vis_1", job: "job_1", state: "on_site" }],
    [PLACE]: [{ id: "pl_1", visit: "vis_1", staff: "usr_crew", state: "booked" }],
  });

  it("addPhoto puts the caller's upload on the visit's job, once however often it is sent", async () => {
    const { host } = hostWith(rows());
    const fileId = host.upload({ by: "usr_crew" });
    const input = { visitId: "vis_1", fileId, requestId: "req-photo-0001" };
    const out = await host.runTool<{ photoId: string; existing: boolean }>("addPhoto", input, {
      caller: CREW,
    });
    expect(out.existing).toBe(false);
    expect(rowOf(host, PHOTO, out.photoId)).toMatchObject({
      job: "job_1",
      visit: "vis_1",
      picture: fileId,
      takenBy: "usr_crew",
      takenByName: "Ari Crew",
      state: "kept",
    });
    expect(host.files.get(fileId)?.attached).toMatchObject({ object: PHOTO, id: out.photoId });
    expect(await host.runTool("addPhoto", input, { caller: CREW })).toEqual({
      photoId: out.photoId,
      existing: true,
    });
    const job = await host.runTool<{
      photos: { id: string; visitId: string; mine: boolean; takenByName: string | null }[];
      morePhotos: boolean;
    }>("myJob", { jobId: "job_1" }, { caller: CREW });
    expect(job.photos).toMatchObject([
      { id: out.photoId, visitId: "vis_1", mine: true, takenByName: "Ari Crew" },
    ]);
    // When and by whom, never the picture.
    expect(JSON.stringify(job.photos)).not.toContain(fileId);
    expect(job.morePhotos).toBe(false);
  });

  it("addPhoto keeps the phone's time for a picture sent late, and its own for a time that cannot be", async () => {
    const { host } = hostWith(rows());
    const hourAgo = new Date(Date.now() - 3_600_000).toISOString();
    const late = await host.runTool<{ photoId: string }>(
      "addPhoto",
      { visitId: "vis_1", fileId: host.upload({ by: "usr_crew" }), takenAt: hourAgo },
      { caller: CREW },
    );
    expect(rowOf(host, PHOTO, late.photoId).takenAt).toBe(hourAgo);
    const ahead = new Date(Date.now() + 86_400_000).toISOString();
    const odd = await host.runTool<{ photoId: string }>(
      "addPhoto",
      { visitId: "vis_1", fileId: host.upload({ by: "usr_crew" }), takenAt: ahead },
      { caller: CREW },
    );
    expect(Date.parse(String(rowOf(host, PHOTO, odd.photoId).takenAt))).toBeLessThanOrEqual(
      Date.now(),
    );
  });

  it("jobPhotos gives the office the job's photos, newest first, with each picture and its visit", async () => {
    const { host } = hostWith(
      {
        ...rows(),
        [VISIT]: [
          {
            id: "vis_1",
            job: "job_1",
            state: "on_site",
            starts: "2031-06-03T07:30:00.000Z",
            ends: "2031-06-03T08:30:00.000Z",
            zone: "UTC",
          },
        ],
      },
      undefined,
      { "settings.timezone": () => ({ timezone: "Australia/Sydney" }) },
    );
    const hourAgo = new Date(Date.now() - 3_600_000).toISOString();
    const first = host.upload({ by: "usr_crew" });
    const second = host.upload({ by: "usr_crew" });
    const third = host.upload({ by: "usr_crew" });
    const add = (fileId: string, takenAt?: string) =>
      host.runTool<{ photoId: string }>(
        "addPhoto",
        { visitId: "vis_1", fileId, ...(takenAt ? { takenAt } : {}) },
        { caller: CREW },
      );
    // The later one is added first: the order is when each was taken, not when it arrived.
    const late = await add(second);
    const early = await add(first, hourAgo);
    const gone = await add(third);
    await host.runTool("removePhoto", { photoId: gone.photoId }, { caller: CREW });
    const answer = await host.runTool<{
      title: string | null;
      photos: {
        id: string;
        picture: string | null;
        sent: boolean;
        takenByName: string | null;
        visit: { id: string; starts: string | null; ends: string | null } | null;
      }[];
      more: boolean;
    }>("jobPhotos", { jobId: "job_1" });
    expect(answer.more).toBe(false);
    expect(answer.photos).toMatchObject([
      { id: late.photoId, picture: second, sent: true, takenByName: "Ari Crew" },
      { id: early.photoId, picture: first, sent: false },
    ]);
    expect(answer.photos[0]?.visit).toEqual({
      id: "vis_1",
      starts: "2031-06-03T07:30:00.000Z",
      ends: "2031-06-03T08:30:00.000Z",
      zone: "UTC",
    });
  });

  it("addPhoto refuses a picture someone else uploaded", async () => {
    const { host } = hostWith(rows());
    const theirs = host.upload({ by: "usr_other" });
    await expect(
      host.runTool("addPhoto", { visitId: "vis_1", fileId: theirs }, { caller: CREW }),
    ).rejects.toMatchObject({ code: "invalid_input" });
  });

  it("removePhoto takes back the caller's own photo and its picture, and no one else's", async () => {
    const { host } = hostWith(rows());
    const mine = await host.runTool<{ photoId: string }>(
      "addPhoto",
      { visitId: "vis_1", fileId: host.upload({ by: "usr_crew" }) },
      { caller: CREW },
    );
    const office = { kind: "staff" as const, userId: "usr_office", name: "Office" };
    const theirs = await host.runTool<{ photoId: string }>(
      "addPhoto",
      { visitId: "vis_1", fileId: host.upload({ by: "usr_office" }) },
      { caller: office },
    );
    await host.runTool("removePhoto", { photoId: mine.photoId }, { caller: CREW });
    expect(rowOf(host, PHOTO, mine.photoId)).toMatchObject({ state: "removed", picture: null });
    // Sent again, nothing changes.
    await host.runTool("removePhoto", { photoId: mine.photoId }, { caller: CREW });
    await expect(
      host.runTool("removePhoto", { photoId: theirs.photoId }, { caller: CREW }),
    ).rejects.toMatchObject({ code: "forbidden" });
    const job = await host.runTool<{ photos: { id: string; mine: boolean }[] }>(
      "myJob",
      { jobId: "job_1" },
      { caller: CREW },
    );
    expect(job.photos).toMatchObject([{ id: theirs.photoId, mine: false }]);
  });
});

describe("lines", () => {
  it("addMaterial records what and how many, recorded by the caller; the same request once", async () => {
    const { host } = hostWith(base());
    const input = {
      jobId: "job_1",
      description: "Cable",
      quantity: 30,
      unit: "m",
      requestId: "req-mat-0001",
    };
    const out = await host.runTool<{ lineId: string }>("addMaterial", input, { caller: CREW });
    expect(rowOf(host, LINE, out.lineId)).toMatchObject({
      kind: "material",
      quantity: 30,
      recordedBy: "usr_crew",
      requestKey: "material:job_1:req-mat-0001",
    });
    expect(rowOf(host, LINE, out.lineId).unitPrice).toBeUndefined();
    const again = await host.runTool<{ lineId: string; existing: boolean }>("addMaterial", input, {
      caller: CREW,
    });
    expect(again).toEqual({ lineId: out.lineId, existing: true });
  });

  it("removeMaterial takes back the caller's own draft material, and no one else's", async () => {
    const { host } = hostWith(base());
    const add = (requestId: string, caller = CREW) =>
      host.runTool<{ lineId: string }>(
        "addMaterial",
        { jobId: "job_1", description: "Double power point", quantity: 2, requestId },
        { caller },
      );
    const mine = await add("req-mat-0002");
    const job = await host.runTool<{
      materials: { id: string; mine: boolean; state: string | null }[];
    }>("myJob", { jobId: "job_1" }, { caller: CREW });
    expect(job.materials).toEqual([
      expect.objectContaining({ id: mine.lineId, mine: true, state: "draft" }),
    ]);
    await host.runTool("removeMaterial", { lineId: mine.lineId }, { caller: CREW });
    expect(rowOf(host, LINE, mine.lineId)).toMatchObject({ state: "void", voidReason: "voided" });
    // Sent again, nothing changes.
    await host.runTool("removeMaterial", { lineId: mine.lineId }, { caller: CREW });
    // Taken back, it is no longer among the job's materials.
    const after = await host.runTool<{ materials: unknown[]; moreMaterials: boolean }>(
      "myJob",
      { jobId: "job_1" },
      { caller: CREW },
    );
    expect(after).toMatchObject({ materials: [], moreMaterials: false });
    // Someone else's, and one the office has approved, stay.
    const theirs = await add("req-mat-0003", { ...CREW, userId: "usr_other", name: "Dale" });
    await expect(
      host.runTool("removeMaterial", { lineId: theirs.lineId }, { caller: CREW }),
    ).rejects.toMatchObject({ code: "forbidden" });
    const approved = await add("req-mat-0004");
    rowOf(host, LINE, approved.lineId).state = "approved";
    await expect(
      host.runTool("removeMaterial", { lineId: approved.lineId }, { caller: CREW }),
    ).rejects.toMatchObject({ code: "conflict", details: { rule: "material_not_draft" } });
    expect(rowOf(host, LINE, approved.lineId).state).toBe("approved");
  });

  it("addLine adds a priced draft; editLine replaces a draft by a corrected copy, once", async () => {
    const { host } = hostWith(base());
    const made = await host.runTool<{ lineId: string }>("addLine", {
      jobId: "job_1",
      kind: "estimate",
      description: "Downlights",
      quantity: 6,
      unitPrice: 45,
    });
    const edited = await host.runTool<{ id: string; unitPrice: number; quantity: number }>(
      "editLine",
      { lineId: made.lineId, unitPrice: 40 },
    );
    expect(edited).toMatchObject({ unitPrice: 40, quantity: 6, state: "draft" });
    expect(rowOf(host, LINE, made.lineId)).toMatchObject({ state: "void", voidReason: "replaced" });
    expect(rowOf(host, LINE, edited.id)).toMatchObject({
      replaces: made.lineId,
      requestKey: `replace:${made.lineId}`,
    });
    const again = await host.runTool<{ id: string }>("editLine", {
      lineId: made.lineId,
      unitPrice: 40,
    });
    expect(again.id).toBe(edited.id);
  });

  it("approveLine approves a material line and refuses an estimate or variation line", async () => {
    const { host } = hostWith({
      [LINE]: [
        { id: "ln_m", job: "job_1", kind: "material", state: "draft" },
        { id: "ln_e", job: "job_1", kind: "estimate", state: "draft" },
        { id: "ln_v", job: "job_1", kind: "variation", state: "draft" },
      ],
    });
    await host.runTool("approveLine", { lineId: "ln_m" });
    expect(rowOf(host, LINE, "ln_m").state).toBe("approved");
    for (const lineId of ["ln_e", "ln_v"]) {
      await expect(host.runTool("approveLine", { lineId })).rejects.toMatchObject({
        code: "invalid_input",
      });
    }
  });

  it("voidLine voids from where it is, saying why", async () => {
    const { host } = hostWith({
      [LINE]: [{ id: "ln_1", job: "job_1", kind: "material", state: "approved" }],
    });
    await host.runTool("voidLine", { lineId: "ln_1" });
    expect(rowOf(host, LINE, "ln_1")).toMatchObject({ state: "void", voidReason: "voided" });
  });
});

describe("variations", () => {
  it("proposeVariation makes the variation and its lines once per request", async () => {
    const { host } = hostWith(base());
    const input = {
      jobId: "job_1",
      title: "Extra point",
      why: "Asked on site",
      askedBy: "customer",
      lines: [
        { description: "Power point", quantity: 1 },
        { description: "Cable", quantity: 5 },
      ],
      requestId: "req-var-0001",
    };
    const out = await host.runTool<{ variationId: string; lineIds: string[] }>(
      "proposeVariation",
      input,
      { caller: CREW },
    );
    expect(rowOf(host, VARIATION, out.variationId)).toMatchObject({
      job: "job_1",
      proposedBy: "usr_crew",
      requestKey: "variation:job_1:req-var-0001",
    });
    expect(out.lineIds).toHaveLength(2);
    expect(rowOf(host, LINE, out.lineIds[0] as string)).toMatchObject({
      kind: "variation",
      variation: out.variationId,
    });
    const again = await host.runTool<{ variationId: string; lineIds: string[]; existing: boolean }>(
      "proposeVariation",
      input,
      { caller: CREW },
    );
    expect(again).toEqual({ ...out, existing: true });
  });

  it("approveVariation and declineVariation ask the host to record the office's decision; withdrawVariation withdraws", async () => {
    for (const [tool, to] of [
      ["approveVariation", "approved"],
      ["declineVariation", "declined"],
      ["withdrawVariation", "withdrawn"],
    ] as const) {
      const asked: Record<string, unknown>[] = [];
      const { host } = hostWith(
        { [VARIATION]: [{ id: "var_1", job: "job_1", state: "proposed" }] },
        undefined,
        {
          // The host's part (ADR 0753): the acceptance, the move and the copy, in one write.
          "agreement.record.office": (input) => {
            asked.push(input);
            const row = host.records.get(VARIATION)?.get("var_1") as Record<string, unknown>;
            Object.assign(row, { state: to, decidedBy: "office", decidedByName: "Admin" });
            return { acceptanceId: "rac_1", decision: input.decision };
          },
        },
      );
      const out = await host.runTool<{ state: string }>(
        tool,
        tool === "withdrawVariation"
          ? { variationId: "var_1" }
          : { variationId: "var_1", note: "On the phone" },
      );
      expect(rowOf(host, VARIATION, "var_1").state, tool).toBe(to);
      expect(out.state, tool).toBe(to);
      if (tool !== "withdrawVariation") {
        expect(asked).toEqual([
          {
            object: VARIATION,
            id: "var_1",
            decision: to === "approved" ? "accepted" : "declined",
            note: "On the phone",
          },
        ]);
      }
    }
  });
});

describe("the customer's approval and sign-off on the business's phone (step 4)", () => {
  const started: Record<string, unknown>[] = [];
  const handoverOp = {
    "agreement.record.handover": (input: Record<string, unknown>) => {
      // As the host: a variation is approved on the phone only by the customer, confirmed.
      if (input.object === VARIATION && input.customerPresent !== true) {
        throw new ExtensionToolError("forbidden", "Only the customer approves this on the phone.", {
          rule: "customer_only",
        });
      }
      started.push(input);
      return { handoverId: "rho_1", url: "https://desk.example.com/accept#t", endsAt: "later" };
    },
  };
  const rows = (job: Record<string, unknown>, extra: Rows = {}): Rows => ({
    ...base(),
    [JOB]: [{ ...base()[JOB]?.[0], ...job } as { id: string }],
    ...extra,
  });
  const refusedWith = async (call: Promise<unknown>) => {
    try {
      await call;
    } catch (error) {
      return (error as { details?: { rule?: string } }).details?.rule;
    }
    throw new Error("expected a refusal");
  };

  it("startApproval asks the host for the page once every line of a fixed-price job is priced", async () => {
    const variation = { id: "var_1", job: "job_1", state: "proposed" };
    const line = (unitPrice: number | null) => ({
      id: "ln_1",
      job: "job_1",
      variation: "var_1",
      kind: "variation",
      description: "Extra socket",
      quantity: 1,
      unitPrice,
      state: "draft",
    });
    const unpriced = hostWith(
      rows({}, { [VARIATION]: [variation], [LINE]: [line(null)] }),
      undefined,
      handoverOp,
    );
    expect(
      await refusedWith(
        unpriced.host.runTool("startApproval", { variationId: "var_1", customerPresent: true }),
      ),
    ).toBe("not_priced");
    // Time and materials: unpriced lines are charged at the job's rates.
    started.length = 0;
    const tm = hostWith(
      rows({ billing: "time_and_materials" }, { [VARIATION]: [variation], [LINE]: [line(null)] }),
      undefined,
      handoverOp,
    );
    const out = await tm.host.runTool("startApproval", {
      variationId: "var_1",
      customerPresent: true,
    });
    expect(out).toEqual({ url: "https://desk.example.com/accept#t", endsAt: "later" });
    expect(started).toEqual([{ object: VARIATION, id: "var_1", customerPresent: true }]);
    // Not confirmed (false or left out), the host refuses: only the customer approves.
    for (const input of [
      { variationId: "var_1", customerPresent: false },
      { variationId: "var_1" },
    ]) {
      expect(await refusedWith(tm.host.runTool("startApproval", input))).toBe("customer_only");
    }
    expect(started).toHaveLength(1);
    const lost = hostWith(
      rows({ status: "lost" }, { [VARIATION]: [variation], [LINE]: [line(10)] }),
      undefined,
      handoverOp,
    );
    expect(
      await refusedWith(
        lost.host.runTool("startApproval", { variationId: "var_1", customerPresent: true }),
      ),
    ).toBe("lost");
  });

  it("startSignOff needs the work done, no variation waiting and a job not signed off", async () => {
    const cases: [Record<string, unknown>, Rows, string][] = [
      [{}, {}, "no_work_done"],
      [{ workDone: "Rewired", signedOffAt: "2026-12-01T00:00:00.000Z" }, {}, "already_signed_off"],
      [
        { workDone: "Rewired" },
        { [VARIATION]: [{ id: "var_1", job: "job_1", state: "proposed" }] },
        "variation_waiting",
      ],
      [{ workDone: "Rewired", status: "lost" }, {}, "lost"],
    ];
    for (const [job, extra, rule] of cases) {
      const { host } = hostWith(rows(job, extra), undefined, handoverOp);
      expect(await refusedWith(host.runTool("startSignOff", { jobId: "job_1" })), rule).toBe(rule);
    }
    started.length = 0;
    const { host } = hostWith(
      rows(
        { workDone: "Rewired" },
        { [VARIATION]: [{ id: "var_1", job: "job_1", state: "approved" }] },
      ),
      undefined,
      handoverOp,
    );
    await host.runTool("startSignOff", { jobId: "job_1" });
    expect(started).toEqual([{ object: JOB, id: "job_1" }]);
  });

  it("writeWorkDone writes what was done", async () => {
    const { host } = hostWith(base());
    await host.runTool("writeWorkDone", { jobId: "job_1", workDone: "Rewired the kitchen" });
    expect(rowOf(host, JOB, "job_1").workDone).toBe("Rewired the kitchen");
  });

  it("declares the two record points, asked for each record", () => {
    const { host } = hostWith();
    const { job, variation } = host.manifest.objects;
    expect(variation?.agreements).toMatchObject({
      point: "variation",
      record: {
        customer: "job.customer",
        holds: { fields: ["title", "why", "askedBy"], lists: ["lines"] },
        onSite: "customer",
        office: true,
      },
    });
    expect(job?.agreements).toMatchObject({
      point: "signoff",
      record: { customer: "customer", holds: { fields: ["title", "workDone"] }, onSite: "present" },
    });
    expect(job?.agreements?.record?.decline).toBeUndefined();
  });
});

describe("what is unbilled", () => {
  const rows = [
    {
      job_id: "job_1",
      job_title: "Bathroom",
      billing: "fixed",
      line_id: "ln_1",
      kind: "estimate",
      description: "=Tiling, grout",
      quantity: 1.5,
      unit: "m2",
      unit_price: 33.33,
      amount: 5000,
    },
    {
      job_id: "job_1",
      job_title: "Bathroom",
      billing: "fixed",
      line_id: "ln_2",
      kind: "variation",
      description: "Niche",
      quantity: 1,
      unit_price: 250,
      amount: 25000,
      invoice: "inv_1",
    },
  ];

  it("unbilled is one statement, each job's total in integer minor units, truncation said", async () => {
    const { host, calls } = hostWith({}, () => ({ rows, truncated: true }));
    const out = await host.runTool<{
      jobs: { jobId: string; total: number }[];
      total: number;
      truncated: boolean;
    }>("unbilled", { jobId: "job_1" });
    expect(out.jobs).toEqual([expect.objectContaining({ jobId: "job_1", total: 30000 })]);
    expect(out.total).toBe(30000);
    expect(out.truncated).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.params).toEqual(["job_1"]);
    expect(calls[0]?.maxRows).toBe(500);
    const sql = String(calls[0]?.sql);
    expect(sql).toContain("l.state = 'approved'");
    expect(sql).toContain("l.kind IN ('estimate', 'variation')");
    expect(sql).toContain("l.kind IN ('labour', 'material')");
    expect(sql).toContain("l.invoice AS invoice");
  });

  it("unbilled marks a line a draft invoice holds", async () => {
    const { host } = hostWith({}, () => ({ rows, truncated: false }));
    const out = await host.runTool<{
      jobs: { lines: { lineId: string; status: string | null; onInvoice: string | null }[] }[];
    }>("unbilled", {});
    expect(out.jobs[0]?.lines.map((l) => [l.lineId, l.status, l.onInvoice])).toEqual([
      ["ln_1", null, null],
      ["ln_2", "on a draft invoice", "inv_1"],
    ]);
  });

  it("exportUnbilled writes a CSV whose cells are quoted and never formulas", async () => {
    const { host } = hostWith({}, () => ({ rows, truncated: false }));
    const out = await host.runTool<{ csv: string; lines: number; filename: string }>(
      "exportUnbilled",
      {},
    );
    expect(out.lines).toBe(2);
    expect(out.filename).toMatch(/^unbilled-all-\d{4}-\d{2}-\d{2}\.csv$/);
    const [header, first] = out.csv.split("\r\n");
    const second = out.csv.split("\r\n")[2];
    expect(header).toBe(
      "job_id,job,billing,line_id,kind,description,quantity,unit,unit_price,amount_minor,tax_code,item_code,status",
    );
    expect(first).toBe(`job_1,Bathroom,fixed,ln_1,estimate,"'=Tiling, grout",1.5,m2,33.33,5000,,,`);
    // A line a draft invoice holds says so (ADR 0757).
    expect(second).toBe(
      "job_1,Bathroom,fixed,ln_2,variation,Niche,1,,250,25000,,,on a draft invoice",
    );
  });
});

describe("the street address a maps app is given", () => {
  it("leaves a unit off the front of the line, and gives none for a lot", async () => {
    const { streetLine } = await import("../tools.ts");
    expect(streetLine("88 Placeholder Parade")).toBe("88 Placeholder Parade");
    expect(streetLine("Unit 4, 88 Placeholder Parade")).toBe("88 Placeholder Parade");
    expect(streetLine("Unit 4 88 Placeholder Parade")).toBe("88 Placeholder Parade");
    expect(streetLine("4/88 Placeholder Parade")).toBe("88 Placeholder Parade");
    expect(streetLine("Shop 2B, 10 Sample Road")).toBe("10 Sample Road");
    expect(streetLine("Lot 14, Wattle Rise estate")).toBeNull();
    expect(streetLine(null)).toBeNull();
  });
});

describe("work that is due again (test host)", () => {
  const typed = (): Rows => ({
    [VISIT_TYPE]: [
      { id: "vt_1", name: "Electrical" },
      { id: "vt_2", name: "Hot water service", dueAgainMonths: 12 },
    ],
  });

  it("adds whole months, on the last day of a short one", () => {
    expect(addMonths("2026-01-31T03:00:00.000Z", 1)).toBe("2026-02-28T03:00:00.000Z");
    expect(addMonths("2028-02-29T00:00:00.000Z", 12)).toBe("2029-02-28T00:00:00.000Z");
    expect(addMonths("2026-12-24T00:00:00.000Z", -12)).toBe("2025-12-24T00:00:00.000Z");
    expect(addMonths("2026-11-30T00:00:00.000Z", 3)).toBe("2027-02-28T00:00:00.000Z");
  });

  it("notes a service for each paid job that came due, asking only about types with months", async () => {
    const { host, calls } = hostWith(typed(), ({ sql }) => ({
      rows:
        sql === DUE_SQL
          ? [{ id: "job_9", customer: "per_1", closed_at: "2025-12-20T02:00:00.000Z" }]
          : [],
    }));
    const run = await host.runAutomation("servicesDue", {});
    expect(run.error).toBeNull();
    expect(run.undeclared).toEqual([]);
    expect(run.value).toEqual({ due: 1, booked: 0, skipped: 0 });
    expect(calls.filter((c) => c.sql === DUE_SQL).map((c) => (c.params as string[])[0])).toEqual([
      "vt_2",
    ]);
    expect(rowsOf(host, SERVICE)).toEqual([
      expect.objectContaining({
        title: "Hot water service due",
        customer: "per_1",
        workType: "vt_2",
        job: "job_9",
        dueOn: "2026-12-20",
      }),
    ]);
  });

  it("a visit booked marks that customer's services booked, and one marked already is no fault", async () => {
    const due = { [SERVICE]: [{ id: "srv_1", state: "due", customer: "per_1" }] };
    const seed: Rows = {
      [JOB]: [{ id: "job_2", title: "Service", customer: "per_1" }],
      [VISIT]: [{ id: "vis_1", job: "job_2" }],
      ...due,
    };
    const { host, calls } = hostWith(seed, () => ({ rows: [{ id: "srv_1", next_job: "job_2" }] }));
    const event = { record: { object: VISIT, id: "vis_1" } };
    const run = await host.runAutomation("serviceBooked", event);
    expect(run.error).toBeNull();
    expect(run.undeclared).toEqual([]);
    expect(run.value).toEqual({ booked: 1 });
    expect(calls[0]?.params).toEqual(["per_1"]);
    expect(rowOf(host, SERVICE, "srv_1")).toMatchObject({ state: "booked", nextJob: "job_2" });

    const raced = hostWith(seed, () => ({ rows: [{ id: "srv_1", next_job: "job_2" }] }), {
      "record.update": () => {
        throw new ExtensionToolError("conflict", "Moved meanwhile", {});
      },
    });
    const again = await raced.host.runAutomation("serviceBooked", event);
    expect(again.error).toBeNull();
    expect(again.value).toEqual({ booked: 0 });
  });

  it("keeps a deleted service as not needed, and leaves a booked one booked", async () => {
    const kept = async (state: string) => {
      const restored: unknown[] = [];
      const { host } = hostWith({ [SERVICE]: [{ id: "srv_1", state }] }, undefined, {
        "record.restore": (input) => restored.push(input),
        ...(state === "due"
          ? {}
          : {
              "record.update": () => {
                throw new ExtensionToolError("conflict", "Moved meanwhile", {});
              },
            }),
      });
      const run = await host.runAutomation("serviceDeleted", {
        record: { object: SERVICE, id: "srv_1" },
      });
      expect(run.error).toBeNull();
      expect(run.undeclared).toEqual([]);
      expect(restored).toEqual([{ object: SERVICE, id: "srv_1" }]);
      return rowOf(host, SERVICE, "srv_1").state;
    };
    expect(await kept("due")).toBe("notNeeded");
    expect(await kept("booked")).toBe("booked");
  });

  it("a service says what is due in its own words, and nobody writes them by hand", () => {
    const { journeySignals, messageBlanks, objects } = hostWith().host.manifest;
    expect(journeySignals?.serviceDue).toMatchObject({ object: "service", says: "title" });
    expect(messageBlanks?.service?.blanks.type?.field).toBe("workType.name");
    for (const field of ["title", "customer", "workType", "job", "dueOn"]) {
      expect(objects.service?.fields[field]?.readOnly, field).toBe(true);
    }
  });
});

describe("a booking from the website", () => {
  const booked = (sites: Rows[string] = [], job: Record<string, unknown> = {}): Rows => ({
    [JOB]: [
      {
        id: "job_1",
        title: "Book a plumber",
        customer: "per_1",
        source: "website",
        addressGiven: " 4 Sample Rd, Newtown ",
        ...job,
      },
    ],
    [SITE]: sites,
  });
  const made = async (seed: Rows) => {
    const { host } = hostWith(seed);
    const run = await host.runAutomation("bookingSite", {
      record: { object: JOB, id: "job_1" },
    });
    expect(run.error).toBeNull();
    expect(run.undeclared).toEqual([]);
    return { host, value: run.value };
  };

  it("makes the job's site from the address typed", async () => {
    const { host, value } = await made(booked());
    expect(value).toEqual({ made: true });
    const [site] = rowsOf(host, SITE) as Record<string, unknown>[];
    expect(site).toMatchObject({ line1: "4 Sample Rd, Newtown", customer: "per_1" });
    expect(rowOf(host, JOB, "job_1").site).toBe(site?.id);
  });

  it("uses the site this customer already has there, and nobody else's", async () => {
    const own = { id: "site_1", name: "Home", line1: "4 sample rd, newtown", customer: "per_1" };
    const known = await made(booked([own]));
    expect(known.value).toEqual({ made: false });
    expect(rowOf(known.host, JOB, "job_1").site).toBe("site_1");
    const other = await made(booked([{ ...own, customer: "per_2" }]));
    expect(other.value).toEqual({ made: true });
    expect(rowOf(other.host, JOB, "job_1").site).not.toBe("site_1");
  });

  it("knows a site the office made, its address in its parts, however the street is written", async () => {
    const office = {
      id: "site_1",
      name: "Rental",
      line1: "4 Sample Road",
      suburb: "Newtown",
      region: "NSW",
      postcode: "2042",
      customer: "per_1",
    };
    for (const addressGiven of [
      "4 Sample Rd, Newtown",
      "4 sample road newtown NSW 2042",
      "4 Sample Rd",
      "rental",
    ]) {
      const { host, value } = await made(booked([office], { addressGiven }));
      expect(value, addressGiven).toEqual({ made: false });
      expect(rowOf(host, JOB, "job_1").site, addressGiven).toBe("site_1");
    }
    // Another number, another suburb, or a flat at that address is another place.
    for (const addressGiven of [
      "14 Sample Rd, Newtown",
      "4 Sample Rd, Enmore",
      "2/4 Sample Rd, Newtown",
    ]) {
      const { host, value } = await made(booked([office], { addressGiven }));
      expect(value, addressGiven).toEqual({ made: true });
      expect(rowOf(host, JOB, "job_1").site, addressGiven).not.toBe("site_1");
    }
    const flat = await made(booked([{ ...office, line2: "Unit 2" }]));
    expect(flat.value).toEqual({ made: true });
  });

  it("chooses no site where two of the customer's fit, and the one whose suburb was typed", async () => {
    const two = [
      { id: "site_1", name: "A", line1: "4 Sample Rd", suburb: "Newtown", customer: "per_1" },
      { id: "site_2", name: "B", line1: "4 Sample Rd", suburb: "Enmore", customer: "per_1" },
    ];
    const unclear = await made(booked(two, { addressGiven: "4 Sample Rd" }));
    expect(rowOf(unclear.host, JOB, "job_1").site ?? null).toBeNull();
    expect(rowsOf(unclear.host, SITE)).toHaveLength(2);
    const clear = await made(booked(two, { addressGiven: "4 Sample Rd, Enmore" }));
    expect(rowOf(clear.host, JOB, "job_1").site).toBe("site_2");
  });

  it("leaves a site the office chose, and a booking with no address", async () => {
    const chosen = await made(booked([], { site: "site_9" }));
    expect(rowOf(chosen.host, JOB, "job_1").site).toBe("site_9");
    const none = await made(booked([], { addressGiven: null }));
    expect(rowsOf(none.host, SITE)).toEqual([]);
  });
});

describe("which site a typed address is", () => {
  const house = {
    name: "4 Sample Rd",
    line1: "4 Sample Rd",
    line2: null,
    suburb: "North Sydney",
    region: "NSW",
    postcode: "2060",
    country: "AU",
  };
  const flat = { ...house, line2: "Unit 2" };

  it.each(["4 Sample Rd", "4 sample road, North Sydney", "4 Sample Rd - North Sydney NSW 2060"])(
    "is the house for %s",
    (typed) => expect(isSiteTyped(typed, house)).toBe(true),
  );

  it.each(["4 Sample Rd, Sydney", "14 Sample Rd", "4 Sample Rd, Unit 2", "Sample Rd", "???"])(
    "is not the house for %s",
    (typed) => expect(isSiteTyped(typed, house)).toBe(false),
  );

  it("is a flat only where the flat was typed, though its site is named by its street line", () => {
    expect(isSiteTyped("4 Sample Rd", flat)).toBe(false);
    expect(isSiteTyped("4 Sample Rd, Unit 2, North Sydney", flat)).toBe(true);
    expect(isSiteTyped("Unit 2, 4 Sample Rd", flat)).toBe(true);
    expect(isSiteTyped("Unit 3, 4 Sample Rd", flat)).toBe(false);
    expect(isSiteTyped("beach house", { ...flat, name: "Beach House" })).toBe(true);
  });

  it("does not take a site's name for its address where the two are different places", () => {
    expect(isSiteTyped("12 Sample Rd", { ...house, name: "12 Sample Rd" })).toBe(false);
    expect(isSiteTyped("Shop 3", { ...house, name: "Shop 3" })).toBe(true);
  });

  it("finds what an earlier try made, even from words with nothing to compare", () => {
    expect(isSiteTyped("???", { name: "???", line1: "???" })).toBe(true);
  });
});
