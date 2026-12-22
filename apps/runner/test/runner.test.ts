import { getMigrationLevel } from "@composable-os/db";
import { env } from "@composable-os/db/testing/env";
import { describe, expect, it } from "vitest";
import Runner from "../src/runner.ts";
import { executionContext } from "./execution-context.ts";

const runner = new Runner(executionContext(), env as unknown as Env);

describe("cos-runner RPC", () => {
  it("answers ping", async () => {
    const result = await runner.ping();
    expect(result).toMatchObject({ ok: true, worker: "cos-runner" });
    expect(Date.parse(result.time)).not.toBeNaN();
  });

  it("has the client's database at the baseline's version", async () => {
    expect((await getMigrationLevel(env.DB)).upToDate).toBe(true);
  });

  it("serves nothing over HTTP (it is reached over RPC)", async () => {
    const response = await runner.fetch(new Request("http://runner/anything"));
    expect(response.status).toBe(404);
  });
});
