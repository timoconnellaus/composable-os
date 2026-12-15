// SigV4 against AWS's own test suite (aws-sig-v4-test-suite, the cases every SDK checks): the
// published signature for each, with the suite's keys, region, service and time.
import { describe, expect, it } from "vitest";
import { canonicalPath, signRequest } from "../src/index.ts";

const SUITE = {
  service: "service",
  region: "us-east-1",
  credentials: {
    accessKeyId: "AKIDEXAMPLE",
    secretAccessKey: "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY",
  },
  now: new Date("2015-08-30T12:36:00Z"),
};

const CREDENTIAL =
  "AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE/20150830/us-east-1/service/aws4_request";

describe("SigV4: AWS's test suite", () => {
  it.each([
    [
      "get-vanilla",
      { method: "GET", url: "https://example.amazonaws.com/" },
      "host;x-amz-date",
      "5fa00fa31553b73ebf1942676e86291e8372ff2a2260956d9b8aae1d763fbf31",
    ],
    [
      "post-vanilla",
      { method: "POST", url: "https://example.amazonaws.com/" },
      "host;x-amz-date",
      "5da7c1a2acd57cee7505fc6676e4e544621c30862966e37dddb68e92efbe5d6b",
    ],
    [
      "get-vanilla-query-order-key-case",
      { method: "GET", url: "https://example.amazonaws.com/?Param2=value2&Param1=value1" },
      "host;x-amz-date",
      "b97d918cfa904a5beff61c982a1b6f458b799221646efd99d3219ec94cdf2500",
    ],
    [
      "get-vanilla-query",
      { method: "GET", url: "https://example.amazonaws.com/?Param1=value1" },
      "host;x-amz-date",
      "a67d582fa61cc504c4bae71f336f98b97f1ea3c7a6bfe1b6e45aec72011b9aeb",
    ],
    [
      "post-x-www-form-urlencoded",
      {
        method: "POST",
        url: "https://example.amazonaws.com/",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: "Param1=value1",
      },
      "content-type;host;x-amz-date",
      "ff11897932ad3f4e8b18135d722051e5ac45fc38421b1da7b9d196a0fe09473a",
    ],
  ])("%s", async (_name, request, signedHeaders, signature) => {
    const headers = await signRequest({ ...SUITE, ...request });
    expect(headers.authorization).toBe(
      `${CREDENTIAL}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    );
    expect(headers["x-amz-date"]).toBe("20150830T123600Z");
    expect(headers.host).toBe("example.amazonaws.com");
  });

  it("signs a body given as bytes as it signs the same text", async () => {
    const request = { method: "POST", url: "https://example.amazonaws.com/" };
    const text = await signRequest({ ...SUITE, ...request, body: "Param1=value1" });
    const raw = await signRequest({
      ...SUITE,
      ...request,
      body: new TextEncoder().encode("Param1=value1"),
    });
    expect(raw.authorization).toBe(text.authorization);
  });

  it("signs and sends the session token of temporary keys", async () => {
    const headers = await signRequest({
      ...SUITE,
      method: "GET",
      url: "https://example.amazonaws.com/",
      credentials: { ...SUITE.credentials, sessionToken: "TOKEN" },
    });
    expect(headers["x-amz-security-token"]).toBe("TOKEN");
    expect(headers.authorization).toContain("SignedHeaders=host;x-amz-date;x-amz-security-token,");
  });

  it("encodes the sent path again: a model id's colon is signed as %253A", () => {
    expect(
      canonicalPath(`/model/${encodeURIComponent("amazon.titan-embed-text-v2:0")}/invoke`),
    ).toBe("/model/amazon.titan-embed-text-v2%253A0/invoke");
    expect(canonicalPath("/")).toBe("/");
    expect(canonicalPath("/v2/email/outbound-emails")).toBe("/v2/email/outbound-emails");
  });
});
