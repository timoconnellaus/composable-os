import { expect } from "vitest";
import { create, get, HOUR, holding, type Journey } from "./journey.ts";

/** A job comes in, a visit is booked with someone on it, and they finish it. */
export const jobs: Journey = async (host) => {
  const crew = holding(host, "crew");
  const job = await host.admin.call<{ jobId: string }>("x.jobs.enquire", {
    title: "Replace the back gate",
    customer: { firstName: "Jo", lastName: "Journey", mobile: "0400000001" },
    site: { line1: "1 Test Street", suburb: "Newtown", region: "NSW", postcode: "2042" },
  });
  const type = await create(host.admin, "jobs.visittype", { name: "Look and quote" });
  const starts = new Date(Date.now() + HOUR);
  const visit = await host.admin.call<{ visitId: string }>("x.jobs.bookVisit", {
    jobId: job.jobId,
    visitTypeId: type.id,
    starts: starts.toISOString(),
    ends: new Date(starts.getTime() + HOUR).toISOString(),
    crew: [{ staffId: crew.id, lead: true }],
  });
  expect(JSON.stringify(await crew.call("x.jobs.myVisits"))).toContain(visit.visitId);
  const at = { at: starts };
  await crew.call("x.jobs.markOnSite", { visitId: visit.visitId }, at);
  await crew.call("x.jobs.markDone", { visitId: visit.visitId }, at);
  expect((await get(host.admin, "jobs.visit", visit.visitId)).values.state).toBe("done");
};
