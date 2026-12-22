import { describe, expect, it } from "vitest";
import {
  agenciesOf,
  filterProperties,
  jobsAtSites,
  organisations,
  PROPERTY_LIST_LIMIT,
  propertiesOf,
  propertyGroups,
  sites,
} from "../client/properties.ts";

const site = (id: string, name: string, more: Record<string, unknown> = {}) => ({
  id,
  title: name,
  values: { name, ...more },
});
const job = (
  id: string,
  siteId: string | null,
  organisation: unknown,
  status: "open" | "won" | "lost" = "open",
) => ({ id, title: id, values: { title: id, site: siteId, organisation, status } });
const order = (id: string, jobId: string) => ({ id, values: { job: jobId, number: id } });
const org = (id: string, name: string) => ({ id, title: name, values: { name } });

const SITES = [
  site("s1", "3/41 Harbour Road", { line1: "3/41 Harbour Road", suburb: "Northside" }),
  site("s2", "12 Mill Lane", { line1: "12 Mill Lane", suburb: "Easton" }),
  site("s3", "7 Quarry Street"),
  site("s4", "9 Orchard Way"),
];
const ORGS = [
  org("o1", "Riverbend Realty"),
  org("o2", "Ashgrove Property"),
  org("o3", "A supplier"),
];
const JOBS = [
  job("j1", "s1", "o1"),
  job("j2", "s1", "o1", "won"),
  job("j3", "s2", { id: "o2", title: "Ashgrove Property" }),
  job("j4", "s3", null),
  job("j5", "s4", null),
  job("j6", "s2", "o2"),
];

describe("the reads behind the Properties and Agencies lists", () => {
  it("never asks the host for more rows than record.list gives", () => {
    for (const input of [sites(), jobsAtSites(), organisations()])
      expect(input.limit).toBe(PROPERTY_LIST_LIMIT);
    expect(PROPERTY_LIST_LIMIT).toBeLessThanOrEqual(200);
    expect(sites().object).toBe("jobs.site");
  });
});

describe("a property's work orders", () => {
  it("counts the jobs a business ordered at the site, and those still open", () => {
    const [first, second] = propertiesOf(SITES, JOBS);
    expect(first).toMatchObject({ id: "s1", agency: "o1", workOrders: 2, openWorkOrders: 1 });
    expect(second).toMatchObject({ id: "s2", agency: "o2", workOrders: 2, openWorkOrders: 2 });
  });

  it("does not count a customer's own job as a work order", () => {
    const quarry = propertiesOf(SITES, JOBS).find((p) => p.id === "s3");
    expect(quarry).toMatchObject({ agency: null, workOrders: 0, openWorkOrders: 0 });
  });

  it("counts a job with a work order record even when it names no organisation", () => {
    const orchard = propertiesOf(SITES, JOBS, [order("w1", "j5")]).find((p) => p.id === "s4");
    expect(orchard).toMatchObject({ agency: null, workOrders: 1, openWorkOrders: 1 });
  });

  it("takes the agency of the most recently changed work order", () => {
    const moved = propertiesOf(SITES.slice(0, 1), [job("new", "s1", "o2"), job("old", "s1", "o1")]);
    expect(moved[0]?.agency).toBe("o2");
  });

  it("writes the address on one line and leaves it empty when the site has none", () => {
    const listed = propertiesOf(SITES, []);
    expect(listed[0]?.address).toBe("3/41 Harbour Road, Northside");
    expect(listed[2]?.address).toBe("");
  });
});

describe("the properties under their agencies", () => {
  it("orders agencies by name, properties by name, and those with no agency last", () => {
    const groups = propertyGroups(SITES, JOBS, [], ORGS);
    expect(groups.map((g) => [g.agency, g.properties.map((p) => p.id)])).toEqual([
      ["Ashgrove Property", ["s2"]],
      ["Riverbend Realty", ["s1"]],
      ["", ["s3", "s4"]],
    ]);
    expect(groups.at(-1)?.id).toBe("none");
  });

  it("names an agency from the job's answer when the organisations were not listed", () => {
    const groups = propertyGroups(SITES, JOBS);
    expect(groups.find((g) => g.id === "o2")?.agency).toBe("Ashgrove Property");
    expect(groups.find((g) => g.id === "o1")?.agency).toBe("");
  });

  it("has no groups when there are no sites", () => {
    expect(propertyGroups([], JOBS, [], ORGS)).toEqual([]);
  });
});

describe("the list's search and switches", () => {
  const all = propertiesOf(SITES, JOBS);

  it("keeps a property that holds every word typed, in its name or address", () => {
    expect(filterProperties(all, { search: "  mill EASTON " }).map((p) => p.id)).toEqual(["s2"]);
    expect(filterProperties(all, { search: "nowhere" })).toEqual([]);
    expect(filterProperties(all, { search: "" })).toHaveLength(4);
  });

  it("keeps one agency's properties, and only those with an open work order", () => {
    expect(filterProperties(all, { agency: "o1" }).map((p) => p.id)).toEqual(["s1"]);
    expect(filterProperties(all, { openOnly: true }).map((p) => p.id)).toEqual(["s1", "s2"]);
  });
});

describe("the agencies", () => {
  it("lists each organisation that ordered a job, by name, with its counts", () => {
    expect(agenciesOf(JOBS, [], ORGS)).toEqual([
      { id: "o2", name: "Ashgrove Property", properties: 1, openWorkOrders: 2, workOrders: 2 },
      { id: "o1", name: "Riverbend Realty", properties: 1, openWorkOrders: 1, workOrders: 2 },
    ]);
  });

  it("leaves out an organisation that has ordered nothing", () => {
    expect(agenciesOf(JOBS, [], ORGS).map((a) => a.id)).not.toContain("o3");
    expect(agenciesOf([], [], ORGS)).toEqual([]);
  });
});
