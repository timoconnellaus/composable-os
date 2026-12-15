// agent-voice's tests, in Node (stage 72 step 6, ADR 1310 decision 25): the host runs a call in
// its web process, and nothing here touches a database.
import { defineConfig } from "vitest/config";

export default defineConfig({ test: { include: ["test/**/*.test.ts"] } });
