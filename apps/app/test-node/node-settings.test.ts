// The Node host's settings (stage 68 step 7): the process environment, read once by the entry, as
// the role, the database and the `Env` vars; `connections` reserved for stage 73; the local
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
  it("is web, worker or all", () => {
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

  it("refuses connections, which is stage 73's, and anything else", () => {
    expect(() => parseRole("connections")).toThrow(/stage 73/);
    expect(() => parseRole("")).toThrow(/COS_ROLE must be one of web, worker, all/);
    expect(() => parseRole(undefined)).toThrow(/COS_ROLE/);
    expect(() => parseRole("runner")).toThrow(/COS_ROLE/);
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
});
