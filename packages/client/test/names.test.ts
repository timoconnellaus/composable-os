// A name asked for in two boxes and kept as one: joined the same way everywhere, and divided again
// with every word kept.
import { describe, expect, it } from "vitest";
import { joinName, splitName } from "../src/index.ts";

describe("joinName", () => {
  it("trims each box and joins only the ones filled in", () => {
    expect(joinName(" Fixture ", " van Person ")).toBe("Fixture van Person");
    expect(joinName("Fixture", " ")).toBe("Fixture");
    expect(joinName("", "Person")).toBe("Person");
    expect(joinName(" ", "")).toBe("");
  });
});

describe("splitName", () => {
  const split = (whole: string, firstName?: string, lastName?: string) => {
    const name = splitName(whole, { firstName, lastName });
    return [name.firstName, name.lastName];
  };

  it("is the first word, then the rest", () => {
    expect(split(" Fixture  van Person ")).toEqual(["Fixture", "van Person"]);
    expect(split("Fixture")).toEqual(["Fixture", ""]);
    expect(split("")).toEqual(["", ""]);
  });

  it("divides where the known names say, whatever their capitals", () => {
    expect(split("Mary Ann Person", "Mary Ann")).toEqual(["Mary Ann", "Person"]);
    expect(split("fixture van person", undefined, "Van Person")).toEqual(["fixture", "van person"]);
    expect(split("Fixture Van Person", "Fixture", "Person")).toEqual(["Fixture Van", "Person"]);
    expect(split("Person", undefined, "Person")).toEqual(["", "Person"]);
  });

  it("keeps every word when the known names do not fit", () => {
    expect(split("Fixture Person", "Other")).toEqual(["Fixture", "Person"]);
    expect(split("Fixture Person", "Fix", "son")).toEqual(["Fixture", "Person"]);
  });

  it("does not take an email address for a name", () => {
    expect(split("fixture@example.com")).toEqual(["", ""]);
    expect(split("fixture@example.com", "Fixture")).toEqual(["Fixture", ""]);
  });
});
