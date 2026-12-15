// The Node host's settings (stage 68 step 7): the process environment, read once by the entry, as
// the role, the database and the `Env` vars; the connections process's key and socket (stage 73); the local
// sandbox refused outside development and tests (criterion 12, with step 10).

import { describe, expect, it } from "vitest";
import {
  DEFAULT_VARS,
  parseRole,
  readSettings,
  runsWorker,
  servesHttp,
} from "../src/node/settings.ts";

const base = { COS_ROLE: "all", DATABASE_URL: "postgres://u:p@127.0.0.1:1/cos" };

describe("the role a process runs", () => {
  it("is web, worker, all or connections", () => {
    expect(parseRole("connections")).toBe("connections");
    expect([servesHttp("connections"), runsWorker("connections")]).toEqual([false, false]);
    expect(parseRole("web")).toBe("web");
    expect(parseRole("worker")).toBe("worker");
    expect(parseRole(" all ")).toBe("all");
    expect([servesHttp("web"), servesHttp("worker"), servesHttp("all")]).toEqual([
      true,
      false,
      true,
    ]);
    expect([runsWorker("web"), runsWorker("worker"), runsWorker("all")]).toEqual([
      false,
      true,
      true,
    ]);
  });

  it("refuses anything else", () => {
    expect(() => parseRole("")).toThrow(/COS_ROLE must be one of web, worker, all, connections/);
    expect(() => parseRole(undefined)).toThrow(/COS_ROLE/);
    expect(() => parseRole("runner")).toThrow(/COS_ROLE/);
  });
});

describe("the connections process's settings (stage 73)", () => {
  const key = `${"a".repeat(43)}=`;
  it("gives the key only to the connections process, and keeps both out of Env", () => {
    const settings = readSettings({
      ...base,
      COS_ROLE: "connections",
      CONNECTIONS_KEY: key,
      COS_CONNECTIONS_SOCKET: "/run/cos/connections.sock",
    });
    expect(settings.connections).toEqual({ key, socket: "/run/cos/connections.sock" });
    expect(settings.vars.CONNECTIONS_KEY).toBeUndefined();
    expect(settings.vars.COS_CONNECTIONS_SOCKET).toBeUndefined();
    for (const role of ["web", "worker"]) {
      expect(() => readSettings({ ...base, COS_ROLE: role, CONNECTIONS_KEY: key })).toThrow(
        /connections process only/,
      );
    }
    expect(
      readSettings({ ...base, COS_ROLE: "web", COS_CONNECTIONS_SOCKET: "/s" }).connections,
    ).toEqual({ key: null, socket: "/s" });
  });

  it("refuses a connections process without its key or its socket", () => {
    expect(() => readSettings({ ...base, COS_ROLE: "connections", CONNECTIONS_KEY: key })).toThrow(
      /COS_CONNECTIONS_SOCKET/,
    );
    expect(() =>
      readSettings({ ...base, COS_ROLE: "connections", COS_CONNECTIONS_SOCKET: "/s" }),
    ).toThrow(/CONNECTIONS_KEY/);
  });
});

describe("the settings", () => {
  it("are the process environment over the Workers' declared defaults, without the host's own", () => {
    const settings = readSettings({
      ...base,
      PORT: "9090",
      COS_POOL_SIZE: "4",
      BETTER_AUTH_SECRET: "s".repeat(32),
      COS_PACKS: "bookings",
    });
    expect(settings).toMatchObject({
      role: "all",
      port: 9090,
      poolSize: 4,
      databaseUrl: base.DATABASE_URL,
    });
    expect(settings.vars).toMatchObject({
      ...DEFAULT_VARS,
      COS_DATABASE: "postgres",
      BETTER_AUTH_SECRET: "s".repeat(32),
      COS_PACKS: "bookings",
    });
    // The process's own settings are not part of `Env`.
    for (const name of ["COS_ROLE", "PORT", "DATABASE_URL", "COS_POOL_SIZE"]) {
      expect(settings.vars).not.toHaveProperty(name);
    }
  });

  it("refuses to start without a database, or with a pool size that is not a whole number", () => {
    expect(() => readSettings({ COS_ROLE: "web" })).toThrow(/DATABASE_URL/);
    expect(() => readSettings({ ...base, COS_POOL_SIZE: "0" })).toThrow(/COS_POOL_SIZE/);
    expect(() => readSettings({ ...base, PORT: "eighty" })).toThrow(/PORT/);
  });

  it("gives Better Auth the deployment's origin when it is not set", () => {
    expect(readSettings({ ...base, APP_ORIGIN: "https://crm.example" }).vars.BETTER_AUTH_URL).toBe(
      "https://crm.example",
    );
    expect(
      readSettings({
        ...base,
        APP_ORIGIN: "https://a.example",
        BETTER_AUTH_URL: "https://b.example",
      }).vars.BETTER_AUTH_URL,
    ).toBe("https://b.example");
  });

  it("reads the caller's address from the socket unless a trusted proxy's header is named", () => {
    expect(readSettings(base).callerAddressHeader).toBeNull();
    expect(
      readSettings({ ...base, COS_CALLER_ADDRESS_HEADER: "CloudFront-Viewer-Address" })
        .callerAddressHeader,
    ).toBe("cloudfront-viewer-address");
  });

  it("refuses the local sandbox outside development and tests", () => {
    expect(() => readSettings({ ...base, COS_SANDBOX: "local" })).toThrow(/only with NODE_ENV/);
    expect(() => readSettings({ ...base, COS_SANDBOX: "local", NODE_ENV: "production" })).toThrow(
      /only with NODE_ENV/,
    );
    expect(readSettings({ ...base, COS_SANDBOX: "local", NODE_ENV: "development" }).sandbox).toBe(
      "local",
    );
    expect(readSettings({ ...base, COS_SANDBOX: "local", NODE_ENV: "test" }).sandbox).toBe("local");
    expect(readSettings(base).sandbox).toBeNull();
    expect(() => readSettings({ ...base, COS_SANDBOX: "lambda" })).toThrow(/COS_SANDBOX/);
  });

  it("reads the deployment's sandbox: each client's function and version, and this process's door", () => {
    const fn = {
      ...base,
      COS_SANDBOX_FUNCTION_PREFIX: "composable-staging-sandbox",
      COS_SANDBOX_VERSIONS: JSON.stringify({ acme: "7", globex: "3" }),
      COS_SANDBOX_REGION: "ap-southeast-2",
      COS_SANDBOX_DOOR_ADDRESS: "10.0.1.20",
      COS_SANDBOX_DOOR_PORT: "8091",
    };
    const read = readSettings(fn);
    expect(read.sandbox).toBe("function");
    expect(read.sandboxFunction).toEqual({
      functionPrefix: "composable-staging-sandbox",
      versions: { acme: "7", globex: "3" },
      region: "ap-southeast-2",
      doorAddress: "10.0.1.20",
      doorPort: 8091,
    });
    expect(read.vars.COS_SANDBOX_DOOR_PORT).toBeUndefined();
    expect(read.vars.COS_SANDBOX_VERSIONS).toBeUndefined();
    expect(readSettings({ ...fn, COS_SANDBOX_VERSIONS: "" }).sandboxFunction?.versions).toEqual({});
    expect(() => readSettings({ ...fn, COS_SANDBOX_VERSIONS: "[1]" })).toThrow(
      /COS_SANDBOX_VERSIONS/,
    );
    expect(() => readSettings({ ...fn, COS_SANDBOX_VERSIONS: '{"acme":"$LATEST"}' })).toThrow(
      /published version/,
    );
    expect(() => readSettings({ ...fn, COS_SANDBOX_DOOR_PORT: "" })).toThrow(
      /needs COS_SANDBOX_DOOR_PORT/,
    );
    const conn = readSettings({
      ...fn,
      COS_SANDBOX_DOOR_PORT: undefined,
      COS_ROLE: "connections",
      CONNECTIONS_KEY: "k".repeat(64),
      COS_CONNECTIONS_SOCKET: "/run/cos/connections/connections.sock",
    });
    expect(conn.sandbox).toBeNull();
    expect(conn.sandboxFunction).toBeNull();
    expect(() => readSettings({ ...fn, COS_SANDBOX_FUNCTION_PREFIX: "a b" })).toThrow(
      /COS_SANDBOX_FUNCTION_PREFIX/,
    );
    expect(() => readSettings({ ...fn, COS_SANDBOX: "local", NODE_ENV: "development" })).toThrow(
      /not set together/,
    );
    expect(() => readSettings({ ...base, COS_SANDBOX: "function" })).toThrow(/COS_SANDBOX/);
    expect(readSettings(base).sandboxFunction).toBeNull();
  });

  it("reads the fleet's checks function and its published version, beside the sandbox (stage 69 step 8)", () => {
    const fn = {
      ...base,
      COS_SANDBOX_FUNCTION_PREFIX: "composable-staging-sandbox",
      COS_SANDBOX_REGION: "ap-southeast-2",
      COS_SANDBOX_DOOR_ADDRESS: "10.0.1.20",
      COS_SANDBOX_DOOR_PORT: "8091",
      COS_CHECKS_FUNCTION: "composable-staging-checks",
      COS_CHECKS_VERSION: "4",
    };
    const read = readSettings(fn);
    expect(read.checksFunction).toEqual({
      functionName: "composable-staging-checks",
      version: "4",
    });
    expect(read.vars.COS_CHECKS_FUNCTION).toBeUndefined();
    expect(read.vars.COS_CHECKS_VERSION).toBeUndefined();
    // A release with no checks image publishes no version: no checks function, and the tests say so.
    expect(readSettings({ ...fn, COS_CHECKS_VERSION: "" }).checksFunction).toBeNull();
    // Without a deployed sandbox there is no door for a check run to use.
    expect(
      readSettings({ ...base, COS_CHECKS_FUNCTION: "c", COS_CHECKS_VERSION: "4" }).checksFunction,
    ).toBeNull();
    expect(() => readSettings({ ...fn, COS_CHECKS_VERSION: "$LATEST" })).toThrow(
      /COS_CHECKS_VERSION/,
    );
    expect(() => readSettings({ ...fn, COS_CHECKS_FUNCTION: "a b" })).toThrow(
      /COS_CHECKS_FUNCTION/,
    );
  });
});
