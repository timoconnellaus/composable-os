import { env, exports } from "cloudflare:workers";
import { getMigrationLevel } from "@composable-os/db";
import { describe, expect, it } from "vitest";

describe("cos-runner RPC", () => {
  it("answers ping", async () => {
    const result = await exports.default.ping();
    expect(result).toMatchObject({ ok: true, worker: "cos-runner" });
    expect(Date.parse(result.time)).not.toBeNaN();
  });

  it("has the client's database at the baseline's version", async () => {
    expect((await getMigrationLevel(env.DB)).upToDate).toBe(true);
  });

  it("serves nothing over HTTP (it is reached over RPC)", async () => {
    const response = await exports.default.fetch("http://runner/anything");
    expect(response.status).toBe(404);
  });
});
