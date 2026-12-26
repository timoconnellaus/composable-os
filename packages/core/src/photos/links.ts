// A signed address of a member's file (stage 150, ADR 2102): what `photo.open` hands the person who
// may see it, and the only way its bytes are asked for. It names the file, the size, the one caller
// it was made for and when it lapses, signed with an HMAC key derived per client from the staff
// auth secret under its own purpose (as a live ticket's is, ADR 1030), so it signs nothing else and
// another client's host refuses it.
//
// The address alone opens nothing: the route needs the same caller's own session with it, and the
// record is read again on every request (`photo.serve`).
import { base64url, fromBase64url } from "../digest.ts";
import type { Principal } from "../principals.ts";

/** How long an address is good for. */
export const PHOTO_LINK_TTL_MS = 5 * 60_000;

export const PHOTO_SIZES = ["large", "small"] as const;
export type PhotoSize = (typeof PHOTO_SIZES)[number];

/** Where a member's files are asked for and sent to. */
export const PHOTOS_ROUTE = "/api/v1/photos";

/** What an address says: everything in it is under the signature. */
export interface PhotoLink {
  id: string;
  size: PhotoSize;
  /** Epoch milliseconds. */
  until: number;
}

export interface PhotoLinks {
  sign(link: PhotoLink, caller: string): Promise<string>;
  check(link: PhotoLink, caller: string, signature: string): Promise<boolean>;
}

/** Who an address is for: a staff account or a customer account, or nobody. */
export function photoCaller(principal: Principal): string | null {
  if (principal.kind === "staff") return `staff:${principal.userId}`;
  if (principal.kind === "customer") return `customer:${principal.customerId}`;
  return null;
}

const encoder = new TextEncoder();
const keys = new Map<string, Promise<CryptoKey>>();

function keyFor(secret: string): Promise<CryptoKey> {
  let key = keys.get(secret);
  if (!key) {
    key = (async () => {
      const base = await crypto.subtle.importKey("raw", encoder.encode(secret), "HKDF", false, [
        "deriveKey",
      ]);
      return crypto.subtle.deriveKey(
        {
          name: "HKDF",
          hash: "SHA-256",
          salt: new Uint8Array(32),
          info: encoder.encode("cos-photo-link:v1"),
        },
        base,
        { name: "HMAC", hash: "SHA-256", length: 256 },
        false,
        ["sign", "verify"],
      );
    })();
    // A handful of clients per process: kept small all the same.
    if (keys.size > 64) keys.clear();
    keys.set(secret, key);
  }
  return key;
}

/** What signs and checks addresses for `client` ("" on a single client) under its auth secret. */
export function photoLinks(input: { secret: string; client: string }): PhotoLinks {
  if (!input.secret) throw new Error("photoLinks needs the client's staff auth secret");
  const words = (link: PhotoLink, caller: string) =>
    encoder.encode(
      JSON.stringify([1, input.client, link.id, link.size, caller, Math.trunc(link.until)]),
    );
  return {
    async sign(link, caller) {
      const key = await keyFor(input.secret);
      return base64url(await crypto.subtle.sign("HMAC", key, words(link, caller)));
    },
    async check(link, caller, signature) {
      try {
        const key = await keyFor(input.secret);
        return await crypto.subtle.verify(
          "HMAC",
          key,
          fromBase64url(signature),
          words(link, caller),
        );
      } catch {
        return false;
      }
    },
  };
}
