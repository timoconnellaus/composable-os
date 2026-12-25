import assert from "node:assert/strict";
import { test } from "node:test";
import { compare, count, lowered, tidy, total } from "./known-faults.mjs";

const small = { fault: "button 24 high" };

test("a view drawn in several states counts its worst, and a shared fault is its own place's", () => {
  const found = count([
    { where: "a", findings: [small, small] },
    { where: "a", findings: [small, { fault: "tab 39 wide", shared: "the staff shell" }] },
    { where: "b", findings: [] },
  ]);
  assert.deepEqual(found, {
    a: { "button 24 high": 2 },
    "the staff shell": { "tab 39 wide": 1 },
  });
  assert.equal(total(found), 3);
});

test("rows drawn by the same code count once", () => {
  const row = { ...small, made: "button.h-6<li" };
  const found = count([
    { where: "a", findings: [row, row, row, { ...small, made: "button<div" }] },
  ]);
  assert.deepEqual(found, { a: { "button 24 high": 2 } });
});

test("a known fault passes, one more of it fails, and so does a new kind or place", () => {
  const known = { a: { x: 2 } };
  assert.deepEqual(compare({ a: { x: 2 } }, known), { more: [], fewer: [] });
  assert.deepEqual(compare({ a: { x: 3 } }, known).more, [
    { where: "a", fault: "x", now: 3, was: 2 },
  ]);
  assert.deepEqual(
    compare({ a: { x: 2, y: 1 }, b: { x: 1 } }, known).more.map((at) => `${at.where} ${at.fault}`),
    ["a y", "b x"],
  );
});

test("a fixed fault has to come off the list, when every screen was read", () => {
  const known = { a: { x: 2 } };
  assert.deepEqual(compare({ a: { x: 1 } }, known).fewer, [
    { where: "a", fault: "x", now: 1, was: 2 },
  ]);
  assert.deepEqual(compare({}, known, { whole: false }).fewer, []);
});

test("--update takes fixed faults off and never adds one", () => {
  const drawn = new Set(["a", "b"]);
  const known = { a: { x: 2, y: 1 } };
  assert.deepEqual(lowered({ a: { x: 1 } }, known, drawn), { a: { x: 1 } });
  const after = lowered({ a: { x: 5, y: 1 }, b: { x: 1 } }, known, drawn);
  assert.equal(total(after), 3);
  assert.equal(compare({ a: { x: 5, y: 1 }, b: { x: 1 } }, after).more.length, 2);
});

test("--update lets a fault change its size or its file, one for one", () => {
  const known = { old: { "button 24 high": 1 } };
  assert.deepEqual(lowered({ old: { "button 28 high": 1 } }, known, new Set(["old"])), {
    old: { "button 28 high": 1 },
  });
  assert.deepEqual(lowered({ moved: { "button 24 high": 2 } }, known, new Set(["moved"])).moved, {
    "button 24 high": 1,
  });
});

test("a check whose last fault is fixed keeps its line, so --update still adds none", () => {
  const known = tidy({ "parts, light": lowered({}, { a: { x: 1 } }, new Set(["a"])) });
  assert.deepEqual(known, { "parts, light": {} });
  assert.equal(total(lowered({ a: { x: 1 } }, known["parts, light"], new Set(["a"]))), 0);
});
