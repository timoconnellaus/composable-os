// The caller's address behind CloudFront (stage 70): its viewer header is `address:port`, and the
// port is not part of the address.
import type { IncomingMessage } from "node:http";
import { describe, expect, it } from "vitest";
import {
  CLOUDFRONT_VIEWER_ADDRESS,
  callerAddressOf,
  toRequest,
  viewerAddress,
} from "../src/node/http.ts";

describe("CloudFront's viewer address", () => {
  it("drops the port, from IPv4 and from IPv6", () => {
    expect(viewerAddress("198.51.100.10:46532")).toBe("198.51.100.10");
    expect(viewerAddress("2001:db8:85a3::8a2e:370:7334:46532")).toBe(
      "2001:db8:85a3::8a2e:370:7334",
    );
    expect(viewerAddress("[2001:db8::1]:443")).toBe("2001:db8::1");
    expect(viewerAddress(undefined)).toBeNull();
  });

  it("is read from CloudFront's header only when that is the trusted one", () => {
    const req = {
      headers: { [CLOUDFRONT_VIEWER_ADDRESS]: "203.0.113.7:5000", "x-forwarded-for": "10.0.0.1" },
      socket: { remoteAddress: "10.1.1.1" },
    } as unknown as IncomingMessage;
    expect(callerAddressOf(req, CLOUDFRONT_VIEWER_ADDRESS)).toBe("203.0.113.7");
    expect(callerAddressOf(req, "x-forwarded-for")).toBe("10.0.0.1");
    expect(callerAddressOf(req, null)).toBe("10.1.1.1");
  });
});

describe("the request's scheme behind CloudFront", () => {
  const req = (headers: Record<string, string>) =>
    ({
      url: "/api/auth/sign-up/email",
      method: "GET",
      headers: { host: "a.staging.example.app", ...headers },
      socket: { remoteAddress: "10.0.0.5" },
    }) as unknown as IncomingMessage;

  it("takes CloudFront's forwarded scheme when CloudFront is the trusted proxy", () => {
    const request = toRequest(req({ "cloudfront-forwarded-proto": "https" }), {
      callerAddressHeader: CLOUDFRONT_VIEWER_ADDRESS,
    });
    expect(new URL(request.url).origin).toBe("https://a.staging.example.app");
  });

  it("ignores a forwarded scheme with no trusted proxy", () => {
    const request = toRequest(req({ "cloudfront-forwarded-proto": "https" }), {
      callerAddressHeader: null,
    });
    expect(new URL(request.url).origin).toBe("http://a.staging.example.app");
  });
});
