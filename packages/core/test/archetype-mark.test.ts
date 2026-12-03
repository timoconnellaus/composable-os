// Stage 89 step 1 (ADR 1140): an object made with `adopt` carries the archetype's mark through
// install to `schema.objects`, its field map with it; an object written by hand has none. The
// host reads the mark only: the object's table and behaviours are what the manifest declares.
import { adopt, defineArchetype, defineExtension, toManifest } from "@composable-os/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import { coreRegistry, createInvoker, type ObjectInfo } from "../src/index.ts";
import { extId, reconcile } from "./extension-helpers.ts";
import { context, createUser } from "./helpers.ts";

const kept = defineArchetype({
  name: "kept",
  parts: ["holder", "from"],
  build: (_options: object, field) => ({
    fields: {
      [field("holder")]: { type: "relation", to: "person", label: "Holder" },
      [field("from")]: { type: "date", label: "From" },
    },
    calendar: { date: field("from") },
  }),
});

const ext = extId("arch");
const { invoke } = createInvoker(coreRegistry);

beforeAll(async () => {
  await reconcile(
    toManifest(
      defineExtension({
        id: ext,
        version: "1.0.0",
        contractVersion: 1,
        objects: {
          membership: adopt(kept({ fields: { holder: "person" } }), {
            label: "Membership",
            plural: "Memberships",
            titleField: "name",
            fields: { name: { type: "text", label: "Name" } },
            order: ["name", "person", "from"],
          }),
          note: {
            label: "Note",
            plural: "Notes",
            titleField: "name",
            fields: { name: { type: "text", label: "Name" } },
          },
        },
      }),
    ),
  );
});

describe("the archetype mark", () => {
  it("is on the adopted object in schema.objects, with its field map", async () => {
    const admin = await createUser("admin");
    const read = async (object: string) =>
      ((await invoke("schema.objects", { object }, context(admin))) as { objects: ObjectInfo[] })
        .objects[0];
    const membership = await read(`${ext}.membership`);
    expect(membership?.archetype).toEqual({ name: "kept", fields: { holder: "person" } });
    const own = new Set(["name", "person", "from"]);
    expect(membership?.fields.map((f) => f.name).filter((n) => own.has(n))).toEqual([
      "name",
      "person",
      "from",
    ]);
    expect(membership?.layouts.calendar).toEqual({ date: "from", end: null });
    expect((await read(`${ext}.note`))?.archetype).toBeNull();
  });
});
