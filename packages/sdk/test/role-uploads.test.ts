// A role that uploads (ADR 0834, amended 2026-12-23): the manifest carries it, and the contract
// refuses it on an extension with no file field, since nothing could take what its holder sent.
import { describe, expect, it } from "vitest";
import { defineExtension, defineTool, toManifest, validateManifest, z } from "../src/index.ts";

const attach = defineTool({
  description: "Fixture: puts a picture the caller uploaded on a record.",
  input: z.object({}),
  output: z.object({}),
  risk: "write",
  permission: "snaps:take",
  handler: () => ({}),
});

const pack = (picture: boolean) =>
  defineExtension({
    id: "snaps",
    version: "1.0.0",
    contractVersion: 1,
    permissions: { "snaps:take": { label: "Take pictures", description: "Fixture." } },
    roles: {
      taker: {
        label: "Picture taker",
        description: "Fixture: takes pictures.",
        permissions: ["snaps:take"],
        read: [],
        uploads: true,
      },
    },
    tools: { attach },
    objects: {
      snap: {
        label: "Snap",
        plural: "Snaps",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name" },
          ...(picture ? { picture: { type: "file", label: "Picture" } } : {}),
        },
      },
    },
  } as never);

const issues = (picture: boolean) =>
  validateManifest(toManifest(pack(picture))).issues.map((i) => `${i.path}: ${i.message}`);

describe("a role that uploads", () => {
  it("is carried by the manifest, for an extension with a file field", () => {
    expect(issues(true)).toEqual([]);
    expect(toManifest(pack(true)).roles?.taker?.uploads).toBe(true);
  });

  it("is refused where no object of the extension has a file field", () => {
    expect(issues(false)).toEqual([
      expect.stringContaining("roles.taker.uploads: A role that uploads needs an object"),
    ]);
  });
});
