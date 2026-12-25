import { expect } from "vitest";
import type { Journey } from "./journey.ts";

/** A procedure everyone must read is published, and someone confirms they read it. */
export const knowledge: Journey = async ({ admin, staff }) => {
  const { id } = await admin.call<{ id: string }>("x.knowledge.draftProcedure", {
    title: "Locking up",
    notes: "Alarm on, then the back door.",
  });
  await admin.call("record.update", {
    object: "knowledge.procedure",
    id,
    values: { mustRead: { everyone: true } },
  });
  await admin.call("record.publish", { object: "knowledge.procedure", id });
  const before = await staff.call<{ toRead: { id: string }[] }>("x.knowledge.toRead");
  expect(before.toRead.map((p) => p.id)).toContain(id);
  await staff.call("x.knowledge.confirm", { id, version: 1 });
  const after = await staff.call<{ toRead: { id: string }[] }>("x.knowledge.toRead");
  expect(after.toRead.map((p) => p.id)).not.toContain(id);
};
