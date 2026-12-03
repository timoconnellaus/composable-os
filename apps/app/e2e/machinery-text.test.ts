// Run with `node --test apps/app/e2e/machinery-text.test.ts` (Node strips the types).
import assert from "node:assert/strict";
import { test } from "node:test";
import { machineryText } from "./machinery-text.ts";

const rules = (text: string) => machineryText(text).map((f) => f.rule);

test("finds the machinery the owner kept pointing out", () => {
  assert.deepEqual(rules("Status: in_progress"), ["a key in snake_case"]);
  assert.deepEqual(rules("Reason: noShow"), ["a key in camelCase"]);
  assert.deepEqual(rules("Starts 2026-12-03T09:00:00Z"), ["a raw date"]);
  assert.deepEqual(rules('{"weekday": 3}'), ["JSON"]);
  assert.deepEqual(rules("Weekday 3"), ["a weekday as a number"]);
  assert.deepEqual(rules("Reminder 1440 minutes before"), [
    "minutes that read better as hours or days",
  ]);
  assert.deepEqual(rules("Total: NaN"), ["an empty value"]);
  assert.deepEqual(rules("(untitled)"), ["a placeholder name"]);
  assert.deepEqual(rules("Something went wrong"), ["a catch-all error"]);
  assert.deepEqual(rules("Person 3f2b1c4d-1a2b-4c3d-8e9f-0a1b2c3d4e5f"), ["an id"]);
  // From #569, which these rules missed at first:
  assert.deepEqual(rules("Paid from rec_01M8XK2Q9T7V"), ["an id"]);
  assert.deepEqual(rules("Day of the week 1"), ["a weekday as a number"]);
  assert.deepEqual(rules("Marked by (name)"), ["a field name with a technical suffix"]);
});

test("leaves ordinary words alone", () => {
  assert.deepEqual(
    machineryText("Wed 3 Dec, 9:00 am. Class runs 90 minutes. Booked on your iPhone."),
    [],
  );
  assert.deepEqual(machineryText("Day 1: Squat 3 × 5 at 100 kg. Rest 120 seconds."), []);
});
