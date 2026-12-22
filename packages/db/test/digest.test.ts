// Bytes as text and SHA-256, one helper each: text and bytes give the same digest, and base64url
// round-trips with no padding, as the copies they replaced did.
import { describe, expect, it } from "vitest";
import { base64url, fromBase64url, sameInConstantTime, sha256Hex, toHex } from "../src/digest.ts";
import { jsonColumnOr } from "../src/postgres-forms.ts";

const ABC = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";

describe("sha256Hex", () => {
  it("hashes text as UTF-8, and bytes as they are", async () => {
    expect(await sha256Hex("abc")).toBe(ABC);
    expect(await sha256Hex(new Uint8Array([0x61, 0x62, 0x63]))).toBe(ABC);
    expect(await sha256Hex(new Uint8Array([0x61, 0x62, 0x63]).buffer)).toBe(ABC);
    expect(await sha256Hex("é")).toBe(await sha256Hex(new Uint8Array([0xc3, 0xa9])));
  });

  it("writes bytes as two lowercase hex characters each", () => {
    expect(toHex(new Uint8Array([0, 10, 255]))).toBe("000aff");
    expect(toHex(new Uint8Array([1, 2, 3]).buffer)).toBe("010203");
  });
});

describe("base64url", () => {
  it("writes the URL alphabet with no padding, and reads it back padded or not", () => {
    const bytes = new Uint8Array([0xfb, 0xff, 0xfe, 0x01]);
    expect(base64url(bytes)).toBe("-__-AQ");
    expect(base64url(bytes.buffer)).toBe("-__-AQ");
    expect([...fromBase64url("-__-AQ")]).toEqual([...bytes]);
    expect([...fromBase64url("+//+AQ==")]).toEqual([...bytes]);
  });
});

describe("sameInConstantTime", () => {
  it("is true only for equal strings", () => {
    expect(sameInConstantTime("abc", "abc")).toBe(true);
    expect(sameInConstantTime("", "")).toBe(true);
    expect(sameInConstantTime("abc", "abd")).toBe(false);
    expect(sameInConstantTime("abc", "abcd")).toBe(false);
    expect(sameInConstantTime("abc", "")).toBe(false);
  });
});

describe("jsonColumnOr", () => {
  it("parses text, passes a parsed value through, and falls back on nothing or bad JSON", () => {
    expect(jsonColumnOr('{"a":1}', null)).toEqual({ a: 1 });
    expect(jsonColumnOr({ a: 1 }, null)).toEqual({ a: 1 });
    expect(jsonColumnOr(null, [])).toEqual([]);
    expect(jsonColumnOr(undefined, "none")).toBe("none");
    expect(jsonColumnOr("", "none")).toBe("none");
    expect(jsonColumnOr("{bad", "none")).toBe("none");
  });

  it("keeps a stored JSON null as null", () => {
    expect(jsonColumnOr("null", "none")).toBeNull();
  });
});
