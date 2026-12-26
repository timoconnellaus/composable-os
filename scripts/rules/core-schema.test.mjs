import assert from "node:assert/strict";
import { test } from "node:test";
import { differences, mappedColumns, typedColumns } from "./core-schema.mjs";

const map = mappedColumns("# a note\ntable\tcolumn\ncore_x\tid\ncore_x\tunits\ncore_guard\tid\n");
const types = (columns) =>
  typedColumns(
    "s.ts",
    `interface Kept { id: string }
     interface CoreXTable extends Kept { ${columns} }
     export interface CoreDatabase { core_x: CoreXTable; core_guard: { id: string }; rec_x: CoreXTable }`,
  );
const says = (columns) => differences("s.ts", map, types(columns)).map((d) => d.say);

test("types that match the map pass, a view beside them too", () => {
  assert.deepEqual(says("units: number;"), []);
});

test("refuses a column in one and not in the other, and a table left out", () => {
  assert.match(says("")[0], /core_x has no units/);
  assert.match(says("units: number; old: string;")[0], /core_x has old/);
  assert.match(differences("s.ts", map, new Map())[0].say, /no type for the table core_x/);
});
