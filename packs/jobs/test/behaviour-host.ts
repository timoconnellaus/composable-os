// A test host for the behaviour tests beside this file. The SDK's in-memory host keeps records and
// the `from` rule; the real host also keeps two rules these tests need, so this one fakes them on
// record.create: a person has one live place on a visit (a conflict whose rule is "unique"), and
// a person named in `busy` is on another shift (a conflict whose rule is "overlap", as the roster
// refuses a clash). Every call the pack makes is kept in `calls`.
import { createTestHost, ExtensionToolError } from "@composable-os/sdk/testing";
import extension from "../index.ts";

export const JOB = "jobs.job";
export const SITE = "jobs.site";
export const VISIT = "jobs.visit";
export const PLACE = "jobs.assignment";
export const LINE = "jobs.line";
export const ORDER = "jobs.order";
export const VISIT_TYPE = "jobs.visittype";
export const CREW_TEAM = "jobs.crewteam";
export const CREW_MEMBER = "jobs.crewmember";

export const OFFICE = { kind: "staff" as const, userId: "usr_office", name: "Olive Office" };
export const CREW = { kind: "staff" as const, userId: "usr_crew", name: "Ari Crew" };

export type Row = { id: string } & Record<string, unknown>;
export type Rows = Record<string, Row[]>;

export interface Options {
  /** Staff ids who are on another shift: putting one on a visit is refused as a clash. */
  busy?: string[];
  /** Refuse a clash only from this many places made (a later day of a booking of days). */
  busyAfter?: number;
  operations?: Record<string, (input: Record<string, unknown>) => unknown>;
}

export function behaviourHost(records: Rows = {}, options: Options = {}) {
  const calls: { operation: string; input: Record<string, unknown> }[] = [];
  let sequence = 0;
  let placesMade = 0;
  const host = createTestHost(extension, {
    records,
    operations: {
      "record.create": (input) => {
        calls.push({ operation: "record.create", input });
        const object = String(input.object);
        const values = input.values as Record<string, unknown>;
        const rows = tableOf(object);
        if (object === PLACE) {
          for (const row of rows.values()) {
            if (
              row.visit === values.visit &&
              row.staff === values.staff &&
              row.state === "booked"
            ) {
              throw new ExtensionToolError("conflict", "Already on this visit", {
                rule: "unique",
              });
            }
          }
          if (
            options.busy?.includes(String(values.staff)) &&
            placesMade >= (options.busyAfter ?? 0)
          ) {
            throw new ExtensionToolError("conflict", `${values.staff} is on another shift`, {
              rule: "overlap",
              staff: values.staff,
            });
          }
          placesMade += 1;
        }
        sequence += 1;
        const id = `rec_b${sequence}`;
        const local = object.slice("jobs.".length);
        const states = host.manifest.objects[local]?.states;
        const row: Row = {
          ...(states && values[states.field] == null ? { [states.field]: states.initial } : {}),
          ...values,
          id,
        };
        rows.set(id, row);
        const { id: _, ...rest } = row;
        return { object, id, title: null, values: rest, createdAt: null, updatedAt: null };
      },
      ...options.operations,
    },
  });
  function tableOf(object: string) {
    const all = host.records as Map<string, Map<string, Row>>;
    let rows = all.get(object);
    if (!rows) {
      rows = new Map();
      all.set(object, rows);
    }
    return rows;
  }
  const row = (object: string, id: string): Record<string, unknown> =>
    tableOf(object).get(id) ?? {};
  const rows = (object: string): Row[] => [...tableOf(object).values()];
  /** The writes the pack made (record.update is counted by the SDK host's own log). */
  const updates = () =>
    host.calls
      .filter((c) => c.operation === "record.update")
      .map((c) => c.input as Record<string, unknown>);
  return { host, calls, row, rows, updates };
}

export const base = (): Rows => ({
  [JOB]: [{ id: "job_1", title: "Rewire", site: "site_1", billing: "fixed", stage: "stg_1" }],
  [SITE]: [{ id: "site_1", name: "1 Example St", line1: "1 Example St", suburb: "Newtown" }],
  [VISIT_TYPE]: [
    { id: "vt_1", name: "Electrical", defaultMinutes: 90 },
    { id: "vt_bare", name: "Look and quote" },
  ],
});
