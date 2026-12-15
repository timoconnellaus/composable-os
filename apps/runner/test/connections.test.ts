// The connections process's own parts (stage 73 step 2): credentials sealed with the process's key
// and bound to where they are kept, one call at a time per connection, and the local call over a
// Unix socket. integrations.test.ts drives the process through core's port end to end.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { env } from "@composable-os/db/testing/env";
import { describe, expect, it } from "vitest";
import { connectionsProcess } from "../src/connections/gatekeepers.ts";
import { withConnectionLock } from "../src/connections/lock.ts";
import { newConnectionsKey, parseConnectionsKey, secretKey } from "../src/connections/seal.ts";
import { secretStore } from "../src/connections/store.ts";
import {
  connectionsBinding,
  serveConnections,
  socketTransport,
} from "../src/connections/transport.ts";
import { rawSql } from "./database.ts";
import { db, unique } from "./helpers.ts";

describe("credentials at rest", () => {
  it("are sealed: unreadable without the key, and only where they were sealed", async () => {
    const key = await secretKey(newConnectionsKey());
    const other = await secretKey(newConnectionsKey());
    const sealed = await key.seal("sk_live_secret", "single:conn_1:account:token");
    expect(sealed).not.toContain("sk_live_secret");
    expect(await key.open(sealed, "single:conn_1:account:token")).toBe("sk_live_secret");
    await expect(other.open(sealed, "single:conn_1:account:token")).rejects.toThrow();
    // Copied to another connection's row, it does not open.
    await expect(key.open(sealed, "single:conn_2:account:token")).rejects.toThrow();
  });

  it("are stored sealed in the client's schema", async () => {
    const key = await secretKey(newConnectionsKey());
    const id = unique("conn");
    const secrets = secretStore(db, key, "single", id, "account:");
    await secrets.put("token", "plain-token-value");
    const row = await rawSql.first<{ sealed: string }>(
      "SELECT sealed FROM core_connection_secret WHERE connection_id = ?",
      id,
    );
    expect(row?.sealed).toMatch(/^v1\./);
    expect(row?.sealed).not.toContain("plain-token-value");
    expect(await secrets.get("token")).toBe("plain-token-value");
    const otherKey = await secretKey(newConnectionsKey());
    await expect(
      secretStore(db, otherKey, "single", id, "account:").get("token"),
    ).rejects.toThrow();
  });

  it("the process refuses to start without its key", async () => {
    expect(() => parseConnectionsKey(undefined)).toThrow(/CONNECTIONS_KEY is not set/);
    expect(() => parseConnectionsKey("c2hvcnQ=")).toThrow(/32 bytes/);
    await expect(connectionsProcess(env as unknown as Env, "")).rejects.toThrow(/CONNECTIONS_KEY/);
  });
});

describe("one call at a time per connection", () => {
  it("serialises calls on one connection and runs others side by side", async () => {
    const id = unique("conn");
    const log: string[] = [];
    const call = (name: string, connectionId: string, ms: number) =>
      withConnectionLock(db, connectionId, async () => {
        log.push(`${name}:start`);
        await new Promise((resolve) => setTimeout(resolve, ms));
        log.push(`${name}:end`);
      });
    await Promise.all([call("a", id, 150), call("b", id, 10)]);
    // Whichever takes the lock first ends before the other starts.
    const first = log[0]?.split(":")[0];
    const second = first === "a" ? "b" : "a";
    expect(log).toEqual([`${first}:start`, `${first}:end`, `${second}:start`, `${second}:end`]);

    log.length = 0;
    await Promise.all([call("c", id, 150), call("d", unique("conn"), 10)]);
    expect(log.indexOf("d:end")).toBeLessThan(log.indexOf("c:end"));
  });

  it("a call made inside a call on the same connection does not wait on itself", async () => {
    const id = unique("conn");
    const inner = await withConnectionLock(db, id, () =>
      withConnectionLock(db, id, async () => "inner ran"),
    );
    expect(inner).toBe("inner ran");
  });
});

describe("the local call", () => {
  it("answers over a Unix socket, and a refusal arrives as an error with its words", async () => {
    const runnerEnv = env as unknown as Env;
    const process = await connectionsProcess(runnerEnv, newConnectionsKey(), async () => runnerEnv);
    const path = join(mkdtempSync(join(tmpdir(), "cos-connections-")), "connections.sock");
    const server = await serveConnections(process, path);
    try {
      const binding = connectionsBinding(socketTransport(path));
      const vendors = (await binding.availableVendors?.(null, "single")) as string[];
      expect(vendors).toContain("fake");
      expect(vendors).toContain("webhook");
      await expect(
        binding.disconnect?.({ connectionId: "not a connection id!" }, "single"),
      ).rejects.toThrow(/Not a connection id/);
    } finally {
      await server.close();
    }
  });
});
