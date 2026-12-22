// The titles of related records, asked for together. A list's relation cells and a picker's
// untitled choices each want one related record's title; asked one at a time, a page of 50
// bookings made 30 `record.get` calls on load (the gym sweep, 2026-12-22). Here the titles asked
// for in the same moment are read with one `record.list` per object (`id` in the ids), and an id
// the list does not answer (gone, not this person's, or an object the list does not take) is asked
// with `record.get` as before, so a gone record still fails the way its cell expects.
import type { QueryKey } from "@tanstack/react-query";
import { callOp } from "./operations.ts";
import { createTitleBatcher } from "./title-batcher.ts";

/** The app's batcher, over the operations. */
export const recordTitle = createTitleBatcher({
  list: async (object, ids) =>
    (
      await callOp("record.list", {
        object,
        filter: { field: "id", op: "in", value: ids },
        limit: ids.length,
      })
    ).items,
  get: (object, id) => callOp("record.get", { object, id }),
});

/**
 * A related record's title's query key: under `record.get`, so a record write refetches it
 * (invalidateAfterWrite's `record.` prefix), and apart from the whole record's own entry.
 */
export function recordTitleKey(object: string, id: string): QueryKey {
  return ["op", "record.get", { object, id, only: "title" }];
}
