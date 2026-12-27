// The Class settings page stands in the settings list's place (stage 153, ADR 2132), so a setting
// this pack declares and the page leaves out could not be changed by anyone. And a class type's
// rules are left out of its Details, so each has a sentence on its own page.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CLASS_TYPE_RULES, CLASS_TYPE_WHO } from "../client/index.ts";
import bookings from "../index.ts";

const BLOCK = join(import.meta.dirname, "../blocks/bookings-settings");
const drawn = readdirSync(BLOCK)
  .filter((file) => file.endsWith(".tsx"))
  .map((file) => readFileSync(join(BLOCK, file), "utf8"))
  .join("\n");

describe("Class settings", () => {
  it("has every setting the pack declares", () => {
    const missing = Object.keys(bookings.settings ?? {}).filter(
      (name) => !new RegExp(`\\b${name}\\b`).test(drawn),
    );
    expect(missing).toEqual([]);
  });

  it("a class type's own rules are the ones its Details leaves to them", () => {
    const covers = bookings.screens?.classTypeRules?.record?.covers;
    expect([...(covers ?? [])].sort()).toEqual([...CLASS_TYPE_RULES, ...CLASS_TYPE_WHO].sort());
  });
});
