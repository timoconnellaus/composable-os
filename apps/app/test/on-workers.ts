// The app's test files still on the Workers pool (stage 68 step 11, ADR 1310), each with the stage
// that replaces what it reaches; every other file runs in Node (vitest.node.config.ts). The
// Workers suite (vitest.config.ts) runs only these.
export const ON_WORKERS: Record<string, string> = {
  "test/assistant-agents.test.ts": "stage 72: the assistant's Durable Objects",
  "test/assistant-compaction.test.ts": "stage 72: the assistant's Durable Objects",
  "test/assistant-costs.test.ts": "stage 72: the assistant's Durable Objects",
  "test/assistant-memory.test.ts": "stage 72: the assistant's Durable Objects",
  "test/assistant-routines.test.ts": "stage 72: the assistant's Durable Objects",
  "test/assistant.test.ts": "stage 72: the assistant's Durable Objects",
  "test/voice.test.ts": "stage 72: voice on the assistant's Durable Object",
  "test/company-web.test.ts": "stage 97 step 4: a client web app on Cloudflare, bound to ClientApp",
  "test/company-web-media.test.ts":
    "stage 97 step 4: a client web app on Cloudflare, bound to ClientApp",
  "test/assistant-cards.test.ts": "stage 72: the assistant's Durable Objects",
  "test/build.test.ts": "stage 72: the builder's Durable Object",
  "test/build-point.test.ts": "stage 72: the builder's Durable Object",
  "test/client-binding.test.ts":
    "stage 97 step 4: a client web app on Cloudflare, bound to ClientApp",
  "test/public-limit.test.ts":
    "stage 97 step 4: a client web app on Cloudflare, bound to ClientApp",
  "test/live-room.test.ts": "stage 74: the live room's Durable Object",
};
