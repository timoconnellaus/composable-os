// Issue #695: an approval card names each record the way the record's page does, never by its id.
// A queued change's read (`approval.get`, `approval.status`) carries `names`: the record it
// changes, the records its relations point at before and after, and the people it links, each as
// its page names it; a record the reader may not see, or one not made yet, has none.
import { beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, invoke, PendingApprovalError } from "../src/index.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, refusal, setPreset, unique } from "./helpers.ts";

const EXT = extId("nam");
const ITEM = `${EXT}.item`;
const VARIANT = `${EXT}.variant`;
const VISIT = `${EXT}.visit`;
let admin: ActingUser;

const ID_RE = /^[a-z]{2,4}_(?:pending_)?[0-9A-HJKMNP-TV-Z]{26}$/;

beforeAll(async () => {
  admin = await createUser("admin");
  await reconcile(
    manifest(EXT, {
      objects: {
        item: {
          label: "Item",
          plural: "Items",
          titleField: "name",
          fields: { name: { type: "text", label: "Name", required: true } },
        },
        variant: {
          label: "Variant",
          plural: "Variants",
          titleField: "name",
          fields: {
            name: { type: "text", label: "Name", required: true },
            item: { type: "relation", label: "Item", to: ITEM },
          },
        },
        // No title of its own: named after the person it is about, as its page names it.
        visit: {
          label: "Visit",
          plural: "Visits",
          titleField: "note",
          titleDefault: { from: ["person"] },
          fields: {
            note: { type: "text", label: "Note" },
            person: { type: "relation", label: "Person", to: "person" },
          },
        },
      },
    }),
  );
});

const mcp = () =>
  context(admin, {
    actor: "mcp",
    origin: { surface: "mcp", clientId: "c", clientName: "T", sessionId: unique("s") },
  });

async function create(object: string, values: Record<string, unknown>): Promise<string> {
  return ((await invoke("record.create", { object, values }, context(admin))) as { id: string }).id;
}

async function queued(
  name: "record.update" | "record.create",
  input: unknown,
): Promise<PendingApprovalError["pending"]> {
  await setPreset("cautious");
  try {
    const error = await refusal(invoke(name, input as never, mcp()));
    expect(error).toBeInstanceOf(PendingApprovalError);
    return (error as unknown as PendingApprovalError).pending;
  } finally {
    await setPreset("balanced");
  }
}

type Names = Record<string, string>;

describe("an approval names the records it shows (issue #695)", () => {
  it("names the record and its relation's records before and after", async () => {
    const tee = await create(ITEM, { name: "Club tee" });
    const hoodie = await create(ITEM, { name: "Club hoodie" });
    const variant = await create(VARIANT, { name: "Club tee, M", item: tee });
    const pending = await queued("record.update", {
      object: VARIANT,
      id: variant,
      values: { item: hoodie },
    });

    const set = (await invoke(
      "approval.get",
      { changeSetId: pending.changeSetId },
      context(admin),
    )) as { actions: { names: Names; preview: { diff: Record<string, unknown> }[] }[] };
    const names = set.actions[0]?.names ?? {};
    expect(names).toEqual({
      [variant]: "Club tee, M",
      [tee]: "Club tee",
      [hoodie]: "Club hoodie",
    });
    expect(Object.values(names).filter((n) => ID_RE.test(n))).toEqual([]);

    const status = (await invoke(
      "approval.status",
      { actionId: pending.actionId },
      context(admin),
    )) as { changeSets: { actions: { names: Names }[] }[] };
    expect(status.changeSets[0]?.actions[0]?.names).toEqual(names);
  });

  it("names an untitled record after what it is about, and a person by their name", async () => {
    const person = (await invoke(
      "person.create",
      { givenName: "Ada", familyName: unique("Lovelace") },
      context(admin),
    )) as { id: string; displayName: string };
    const visit = await create(VISIT, { person: person.id });
    const pending = await queued("record.update", {
      object: VISIT,
      id: visit,
      values: { person: null },
    });
    const set = (await invoke(
      "approval.get",
      { changeSetId: pending.changeSetId },
      context(admin),
    )) as { actions: { names: Names }[] };
    expect(set.actions[0]?.names).toEqual({
      [visit]: person.displayName,
      [person.id]: person.displayName,
    });
  });

  it("gives no name for a record not made yet: the card reads its own diff", async () => {
    const pending = await queued("record.create", {
      object: ITEM,
      values: { name: "Club cap" },
    });
    const set = (await invoke(
      "approval.get",
      { changeSetId: pending.changeSetId },
      context(admin),
    )) as { actions: { names: Names; preview: { id: string }[] }[] };
    expect(set.actions[0]?.preview[0]?.id).toContain("_pending_");
    expect(set.actions[0]?.names).toEqual({});
  });
});
