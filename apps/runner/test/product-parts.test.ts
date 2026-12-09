// A product's parts at install (stage 91 step 4, Part E, ADR 1160): the switchable parts a
// client's product turns on, and those its additions (`COS_ADDITIONS`, `<pack>:<part>`) turn on,
// reach the install through the shipped list (`withParts`), so an addition turns a part on for
// that client only; a part the product retired stays on where the client has it on and is turned
// on for none anew. No shipped pack declares a switchable part yet, so a fixture pack does:
// `ptlists`, whose `waitlist` part is a tool and a field. Real Postgres and Worker Loader, through
// `installShippedExtensions` and `extension.install`.
import type { ActingUser, ExtensionHost, ShippedExtension } from "@composable-os/core";
import { installShippedExtensions, invokeByName, shippedFeatures } from "@composable-os/core";
import { jsonColumn } from "@composable-os/db";
import { beforeAll, describe, expect, it } from "vitest";
import { type ShippedSource, withParts } from "../src/extensions/shipped-list.ts";
import { call, context, createAdmin, db, extensionRow, host, refusal } from "./helpers.ts";

const PACK = "ptlists";
const files: Record<string, string> = {
  "index.ts": `import { defineExtension, defineTool, z } from "@composable-os/sdk";

export default defineExtension({
  id: "${PACK}",
  version: "1.0.0",
  contractVersion: 1,
  label: "Lists",
  objects: {
    item: {
      label: "Item",
      plural: "Items",
      titleField: "name",
      fields: { name: { type: "text", label: "Name" } },
    },
  },
  parts: {
    waitlist: {
      label: "Waiting lists",
      description: "An item may have people waiting for it.",
      switchable: true,
      fields: { item: { waiting: { type: "number", label: "Waiting" } } },
      tools: {
        joinWaitlist: defineTool({
          description: "Adds one to the people waiting for an item.",
          input: z.object({}),
          output: z.object({ ok: z.boolean() }),
          risk: "read",
          async handler() {
            return { ok: true };
          },
        }),
      },
    },
  },
});
`,
};

/** A product listing the fixture pack, turning on `features` and retiring `retired`. */
const product = (features: string[] = [], retired: string[] = []) => ({
  id: "lists",
  packs: [PACK],
  ...(features.length ? { features: { [PACK]: features } } : {}),
  ...(retired.length ? { retiredFeatures: { [PACK]: retired } } : {}),
});

/** The host as a client of `product` with these additions: its shipped list is `withParts`'s. */
function clientHost(shipped: ShippedSource[]): ExtensionHost {
  return new Proxy(host, {
    get(target, key, receiver) {
      if (key === "shipped") return async (): Promise<ShippedExtension[]> => shipped;
      if (key === "commitShipped") {
        return async (id: string) =>
          target.commit({
            id,
            files,
            message: `Shipped ${id}`,
            author: { name: "Release", email: "release@example.com" },
          });
      }
      const value = Reflect.get(target, key, receiver);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

const pack: ShippedSource = { id: PACK, version: "1.0.0", files };
const listFor = (additions: string | undefined, p: ReturnType<typeof product>) =>
  withParts([pack], additions === undefined ? {} : { COS_ADDITIONS: additions }, p);

async function installFor(additions: string | undefined, p = product()) {
  const results = await installShippedExtensions({
    db,
    host: clientHost(listFor(additions, p)),
  });
  expect(results).toEqual([{ id: PACK, outcome: expect.stringMatching(/installed|unchanged/) }]);
  const row = await extensionRow(PACK);
  return {
    features: jsonColumn(row.features) as string[],
    partsOn: jsonColumn(row.parts_on) as string[],
  };
}

let admin: ActingUser;

beforeAll(async () => {
  admin = await createAdmin();
});

describe("a client's parts (stage 91 step 4)", () => {
  it("are its product's and its additions', for that client only", () => {
    // The product turns nothing on: a client adding `ptlists:waitlist` has it, another has not.
    expect(listFor("other,ptlists:waitlist", product())[0]?.features).toEqual(["waitlist"]);
    expect(listFor("other", product())[0]?.features).toEqual([]);
    expect(listFor(undefined, product())[0]?.features).toEqual([]);
    // A product that turns it on gives it to every client of it.
    expect(listFor(undefined, product(["waitlist"]))[0]?.features).toEqual(["waitlist"]);
    // A client with no product: none set, so the install keeps what it had.
    expect(withParts([pack], { COS_ADDITIONS: "ptlists:waitlist" }, null)[0]).toEqual(pack);
  });

  it("turn the part on at install for the client that adds it, and an addition never turns one off", async () => {
    // A client without the addition: the pack installs with the part off.
    expect(await installFor("other")).toEqual({ features: [], partsOn: [] });
    expect((await refusal(call(admin, `x.${PACK}.joinWaitlist`, {}))).code).toBe(
      "unknown_operation",
    );
    // The same client adds the part (the operator widens COS_ADDITIONS): installed again, on.
    expect(await installFor("other,ptlists:waitlist")).toEqual({
      features: ["waitlist"],
      partsOn: ["waitlist"],
    });
    expect(await call(admin, `x.${PACK}.joinWaitlist`, {})).toEqual({ ok: true });
    // Nothing changed: the next run leaves it alone.
    const again = await installShippedExtensions({
      db,
      host: clientHost(listFor("other,ptlists:waitlist", product())),
    });
    expect(again).toEqual([{ id: PACK, outcome: "unchanged" }]);
  });

  it("keep a part the product retired where the client has it on, and give it to none anew", async () => {
    // The product turned it on, then retired it: this client had it on, so it stays on.
    expect(await installFor(undefined, product(["waitlist"]))).toMatchObject({
      partsOn: ["waitlist"],
    });
    expect(await installFor(undefined, product([], ["waitlist"]))).toEqual({
      features: ["waitlist"],
      partsOn: ["waitlist"],
    });
    expect(listFor(undefined, product([], ["waitlist"]))[0]).toMatchObject({
      features: [],
      retiredFeatures: ["waitlist"],
    });
    // A client that never had it on is not given it.
    expect(shippedFeatures({ features: [], retiredFeatures: ["waitlist"] }, [])).toEqual([]);
    expect(shippedFeatures({ features: [], retiredFeatures: ["waitlist"] }, ["waitlist"])).toEqual([
      "waitlist",
    ]);
    expect(shippedFeatures({}, ["waitlist"])).toBeNull();
    // An admin's install of the pack keeps it too (extension.install reads the same rule).
    await invokeByName(
      "extension.install",
      { id: PACK, shipped: true },
      context(admin, { extensionHost: clientHost(listFor(undefined, product([], ["waitlist"]))) }),
    );
    expect(jsonColumn((await extensionRow(PACK)).features)).toEqual(["waitlist"]);
  });
});
