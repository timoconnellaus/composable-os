// The extension workspace as rows (stage 68 step 3): the runner's workspace is the client's own
// schema, and in a builder's draft scope it is live's, as the one Durable Object was for both: a
// commit the builder makes on the preview copy is there at Publish (ADR 1091, build/extension.ts).

import { previewCopyOf } from "@composable-os/db/client-draft";
import { env } from "@composable-os/db/testing/env";
import { sql } from "kysely";
import { describe, expect, it } from "vitest";
import { extensionWorkspace } from "../src/runner.ts";
import { rawSql } from "./database.ts";

const author = { name: "Builder", email: "builder@example.com" };

describe("the runner's extension workspace", () => {
  it("keeps its versions in the client's schema", async () => {
    const { commit } = await extensionWorkspace(env).commit({
      id: "rowsone",
      files: { "index.ts": "export const one = 1;\n" },
      message: "One",
      author,
    });
    const row = await rawSql.first<{ head: string }>(
      "SELECT head FROM core_extension_source WHERE extension_id = ?",
      "rowsone",
    );
    expect(row?.head).toBe(commit);
  });

  it("is live's in a draft scope: a commit made there is live's, never the copy's", async () => {
    const copy = previewCopyOf(env);
    if (!copy) throw new Error("the runner's tests make a preview copy");
    await copy.fill();
    const draft = copy.environment<Env>();
    const { commit } = await extensionWorkspace(draft).commit({
      id: "rowsdraft",
      files: { "index.ts": "export const draft = 1;\n" },
      message: "From the draft",
      author,
    });
    expect((await extensionWorkspace(env).versions("rowsdraft"))[0]?.commit).toBe(commit);
    const { rows } = await sql<{ n: number | string }>`SELECT count(*) AS n
      FROM core_extension_source WHERE extension_id = 'rowsdraft'`.execute(draft.DB.query);
    expect(Number(rows[0]?.n)).toBe(0);
  });
});
