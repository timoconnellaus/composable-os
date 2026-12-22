// The message store's behaviour (stage 72 step 2) on the in-memory store. The same cases run
// against PostgresMessageStore in packages/core (test/assistant-message-store.test.ts).
import { MemoryMessageStore } from "../src/index.ts";
import { describeMessageStore } from "./message-store-cases.ts";

describeMessageStore("in memory", async () => new MemoryMessageStore());
