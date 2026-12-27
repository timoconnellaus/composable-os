// What the certificate screens work out for themselves: how a standing reads, when one ends that
// lasts so many months, and which group of the list a person is in.
import { describe, expect, it } from "vitest";
import {
  certificateGroups,
  lastDayOf,
  lastsWords,
  standingWords,
  whoNeeds,
} from "../client/index.ts";

const at = (state: Parameters<typeof standingWords>[0]["state"], until: string | null = null) =>
  standingWords({ state, until });

describe("certificates in words", () => {
  it("a standing says its date only when it has one", () => {
    expect(at("fine", "2027-03-03")).toBe("Good until 3 Mar 2027");
    expect(at("fine")).toBe("Good, no end date");
    expect(at("soon", "2027-03-03")).toBe("Runs out soon, 3 Mar 2027");
    expect(at("ran_out", "2027-03-03")).toBe("Ran out 3 Mar 2027");
    expect(at("missing")).toBe("Missing");
  });

  it("one that lasts a while ends the day before it began, and never on a day that isn't there", () => {
    expect(lastDayOf("2027-03-04", 36)).toBe("2030-03-03");
    expect(lastDayOf("2027-01-01", 12)).toBe("2027-12-31");
    expect(lastDayOf("2027-01-31", 1)).toBe("2027-02-28");
    expect(lastDayOf("2028-02-29", 12)).toBe("2029-02-28");
  });

  it("says how long in the largest whole unit", () => {
    expect([null, 1, 6, 12, 36].map(lastsWords)).toEqual([
      "Never runs out",
      "Lasts a month",
      "Lasts 6 months",
      "Lasts a year",
      "Lasts 3 years",
    ]);
  });

  it("names who needs it, three at most", () => {
    const kinds = ["A", "B", "C", "D"].map((name) => ({
      object: "k",
      objectLabel: "Kind",
      id: name,
      name,
      children: false,
    }));
    const needs = kinds.map((k) => ({ object: "k", id: k.id }));
    expect(whoNeeds({ needed: true, needs }, { kinds, roles: [] })).toBe(
      "Needed: A, B, C and 1 more",
    );
    expect(whoNeeds({ needed: false, needs: [] }, { kinds, roles: [] })).toBe(
      "Nobody needs it yet",
    );
  });

  it("puts a person where their worst certificate is; an optional one missing is nothing to do", () => {
    const one = (name: string, needed: boolean, state: "missing" | "fine" | "soon") => ({
      certificate: name,
      name,
      needed,
      state,
      until: null,
    });
    const groups = certificateGroups([
      {
        account: "1",
        name: "Ann",
        certificates: [one("a", true, "fine"), one("b", false, "missing")],
      },
      {
        account: "2",
        name: "Bo",
        certificates: [one("a", true, "soon"), one("b", true, "missing")],
      },
      { account: "3", name: "Cy", certificates: [] },
    ]);
    expect(groups.map((g) => [g.group, g.people.map((p) => p.name)])).toEqual([
      ["missing", ["Bo"]],
      ["fine", ["Ann"]],
      ["none", ["Cy"]],
    ]);
  });
});
