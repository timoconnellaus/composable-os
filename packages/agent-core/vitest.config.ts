// agent-core's tests, in Node (stage 72 step 2, ADR 1310 decision 25). It touches no database:
// the message store's cases run here on the in-memory store and in packages/core on Postgres.
import { defineConfig } from "vitest/config";

export default defineConfig({ test: { include: ["test/**/*.test.ts"] } });
