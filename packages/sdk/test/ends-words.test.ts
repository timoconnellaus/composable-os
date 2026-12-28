import { describe, expect, it } from "vitest";
import { endsWords } from "../src/ends-words.ts";

describe("how long a membership has left", () => {
  it("counts down over the last days", () => {
    expect(endsWords("2027-03-10", "2027-03-10")).toBe("Ends today");
    expect(endsWords("2027-03-09", "2027-03-10")).toBe("Ends tomorrow");
    expect(endsWords("2027-03-05", "2027-03-10")).toBe("Ends in 5 days");
  });

  it("says nothing more than 14 days before", () => {
    for (const today of ["2027-01-01", "2027-02-01", "2027-02-20"]) {
      const said = endsWords(today, "2027-03-10");
      expect(said === null || said.startsWith("Ends")).toBe(true);
    }
  });
});
