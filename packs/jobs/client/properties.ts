// The Properties and Agencies lists (the trade screens drawn in design/apps/trade.figcraft):
// a property is a site (jobs.site) and an agency is the organisation that orders work at it (a
// job's organisation). Nothing here is kept: both lists are arranged from the host's answer to
// record.list on sites, jobs, work orders and organisations, so the host still decides what a
// person may read. A job counts as a work order when another business ordered it: it has an
// organisation, or a work order record (jobs.order) beside it.

import type { ListedRecord } from "./index.ts";

export const SITE_OBJECT = "jobs.site";
export const ORGANISATION_OBJECT = "organisation";

/** The most rows one read asks for: the host refuses more than 200 from record.list. */
export const PROPERTY_LIST_LIMIT = 200;

/** The sites by name, as record.list's input. */
export function sites(limit = PROPERTY_LIST_LIMIT) {
  return {
    object: SITE_OBJECT,
    sort: { field: "name", direction: "asc" as const },
    limit,
  };
}

/** Jobs open and closed, most recently changed first, as record.list's input. */
export function jobsAtSites(limit = PROPERTY_LIST_LIMIT) {
  return {
    object: "jobs.job",
    sort: { field: "updatedAt", direction: "desc" as const },
    limit,
  };
}

/** The organisations by name, as record.list's input. */
export function organisations(limit = PROPERTY_LIST_LIMIT) {
  return {
    object: ORGANISATION_OBJECT,
    sort: { field: "name", direction: "asc" as const },
    limit,
  };
}

const str = (x: unknown) => (typeof x === "string" && x.length ? x : null);
const ref = (x: unknown) =>
  str(x) ?? (x && typeof x === "object" && "id" in x ? str((x as { id: unknown }).id) : null);
/** A relation's own name, when the host answered the related record and not only its id. */
const named = (x: unknown) => {
  if (!x || typeof x !== "object") return null;
  const o = x as { title?: unknown; name?: unknown };
  return str(o.title) ?? str(o.name);
};

/** A property on the list: a site, the agency that orders work there and its work orders. */
export interface Property {
  id: string;
  /** How the office knows it: the site's name. */
  title: string;
  /** The street address on one line, or "" when the site has none. */
  address: string;
  /** The agency's id, or null when no business has ordered work there. */
  agency: string | null;
  /** Work orders at the site that are still open. */
  openWorkOrders: number;
  /** Every work order at the site the host listed. */
  workOrders: number;
}

/** The agencies' properties on the list, one group an agency. */
export interface PropertyGroup {
  /** The agency's id, or "none" for properties no business has ordered work at. */
  id: string;
  /** The agency's name, or "" when the host gave none. */
  agency: string;
  properties: Property[];
}

/** An agency on the Agencies list. */
export interface Agency {
  id: string;
  name: string;
  /** Sites it has ordered work at. */
  properties: number;
  openWorkOrders: number;
  workOrders: number;
}

interface JobAtSite {
  id: string;
  site: string | null;
  organisation: string | null;
  organisationName: string | null;
  open: boolean;
}

const jobAtSite = (record: ListedRecord): JobAtSite => ({
  id: record.id,
  site: ref(record.values.site),
  organisation: ref(record.values.organisation),
  organisationName: named(record.values.organisation),
  open: record.values.status === "open",
});

/** The jobs that another business ordered: with an organisation, or with a work order record. */
function workOrders(jobs: ListedRecord[], orders: ListedRecord[]): JobAtSite[] {
  const ordered = new Set(orders.flatMap((o) => ref(o.values.job) ?? []));
  return jobs.map(jobAtSite).filter((job) => job.organisation !== null || ordered.has(job.id));
}

/** Each organisation's name by its id: from the organisations listed, else from a job's answer. */
function agencyNames(jobs: JobAtSite[], listed: ListedRecord[]): Map<string, string> {
  const names = new Map<string, string>();
  for (const job of jobs)
    if (job.organisation && job.organisationName && !names.has(job.organisation))
      names.set(job.organisation, job.organisationName);
  for (const org of listed) {
    const name = str(org.values.name) ?? str(org.title);
    if (name) names.set(org.id, name);
  }
  return names;
}

const addressOf = (v: Record<string, unknown>) =>
  [str(v.line1), str(v.line2), str(v.suburb)].filter(Boolean).join(", ");

const byName = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });

/**
 * The properties from the host's answers: each site with its work orders counted, and the agency
 * of its most recently changed work order (the jobs come most recently changed first).
 */
export function propertiesOf(
  siteRecords: ListedRecord[],
  jobs: ListedRecord[],
  orders: ListedRecord[] = [],
): Property[] {
  const bySite = new Map<string, JobAtSite[]>();
  for (const job of workOrders(jobs, orders)) {
    if (!job.site) continue;
    bySite.set(job.site, [...(bySite.get(job.site) ?? []), job]);
  }
  return siteRecords.map((site) => {
    const at = bySite.get(site.id) ?? [];
    return {
      id: site.id,
      title: str(site.values.name) ?? str(site.title) ?? "",
      address: addressOf(site.values),
      agency: at.find((job) => job.organisation)?.organisation ?? null,
      openWorkOrders: at.filter((job) => job.open).length,
      workOrders: at.length,
    };
  });
}

/**
 * The properties under their agencies: agencies by name, each one's properties by name, and the
 * properties no business has ordered work at last. A group with no property is left out.
 */
export function propertyGroups(
  siteRecords: ListedRecord[],
  jobs: ListedRecord[],
  orders: ListedRecord[] = [],
  organisationRecords: ListedRecord[] = [],
): PropertyGroup[] {
  return groupProperties(
    propertiesOf(siteRecords, jobs, orders),
    agencyNames(jobs.map(jobAtSite), organisationRecords),
  );
}

/** Properties under their agencies, as `propertyGroups` orders them. */
export function groupProperties(
  properties: Property[],
  names: ReadonlyMap<string, string>,
): PropertyGroup[] {
  const groups = new Map<string, Property[]>();
  for (const property of properties) {
    const key = property.agency ?? "none";
    groups.set(key, [...(groups.get(key) ?? []), property]);
  }
  return [...groups]
    .map(([id, listed]) => ({
      id,
      agency: id === "none" ? "" : (names.get(id) ?? ""),
      properties: [...listed].sort((a, b) => byName(a.title, b.title)),
    }))
    .sort(
      (a, b) =>
        Number(a.id === "none") - Number(b.id === "none") ||
        byName(a.agency, b.agency) ||
        byName(a.id, b.id),
    );
}

/** What the list's search and switches ask for. */
export interface PropertyFilter {
  /** Words typed in the search box; a property must hold every one in its name or address. */
  search?: string;
  /** One agency's properties only. */
  agency?: string | null;
  /** Only properties with a work order still open. */
  openOnly?: boolean;
}

/** The properties a filter keeps, in the order given. */
export function filterProperties(properties: Property[], filter: PropertyFilter): Property[] {
  const words = (filter.search ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  return properties.filter((p) => {
    if (filter.agency && p.agency !== filter.agency) return false;
    if (filter.openOnly && p.openWorkOrders === 0) return false;
    const text = `${p.title} ${p.address}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

/**
 * The agencies from the host's answers, by name: every organisation that has ordered a job, with
 * the sites it ordered work at and its work orders counted. An organisation that has ordered
 * nothing is not an agency here, so a supplier or a customer's employer is left out.
 */
export function agenciesOf(
  jobs: ListedRecord[],
  orders: ListedRecord[] = [],
  organisationRecords: ListedRecord[] = [],
): Agency[] {
  const ordered = workOrders(jobs, orders);
  const names = agencyNames(jobs.map(jobAtSite), organisationRecords);
  const byAgency = new Map<string, JobAtSite[]>();
  for (const job of ordered) {
    if (!job.organisation) continue;
    byAgency.set(job.organisation, [...(byAgency.get(job.organisation) ?? []), job]);
  }
  return [...byAgency]
    .map(([id, listed]) => ({
      id,
      name: names.get(id) ?? "",
      properties: new Set(listed.flatMap((job) => job.site ?? [])).size,
      openWorkOrders: listed.filter((job) => job.open).length,
      workOrders: listed.length,
    }))
    .sort((a, b) => byName(a.name, b.name) || byName(a.id, b.id));
}
