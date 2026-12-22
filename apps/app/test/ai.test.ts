// In-app AI through cos-app's adapter (ADRs 0150-0156): without AI everything says so; with the
// local stand-ins (AI_FAKE_MODEL) Settings → AI tests a role, summaries generate, and the
// post-commit hook embeds new records so Similar records finds them. Keys never reach the database.

import type { Principal } from "@composable-os/auth";
import { env } from "@composable-os/db/testing/env";
import { describe, expect, it } from "vitest";
import { aiEnvView } from "../src/server/ai.ts";
import { runOperation } from "../src/server/operations.ts";
import { ensureAdmin } from "./helpers.ts";

const admin: Principal = {
  userId: "usr_01JC00000000000000000000A1",
  email: "ai-admin@example.com",
  name: "AI Admin",
  roles: [],
};

const fakeEnv = { ...env, AI_FAKE_MODEL: "true" };
// .dev.vars may set AI_FAKE_MODEL locally; "without AI" means it is off.
const noAiEnv = { ...env, AI_FAKE_MODEL: "" };

async function op<T = Record<string, unknown>>(
  name: string,
  input: unknown,
  e: typeof env = noAiEnv,
) {
  const result = await runOperation(e, admin, { name, input });
  if (!result.ok) throw new Error(`${name}: ${JSON.stringify(result.error)}`);
  return result.data as T;
}

describe("without AI", () => {
  it("Settings → AI explains, summaries are unavailable and search is full-text", async () => {
    await ensureAdmin(admin);
    const settings = await op<{
      configured: boolean;
      providers: { id: string; ready: boolean; reason: string | null }[];
    }>("ai.settings", {});
    expect(settings.configured).toBe(false);
    expect(settings.providers.find((p) => p.id === "bedrock")).toMatchObject({
      ready: false,
      reason: expect.stringMatching(/AI_BEDROCK/),
    });
    const test = await op<{ ok: boolean; error: string }>("ai.testRole", { role: "summarise" });
    expect(test).toMatchObject({ ok: false });
    expect(test.error).toMatch(/not configured/);
    const org = await op<{ id: string }>("organisation.create", { name: "Plain Org" });
    expect(
      await op("summary.get", { subject: { kind: "record", object: "organisation", id: org.id } }),
    ).toMatchObject({ status: "unavailable" });
    expect(await op("search.hybrid", { query: "plain" })).toMatchObject({ semantic: false });
    expect(await op("record.similar", { object: "organisation", id: org.id })).toMatchObject({
      status: "unavailable",
    });
  });
});

describe("with the local stand-ins", () => {
  it("tests a role, summarises a record and finds similar records after the post-commit drain", async () => {
    await ensureAdmin(admin);
    const test = await op<{ ok: boolean; model: string }>(
      "ai.testRole",
      { role: "summarise" },
      fakeEnv,
    );
    expect(test).toMatchObject({ ok: true, model: "fake" });

    const a = await op<{ id: string }>(
      "organisation.create",
      { name: "Solar Panels Co", industry: "Renewable energy" },
      fakeEnv,
    );
    const b = await op<{ id: string }>(
      "organisation.create",
      { name: "Sunny Solar", industry: "Renewable energy" },
      fakeEnv,
    );
    await op("organisation.create", { name: "Corner Bakery", industry: "Food" }, fakeEnv);
    const summary = await op<{ status: string; aiGenerated: boolean }>(
      "summary.generate",
      { subject: { kind: "record", object: "organisation", id: a.id } },
      fakeEnv,
    );
    expect(summary).toMatchObject({ status: "fresh", aiGenerated: true });

    // The post-commit hook drains in the background; poll briefly.
    let similar: { status: string; hits: { id: string }[] } = { status: "", hits: [] };
    for (let i = 0; i < 50; i++) {
      similar = await op("record.similar", { object: "organisation", id: a.id }, fakeEnv);
      if (similar.status === "ok" && similar.hits.some((h) => h.id === b.id)) break;
      await new Promise((r) => setTimeout(r, 50));
    }
    expect(similar.status).toBe("ok");
    expect(similar.hits[0]?.id).toBe(b.id);
  });

  it("Settings → AI warns while review shares the build model, and not once it has its own", async () => {
    await ensureAdmin(admin);
    type S = { roles: { role: string; warnings: string[] }[] };
    // The shipped defaults run review on Ergo, as build: not independent (stage 71).
    const plain = await op<S>("ai.settings", {}, fakeEnv);
    expect(plain.roles.find((r) => r.role === "review")?.warnings[0]).toMatch(/not independent/);
    const own = await op<S>(
      "ai.settings",
      {},
      {
        ...fakeEnv,
        AI_MODEL_ROLES: JSON.stringify({
          review: { provider: "bedrock", model: "amazon.nova-pro-v1:0" },
        }),
      },
    );
    expect(own.roles.find((r) => r.role === "review")?.warnings).toEqual([]);
  });

  it("shows which provider keys exist without exposing their values", () => {
    const view = aiEnvView({ AI_KEY_OPENAI: "sk-secret-value", AI_BEDROCK: "true" });
    expect(view).toEqual({ AI_KEY_OPENAI: "set", AI_BEDROCK: "true" });
  });
});
