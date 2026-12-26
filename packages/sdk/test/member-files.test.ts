// Fields that hold a member's file (stage 150, ADR 2100): what the contract holds one to, and the
// test host attaching one the way the host does. Fixtures only.
import { describe, expect, it } from "vitest";
import { defineExtension, defineTool, toManifest, validateManifest, z } from "../src/index.ts";
import { createTestHost } from "../src/testing.ts";

const post = defineTool({
  description: "Fixture: a member's post, with a picture they sent.",
  input: z.object({ picture: z.string() }),
  output: z.object({ id: z.string() }),
  risk: "write",
  permission: "board:post",
  audiences: ["staff", "customer"],
  handler: async ({ picture }, ctx) => ({
    id: (
      await ctx.ops.call<{ id: string }>("record.create", {
        object: "board.post",
        values: { name: "Hello", picture },
      })
    ).id,
  }),
});

const pack = (over: { post?: object; letter?: object; picture?: object; proof?: object } = {}) =>
  defineExtension({
    id: "board",
    version: "1.0.0",
    contractVersion: 1,
    permissions: {
      modules: ["ops"],
      "board:post": { label: "Post", description: "Fixture." },
      "board:letters": { label: "Read letters", description: "Fixture." },
    },
    restricted: ["board:letters"],
    tools: { post },
    objects: {
      post: {
        label: "Post",
        plural: "Posts",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name" },
          picture: { type: "file", label: "Picture", members: "shared", ...over.picture },
        },
        signedIn: { read: ["name", "picture"] },
        ...over.post,
      },
      letter: {
        label: "Letter",
        plural: "Letters",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name" },
          person: { type: "relation", label: "Person", to: "person", required: true },
          proof: {
            type: "file",
            label: "Proof",
            members: "private",
            readers: "board:letters",
            ...over.proof,
          },
        },
        customer: { field: "person", read: ["name", "proof"], write: [] },
        ...over.letter,
      },
    },
  } as never);
const issues = (over?: Parameters<typeof pack>[0]) =>
  validateManifest(toManifest(pack(over))).issues.map((i) => `${i.path}: ${i.message}`);

describe("a field for a member's file", () => {
  it("is carried by the manifest", () => {
    const said = issues();
    expect(said.filter((issue) => /picture|proof/.test(issue))).toEqual([]);
    expect(toManifest(pack()).objects.letter?.fields.proof).toMatchObject({
      members: "private",
      readers: "board:letters",
    });
  });

  it("never has a public address, and is read by no AI", () => {
    expect(issues({ post: { public: { read: ["name", "picture"] } } })).toContainEqual(
      expect.stringContaining("no public address"),
    );
    expect(issues({ picture: { agentReads: "testEnvironment" } })).toContainEqual(
      expect.stringContaining("No AI reads a customer's file"),
    );
  });

  it("private names a restricted permission, and is read by nobody beside its person", () => {
    expect(issues({ proof: { readers: undefined } })).toContainEqual(
      expect.stringContaining("names who among the staff may open it"),
    );
    expect(issues({ proof: { readers: "board:post" } })).toContainEqual(
      expect.stringContaining("restricted permissions"),
    );
    expect(issues({ letter: { signedIn: { read: ["name", "proof"] } } })).toContainEqual(
      expect.stringContaining("its person's alone"),
    );
  });

  it("shared is on an object customers read", () => {
    expect(issues({ post: { signedIn: { read: ["name"] } } })).toContainEqual(
      expect.stringContaining("A shared file is on an object customers read"),
    );
  });
});

describe("the test host", () => {
  const customer = { caller: { kind: "customer" } } as const;
  it("attaches a customer's own picture, once", async () => {
    const host = createTestHost(pack());
    const picture = host.upload({ by: "customer", members: "shared" });
    const { id } = await host.runTool<{ id: string }>("post", { picture }, customer);
    expect(host.files.get(picture)?.attached).toEqual({
      object: "board.post",
      id,
      field: "picture",
    });
    await expect(host.runTool("post", { picture }, customer)).rejects.toThrow("upload it again");
  });

  it("refuses another's, a private one on a shared field, and a staff record file", async () => {
    const host = createTestHost(pack());
    for (const picture of [
      host.upload({ members: "shared" }),
      host.upload({ by: "customer", members: "private" }),
      host.upload({ by: "customer" }),
    ]) {
      await expect(host.runTool("post", { picture }, customer)).rejects.toThrow("upload it again");
    }
  });
});
