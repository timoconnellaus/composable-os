import {
  createJobsHooks,
  JOBS_HOOKS_CALL,
  type JobsOperations,
} from "@composable-os/pack-jobs/client";
import { Properties } from "../../../packs/jobs/blocks/jobs-properties/properties.tsx";
import { fakeClient, react } from "../src/fake.ts";

const site = (id: string, line1: string, suburb: string) => ({
  id,
  title: `${line1}, ${suburb}`,
  values: { name: `${line1}, ${suburb}`, line1, suburb },
});
const job = (id: string, siteId: string, organisation: string, status = "open") => ({
  id,
  title: id,
  values: { title: id, site: siteId, organisation, status },
});
const org = (id: string, name: string) => ({ id, title: name, values: { name } });

const sites = [
  site("s1", "3/41 Harbour Road", "Northside"),
  site("s2", "104 Mill Lane", "Easton"),
  site("s3", "12 Quarry Street", "Northside"),
  site("s4", "7 Orchard Way", "Westbrook"),
  site("s5", "2/18 Ferry Street", "Easton"),
  site("s6", "55 Station Road", "Westbrook"),
];
const organisations = [org("o1", "Riverbend Realty"), org("o2", "Ashgrove Property")];
const jobs = [
  job("j1", "s1", "o1"),
  job("j2", "s1", "o1"),
  job("j3", "s1", "o1", "won"),
  job("j4", "s2", "o1"),
  job("j5", "s2", "o1", "won"),
  job("j6", "s3", "o1", "won"),
  job("j7", "s4", "o2"),
  job("j8", "s4", "o2", "won"),
  job("j9", "s5", "o2"),
  job("j10", "s6", "o2", "won"),
];

// record.list answers the sites, the organisations, the work orders or the jobs, as its input asks.
const list = (input: unknown) => {
  const object = (input as { object: string }).object;
  return {
    items:
      object === "jobs.site"
        ? sites
        : object === "organisation"
          ? organisations
          : object === "jobs.order"
            ? []
            : jobs,
    nextCursor: null,
  };
};

const hooks = createJobsHooks(
  react,
  fakeClient<JobsOperations>(JOBS_HOOKS_CALL, { "record.list": list }),
);

export const width = 1024;

export default function Preview() {
  return <Properties jobs={hooks} />;
}
