// The Properties list (design/apps/trade.figcraft#42933): the sites the business works at, under
// the agency that orders work there, each with its work orders counted. All of it is the host's
// answer to record.list (sites, jobs, work orders, organisations) arranged by the Jobs client;
// the search and the two filters only narrow what was answered. It reads: adding a property waits
// on the fields the sheet asks for (landlord, tenant, getting in), which a site does not have yet,
// and the tenant, the landlord and repeat faults on a row wait on the same.
import type { JobsHooks, Property, PropertyGroup } from "@composable-os/pack-jobs/client";
import { filterProperties, groupProperties, propertiesOf } from "@composable-os/pack-jobs/client";
import { useState } from "react";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { SelectItem } from "../ui-select/select.tsx";
import { NoPropertiesView } from "./empty-view.tsx";
import { PropertiesView, type PropertiesViewQueueGroup } from "./view.tsx";

const ALL = "all";

// TODO-words
const counted = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The list's groups as the view draws them: one row a property, and nothing invented. */
export function propertyQueueGroups(groups: PropertyGroup[]): PropertiesViewQueueGroup[] {
  return groups.map((group) => ({
    id: group.id,
    // TODO-words
    agency: group.id === "none" ? "No agency" : group.agency,
    count: group.properties.length,
    workRows: group.properties.map((property, i) => ({
      id: property.id,
      title: property.title,
      line: property.address === property.title ? "" : property.address,
      fact1: counted(property.openWorkOrders, "open work order", "open work orders"),
      fact3: counted(property.workOrders, "work order", "work orders"),
      divider: i > 0,
      hasAttention: false,
    })),
  }));
}

/** Each agency that has a property, by name, for the filter. */
export function agencyChoices(
  properties: Property[],
  names: ReadonlyMap<string, string>,
): { id: string; name: string }[] {
  return groupProperties(properties, names)
    .filter((group) => group.id !== "none")
    .map((group) => ({ id: group.id, name: group.agency }));
}

/** The Properties list, from the host. */
export function Properties({
  jobs,
}: {
  jobs: Pick<JobsHooks, "useSites" | "useJobsAtSites"> &
    Partial<Pick<JobsHooks, "useOrders" | "useOrganisations">>;
}) {
  const sites = jobs.useSites();
  const atSites = jobs.useJobsAtSites();
  const orders = jobs.useOrders?.();
  const organisations = jobs.useOrganisations?.();
  const [search, setSearch] = useState("");
  const [agency, setAgency] = useState(ALL);
  const [openOnly, setOpenOnly] = useState(false);
  if (sites.isPending || atSites.isPending) return null;
  // TODO-words
  if (sites.error || atSites.error || !sites.data || !atSites.data)
    return <FieldError>We could not load the properties.</FieldError>;
  if (sites.data.items.length === 0)
    return <NoPropertiesView newPress={{ hidden: true }} buttonPress={{ hidden: true }} />;

  const all = propertiesOf(sites.data.items, atSites.data.items, orders?.data?.items ?? []);
  const names = new Map<string, string>();
  for (const job of atSites.data.items) {
    const org = job.values.organisation;
    if (org && typeof org === "object" && "id" in org) {
      const { id, title } = org as { id: unknown; title?: unknown };
      if (typeof id === "string" && typeof title === "string") names.set(id, title);
    }
  }
  for (const org of organisations?.data?.items ?? []) {
    const name = org.values.name;
    if (typeof name === "string" && name.length) names.set(org.id, name);
    else if (org.title) names.set(org.id, org.title);
  }
  const shown = filterProperties(all, {
    search,
    agency: agency === ALL ? null : agency,
    openOnly,
  });
  const choices = agencyChoices(all, names);
  const onSearch = (event: { target: { value: string } }) => setSearch(event.target.value);
  return (
    <>
      <PropertiesView
        pageCount={all.length}
        queueGroups={propertyQueueGroups(groupProperties(shown, names))}
        inputInput={{ value: search, onChange: onSearch }}
        count={all.length}
        agencySelect={{ value: agency, onValueChange: setAgency }}
        agencyOptions={
          <>
            {/* TODO-words */}
            <SelectItem value={ALL}>All agencies</SelectItem>
            {choices.map((choice) => (
              <SelectItem key={choice.id} value={choice.id}>
                {choice.name}
              </SelectItem>
            ))}
          </>
        }
        // Repeat faults need a fault on a job, which nothing records yet.
        count2={0}
        repeatFaultsPress={{ hidden: true }}
        count3={all.filter((p) => p.openWorkOrders > 0).length}
        openWorkOrdersPress={{ pressed: openOnly, onPressedChange: setOpenOnly }}
        // Adding a property waits on the sheet's fields (landlord, tenant, getting in).
        newPress={{ hidden: true }}
        buttonPress={{ hidden: true }}
        address=""
        agency4=""
        value=""
      />
      {shown.length === 0 && (
        <div className="flex flex-col items-center px-4 pb-8">
          {/* TODO-words */}
          <EmptyState className="w-128 max-w-full" title="No property matches" />
        </div>
      )}
    </>
  );
}
