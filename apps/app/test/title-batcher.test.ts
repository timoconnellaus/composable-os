// The titles of related records, read together (src/lib/title-batcher.ts): one list per object
// for the titles asked in the same moment, and an id the list leaves out asked on its own.
import { describe, expect, it } from "vitest";
import { createTitleBatcher } from "../src/lib/title-batcher.ts";

function fake(known: Record<string, string>, { listFails = false } = {}) {
  const calls: string[] = [];
  const batcher = createTitleBatcher({
    list: async (object, ids) => {
      calls.push(`list ${object} ${ids.join(",")}`);
      if (listFails) throw new Error("refused");
      return ids.filter((id) => id in known).map((id) => ({ id, title: known[id] ?? null }));
    },
    get: async (object, id) => {
      calls.push(`get ${object} ${id}`);
      if (!(id in known)) throw new Error("not found");
      return { title: known[id] ?? null };
    },
  });
  return { batcher, calls };
}

describe("the title batcher", () => {
  it("reads the titles asked together with one list per object", async () => {
    const { batcher, calls } = fake({ c1: "Mobility", c2: "Handstands", t1: "Strength" });
    const titles = await Promise.all([
      batcher("bookings.class", "c1"),
      batcher("bookings.class", "c2"),
      batcher("bookings.class", "c1"),
      batcher("bookings.classtype", "t1"),
    ]);
    expect(titles).toEqual(["Mobility", "Handstands", "Mobility", "Strength"]);
    expect(calls.sort()).toEqual(["list bookings.class c1,c2", "list bookings.classtype t1"]);
  });

  it("asks an id the list left out on its own, and fails it when it is gone", async () => {
    const { batcher, calls } = fake({ c1: "Mobility" });
    const [found, gone] = await Promise.allSettled([
      batcher("bookings.class", "c1"),
      batcher("bookings.class", "gone"),
    ]);
    expect(found).toEqual({ status: "fulfilled", value: "Mobility" });
    expect(gone.status).toBe("rejected");
    expect(calls).toEqual(["list bookings.class c1,gone", "get bookings.class gone"]);
  });

  it("asks each on its own when the list is refused", async () => {
    const { batcher, calls } = fake({ p1: "Ada" }, { listFails: true });
    await expect(batcher("person", "p1")).resolves.toBe("Ada");
    expect(calls).toEqual(["list person p1", "get person p1"]);
  });
});
