import { describe, expect, it } from "vitest";
import { workOrderGroups } from "../client/index.ts";

const job = (id: string, stage: string | null, title = id) => ({
  id,
  title,
  values: { title, stage, status: "open" },
});
const stage = (id: string, name: string) => ({ id, title: name, values: { name } });

describe("the work orders list's groups", () => {
  it("puts the open jobs under their stages, in the stages' order, leaving empty stages out", () => {
    const groups = workOrderGroups(
      [job("j1", "s2"), job("j2", "s1"), job("j3", "s2")],
      [stage("s1", "Order received"), stage("s2", "Ready to book"), stage("s3", "Booked")],
    );
    expect(groups.map((g) => [g.label, g.jobs.map((j) => j.id)])).toEqual([
      ["Order received", ["j2"]],
      ["Ready to book", ["j1", "j3"]],
    ]);
  });

  it("puts a job whose stage the host did not list last", () => {
    const groups = workOrderGroups([job("j1", "gone"), job("j2", "s1")], [stage("s1", "New")]);
    expect(groups.map((g) => g.id)).toEqual(["s1", "gone"]);
  });
});
