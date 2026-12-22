// The residency statement (stage 71 step 6, criterion 14): it names every outside service that is
// on for a client, and nothing that is off. What we store stays in Sydney.
import { describe, expect, it } from "vitest";
import { invoke, outsideServices, resolveRoles, STORED_IN } from "../src/index.ts";
import { context, createUser } from "./helpers.ts";

const shipped = resolveRoles();
const services = (list: { service: string }[]) => list.map((s) => s.service);

describe("outsideServices", () => {
  it("names nothing when nothing outside is on", () => {
    expect(outsideServices({ roles: shipped, aiEnv: {}, video: false })).toEqual([]);
    // The stand-ins answer locally: nothing leaves.
    expect(
      outsideServices({ roles: shipped, aiEnv: { AI_FAKE_MODEL: "true" }, video: false }),
    ).toEqual([]);
  });

  it("names Bedrock's US profile with each role that uses it, and not a role kept in Sydney", () => {
    const list = outsideServices({ roles: shipped, aiEnv: { AI_BEDROCK: "true" }, video: false });
    expect(services(list)).toEqual(["Amazon Bedrock, US profile"]);
    const us = list[0];
    expect(us?.where).toBe("the United States");
    // The shipped text model has only a US profile; the embed model is called in Sydney.
    expect(us?.because).toContain("build");
    expect(us?.because).not.toContain("embed");
  });

  it("names a provider whose key the operator set, with the roles pointed at it", () => {
    const roles = resolveRoles({
      admin: { summarise: { provider: "openai", model: "gpt-4.1-mini" } },
    });
    const list = outsideServices({
      roles,
      aiEnv: { AI_BEDROCK: "true", AI_KEY_OPENAI: "set" },
      video: false,
    });
    const openai = list.find((s) => s.service === "OpenAI");
    expect(openai?.because).toContain("AI_KEY_OPENAI");
    expect(openai?.because).toContain("summarise");
    // A key set with no role on it is still named: the operator turned it on.
    const unused = outsideServices({
      roles: shipped,
      aiEnv: { AI_KEY_ANTHROPIC: "set" },
      video: false,
    });
    expect(unused).toEqual([
      expect.objectContaining({
        service: "Anthropic",
        because: expect.stringContaining("no role"),
      }),
    ]);
  });

  it("names AssemblyAI, the judge, Turnstile and Stream when each is on", () => {
    const list = outsideServices({
      roles: shipped,
      aiEnv: { AI_KEY_ASSEMBLYAI: "set", TYPESAFE_API_KEY: "set", TURNSTILE_SECRET_KEY: "set" },
      video: true,
    });
    expect(services(list)).toEqual([
      "AssemblyAI",
      "TypeSafe (the judge)",
      "Cloudflare Turnstile",
      "Cloudflare Stream",
    ]);
    expect(list[0]?.because).toContain("transcribe");
  });
});

describe("residency.get", () => {
  it("answers an admin with where the data is stored and what is on", async () => {
    const admin = await createUser("admin");
    const answer = await invoke(
      "residency.get",
      {},
      context(admin, { aiEnv: { AI_BEDROCK: "true", TURNSTILE_SECRET_KEY: "set" } }),
    );
    expect(answer.storedIn).toBe(STORED_IN);
    expect(services(answer.outside)).toEqual([
      "Amazon Bedrock, US profile",
      "Cloudflare Turnstile",
    ]);
  });

  it("is refused to a member, as forbidden", async () => {
    const member = await createUser("member");
    await expect(invoke("residency.get", {}, context(member))).rejects.toMatchObject({
      code: "forbidden",
    });
  });

  it("is a person's only: an admin's assistant, or an MCP client, is refused", async () => {
    const admin = await createUser("admin");
    for (const ctx of [
      context(admin, { actor: "assistant", origin: { surface: "assistant" } }),
      context(admin, { actor: "mcp", origin: { surface: "mcp" } }),
    ]) {
      await expect(invoke("residency.get", {}, ctx), ctx.actor).rejects.toMatchObject({
        code: "forbidden",
      });
    }
  });
});
