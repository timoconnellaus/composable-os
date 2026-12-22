// ADR 1420: a product may turn Build off (`build: false`, as the gym does). For a business of
// such a product the builder's chat answers as an address that does not exist, for its owner too,
// and the Assistant hands a design request to no Build. A product that leaves `build` out keeps
// both (build.test.ts).

import type { Principal } from "@composable-os/auth";
import {
  type AssistantEvent,
  BUILD_OFF_MESSAGE,
  PRODUCT_VAR,
  productHasBuild,
  resolveActingUser,
  setDeployedProduct,
} from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  type BuilderHttpEnv,
  handleBuildChat,
  handleBuildStop,
  handleBuildStream,
  handleBuildTurn,
} from "../src/server/build/http.ts";
import { rawSql } from "./database.ts";

const ORIGIN = "https://crm.test";
const appEnv = env as unknown as BuilderHttpEnv;

let n = 0;
async function owner(): Promise<Principal> {
  n += 1;
  const principal: Principal = {
    userId: `auth-build-off-${Date.now()}-${n}`,
    email: `build-off-${Date.now()}-${n}@example.com`,
    name: `Owner ${n}`,
    roles: [],
  };
  const user = await resolveActingUser(env.DB, principal);
  await rawSql.run("UPDATE core_user SET role = 'admin' WHERE id = ?", user.id);
  return principal;
}

const post = (path: string, body: unknown) =>
  new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN },
    body: JSON.stringify(body),
  });

const messageOf = async (response: Response) =>
  ((await response.json()) as { error: { message: string } }).error.message;

beforeEach(async () => {
  await setDeployedProduct({ [PRODUCT_VAR]: "gym" });
});
afterEach(async () => {
  await setDeployedProduct(null);
});

describe("a business whose product turns Build off", () => {
  it("has no builder's chat: every /api/build address answers 404, for its owner too", async () => {
    expect(productHasBuild()).toBe(false);
    const principal = await owner();
    const responses = [
      await handleBuildChat(appEnv, principal),
      await handleBuildTurn(
        post("/api/build/turn", { text: "Add a dashboard" }),
        appEnv,
        principal,
      ),
      await handleBuildStream(appEnv, principal, 0),
      await handleBuildStop(post("/api/build/chat/stop", {}), appEnv, principal),
    ];
    for (const response of responses) {
      expect(response.status).toBe(404);
      expect(await messageOf(response)).toBe(BUILD_OFF_MESSAGE);
    }
    // No turn was started and nothing was kept of the message.
    const kept = await rawSql.all<{ n: number }>(
      "SELECT (SELECT count(*)::int FROM core_build_message) + (SELECT count(*)::int FROM core_build_turn) AS n",
    );
    expect(kept[0]?.n).toBe(0);
  });

  it("gets no Build link from the Assistant for a design request", async () => {
    const { handleTurn } = await import("../src/server/assistant/http.ts");
    const principal = await owner();
    const response = await handleTurn(
      post("/api/assistant/turn", { text: "Change the design: add Projects to the menu" }),
      env as never,
      principal,
    );
    const reply = (await response.text())
      .split("\n\n")
      .map((frame) => frame.split("\n").find((l) => l.startsWith("data: ")))
      .filter((l): l is string => Boolean(l))
      .map((l) => JSON.parse(l.slice(6)) as AssistantEvent)
      .map((e) => (e.type === "text" ? e.delta : ""))
      .join("");
    expect(reply).not.toContain("/build");
    expect(reply).not.toContain("Open Build");
  });
});
