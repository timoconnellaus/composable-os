// Where the keys come from: the environment first, else the box's role through IMDSv2, kept until
// five minutes before they expire. The metadata service is faked at the fetch.
import { describe, expect, it } from "vitest";
import { AwsCredentialsError, awsCredentialProvider, awsFetch, IMDS_ORIGIN } from "../src/index.ts";

function fakeImds(expiration: string, calls: string[] = []) {
  let n = 0;
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push(`${init?.method ?? "GET"} ${url.replace(IMDS_ORIGIN, "")}`);
    const headers = new Headers(init?.headers);
    if (url.endsWith("/latest/api/token")) {
      expect(init?.method).toBe("PUT");
      expect(headers.get("x-aws-ec2-metadata-token-ttl-seconds")).toBe("21600");
      return new Response("imds-token");
    }
    expect(headers.get("x-aws-ec2-metadata-token")).toBe("imds-token");
    if (url.endsWith("/security-credentials/")) return new Response("cos-box\n");
    if (url.endsWith("/security-credentials/cos-box")) {
      n += 1;
      return Response.json({
        AccessKeyId: `ASIA${n}`,
        SecretAccessKey: "secret",
        Token: "session",
        Expiration: expiration,
      });
    }
    return new Response("not found", { status: 404 });
  }) as typeof fetch;
  return fetcher;
}

describe("awsCredentialProvider", () => {
  it("uses the environment's keys, and never calls the metadata service", async () => {
    const calls: string[] = [];
    const provider = awsCredentialProvider({
      env: { AWS_ACCESS_KEY_ID: "AKID", AWS_SECRET_ACCESS_KEY: "secret", AWS_SESSION_TOKEN: "t" },
      fetch: fakeImds("2026-12-15T01:00:00Z", calls),
    });
    expect(await provider()).toEqual({
      accessKeyId: "AKID",
      secretAccessKey: "secret",
      sessionToken: "t",
    });
    expect(calls).toEqual([]);
  });

  it("reads the box's role through IMDSv2 and keeps the keys until near their expiry", async () => {
    const calls: string[] = [];
    let clock = Date.parse("2026-12-15T00:00:00Z");
    const provider = awsCredentialProvider({
      fetch: fakeImds("2026-12-15T01:00:00Z", calls),
      now: () => clock,
    });
    const [a, b] = await Promise.all([provider(), provider()]);
    expect(a).toEqual({ accessKeyId: "ASIA1", secretAccessKey: "secret", sessionToken: "session" });
    expect(b).toEqual(a);
    expect(calls).toEqual([
      "PUT /latest/api/token",
      "GET /latest/meta-data/iam/security-credentials/",
      "GET /latest/meta-data/iam/security-credentials/cos-box",
    ]);
    clock = Date.parse("2026-12-15T00:54:00Z");
    expect((await provider()).accessKeyId).toBe("ASIA1");
    // Inside the last five minutes: fetched again.
    clock = Date.parse("2026-12-15T00:56:00Z");
    expect((await provider()).accessKeyId).toBe("ASIA2");
  });

  it("says there are no keys when nothing answers, and tries again next time", async () => {
    let up = false;
    const provider = awsCredentialProvider({
      fetch: (async (...args: Parameters<typeof fetch>) => {
        if (!up) throw new TypeError("fetch failed");
        return fakeImds("2099-01-01T00:00:00Z")(...args);
      }) as typeof fetch,
    });
    await expect(provider()).rejects.toBeInstanceOf(AwsCredentialsError);
    up = true;
    expect((await provider()).accessKeyId).toBe("ASIA1");
  });

  it("reads a fleet's credentials file before the box's role, and again near the keys' expiry", async () => {
    let clock = Date.parse("2026-12-15T00:00:00Z");
    const reads: string[] = [];
    let n = 0;
    const provider = awsCredentialProvider({
      env: { COS_AWS_CREDENTIALS_FILE: "/run/cos/aws/credentials.json" },
      now: () => clock,
      fetch: (() => {
        throw new Error("the metadata service is never called");
      }) as unknown as typeof fetch,
      readFile: async (path) => {
        reads.push(path);
        n += 1;
        return JSON.stringify({
          Version: 1,
          AccessKeyId: `ASIAFILE${n}`,
          SecretAccessKey: "s",
          SessionToken: "t",
          Expiration: "2026-12-15T01:00:00Z",
        });
      },
    });
    expect((await provider()).accessKeyId).toBe("ASIAFILE1");
    clock += 30 * 60_000;
    expect((await provider()).accessKeyId).toBe("ASIAFILE1");
    clock += 26 * 60_000;
    expect(await provider()).toEqual({
      accessKeyId: "ASIAFILE2",
      secretAccessKey: "s",
      sessionToken: "t",
    });
    expect(reads).toEqual(["/run/cos/aws/credentials.json", "/run/cos/aws/credentials.json"]);
  });

  it("refuses a credentials file with no keys in it", async () => {
    const provider = awsCredentialProvider({
      env: { COS_AWS_CREDENTIALS_FILE: "/x.json" },
      readFile: async () => "{}",
    });
    await expect(provider()).rejects.toThrow(/holds no keys/);
  });

  it("with the instance role off, only the environment's keys", async () => {
    const provider = awsCredentialProvider({ instanceRole: false, fetch: fakeImds("x") });
    await expect(provider()).rejects.toThrow(/AWS_ACCESS_KEY_ID/);
  });
});

describe("awsFetch", () => {
  it("signs with the provider's keys and sends through the given fetch", async () => {
    const sent: { url: string; init: RequestInit }[] = [];
    const response = await awsFetch(
      {
        service: "ses",
        region: "ap-southeast-2",
        credentials: async () => ({ accessKeyId: "AKID", secretAccessKey: "s" }),
        fetch: (async (url: string, init: RequestInit) => {
          sent.push({ url, init });
          return new Response("{}");
        }) as unknown as typeof fetch,
        now: () => new Date("2026-12-15T00:00:00Z"),
      },
      {
        method: "POST",
        url: "https://email.ap-southeast-2.amazonaws.com/v2/email/outbound-emails",
        headers: { "content-type": "application/json" },
        body: "{}",
      },
    );
    expect(response.ok).toBe(true);
    const headers = sent[0]?.init.headers as Record<string, string>;
    expect(headers.host).toBeUndefined();
    expect(headers.authorization).toMatch(
      /^AWS4-HMAC-SHA256 Credential=AKID\/20261215\/ap-southeast-2\/ses\/aws4_request, SignedHeaders=content-type;host;x-amz-date, Signature=[0-9a-f]{64}$/,
    );
    expect(sent[0]?.init.body).toBe("{}");
  });
});
