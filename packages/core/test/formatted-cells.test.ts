// A time of day or a weekday in a CSV (ADR 0023, amended 2026-11-30; U14): the export writes it
// as a person reads it, and the import reads the same words back. A plain number still imports.
import { describe, expect, it } from "vitest";
import {
  FIELD_TYPE_REGISTRY,
  formattedCell,
  parseFormattedCell,
} from "../src/fields/field-types.ts";

describe("formatted CSV cells", () => {
  it("writes a time as HH:MM, the end of the day as 24:00, and a weekday by name", () => {
    expect(formattedCell("timeOfDay", 450)).toBe("07:30");
    expect(formattedCell("timeOfDayEnd", 1440)).toBe("24:00");
    expect(formattedCell("weekday", 1)).toBe("Monday");
    expect(formattedCell(undefined, 450)).toBeNull();
  });

  it("reads them back, and a number as before", () => {
    const parse = FIELD_TYPE_REGISTRY.number.csv.parse;
    expect(parse("07:30", { type: "number", label: "From", format: "timeOfDay" })).toBe(450);
    expect(parse("24:00", { type: "number", label: "Before", format: "timeOfDayEnd" })).toBe(1440);
    expect(parse("sunday", { type: "number", label: "Day", format: "weekday" })).toBe(7);
    expect(parse("540", { type: "number", label: "From", format: "timeOfDay" })).toBe(540);
    expect(parseFormattedCell("timeOfDay", "25:00")).toBeNull();
    expect(() => parse("soon", { type: "number", label: "From", format: "timeOfDay" })).toThrow();
  });
});
