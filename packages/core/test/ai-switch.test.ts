// The AI switch (ADR 1790) in the three places a call to a provider is decided: off, nothing is
// sent, with every provider configured; on, or not said, the call goes out.
import { describe, expect, it } from "vitest";
import {
  type ActingUser,
  AI_OFF_MESSAGE,
  aiOff,
  bedrockOn,
  createModelRunner,
  fakeModels,
  invoke,
  type MyPlaces,
  modelRunnerFromEnv,
} from "../src/index.ts";
import { judgeRoute } from "../src/judge/jev.ts";
import { fakeBedrock, fakeOpenAiServer, routedFetch, TEST_AWS_CREDENTIALS } from "./ai-helpers.ts";
import { context, createUser } from "./helpers.ts";

const runner = (COS_AI?: string) => {
  const bedrock = fakeBedrock(() => "OK");
  const server = fakeOpenAiServer(() => "OK");
  const models = createModelRunner({
    env: { AI_BEDROCK: "true", ...(COS_AI === undefined ? {} : { COS_AI }) },
    fakes: fakeModels(),
    awsCredentials: TEST_AWS_CREDENTIALS,
    fetch: routedFetch(bedrock.fetch, server.fetch),
  });
  return { models, bedrock };
};

const HELLO = [{ role: "user" as const, content: "Hello" }];

describe("COS_AI", () => {
  it("is on when not said, empty or on; anything else is off", () => {
    for (const value of [undefined, "", " ", "on", " ON "]) {
      expect(aiOff({ COS_AI: value }), String(value)).toBe(false);
    }
    for (const value of ["off", "Off", "false", "0", "of", "true"]) {
      expect(aiOff({ COS_AI: value }), value).toBe(true);
    }
  });

  it("off, a model call is refused and reaches no provider", async () => {
    const { models, bedrock } = runner("off");
    await expect(models.run("assistant.core", HELLO)).rejects.toThrow(AI_OFF_MESSAGE);
    expect(bedrock.calls).toHaveLength(0);
    const on = runner("on");
    await on.models.run("assistant.core", HELLO);
    expect(on.bedrock.calls).toHaveLength(1);
  });

  it("off, the deployment has no model runner, Bedrock or judge, whatever is configured", () => {
    const configured = { AI_BEDROCK: "true", TYPESAFE_API_KEY: "k" };
    expect(modelRunnerFromEnv({ ...configured, COS_AI: "off" })).toBeUndefined();
    expect(modelRunnerFromEnv({ AI_FAKE_MODEL: "true", COS_AI: "off" })).toBeUndefined();
    expect(modelRunnerFromEnv(configured)).toBeDefined();
    expect(bedrockOn({ ...configured, COS_AI: "off" })).toBe(false);
    expect(bedrockOn(configured)).toBe(true);
    expect(judgeRoute({ ...configured, COS_AI: "off" })).toMatchObject({
      ready: false,
      why: AI_OFF_MESSAGE,
    });
    expect(judgeRoute(configured).ready).toBe(true);
  });
});

describe("the menu (places.mine)", () => {
  const placesOf = (user: ActingUser, COS_AI?: string) =>
    invoke(
      "places.mine",
      {},
      context(user, COS_AI ? { aiEnv: { COS_AI } } : {}),
    ) as Promise<MyPlaces>;
  const PAGES = ["/assistant", "/settings/agents", "/settings/ai", "/settings/adjudicator"];
  const holdsAssistant = (answer: MyPlaces) =>
    JSON.stringify(answer.places).includes('"assistant"');

  it("off, holds no assistant, no Platform page about AI, and leaves their addresses out", async () => {
    const admin = await createUser("admin");
    const off = await placesOf(admin, "off");
    expect(off.leftOut).toEqual(expect.arrayContaining(PAGES));
    expect(off.platform.map((p) => p.route).filter((r) => PAGES.includes(r))).toEqual([]);
    expect(off.platform.length).toBeGreaterThan(0);
    expect(holdsAssistant(off)).toBe(false);

    const on = await placesOf(admin, "on");
    expect(on.leftOut.filter((r) => PAGES.includes(r))).toEqual([]);
    expect(on.platform.map((p) => p.route)).toEqual(expect.arrayContaining(PAGES.slice(1)));
    expect(await placesOf(admin)).toEqual(on);
  });
});
