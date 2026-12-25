import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { MODEL_ID, modelIdsIn } from "./model-ids.mjs";

const count = (source) => modelIdsIn("packages/core/src/x.ts", source).length;

test("refuses a model's id", () => {
  assert.equal(count('const m = "gpt-5-mini";'), 1);
  assert.equal(count('call({ model: "us.anthropic.claude-x-1" });'), 1);
  assert.equal(count("const m = `@cf/meta/llama-4`;"), 1);
  assert.equal(count('const m = ["o3-mini", "openai/gpt-5", "claude-name-5-2"];'), 3);
  assert.equal(count('const m = "us.amazon.nova-pro-v1:0";'), 1);
  assert.equal(count('const m = ["x-ai/grok-4", "moonshotai/kimi-k2", "zai.glm-4.7"];'), 3);
  assert.equal(count('const m = ["command-r-plus", "codestral-latest", "whisper-1"];'), 3);
  assert.equal(count("const m = `gpt-${version}`;"), 1);
});

test("lets a role, a provider's name and a sentence through", () => {
  assert.equal(count('const m = modelFor("fast");'), 0);
  assert.equal(count('const provider = "deepseek"; // was gpt-4'), 0);
  assert.equal(count('const host = ["amazon.s3-region", "meta.data-key", "claude-desktop"];'), 0);
  assert.equal(count('const c = ["command-bar", "command-row"]; const d = `command-${id}`;'), 0);
  assert.equal(count('const help = "The deepseek-chat preset sets both roles.";'), 0);
});

test("knows every model the roles name, alone and behind a region", () => {
  const roles = new URL("../../packages/core/src/ai/roles.ts", import.meta.url);
  const ids = [...readFileSync(roles, "utf8").matchAll(/\bmodel: "([^"]+)"/g)].map((m) => m[1]);
  assert.ok(ids.length > 5, "roles.ts names its models another way: read them that way here");
  for (const id of ids) {
    assert.match(id, MODEL_ID);
    if (id.startsWith("amazon.")) assert.match(`us.${id}`, MODEL_ID);
  }
});
