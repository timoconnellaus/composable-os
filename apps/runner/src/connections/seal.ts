// Credentials at rest (stage 73 step 2, ADR 1310 decision 17): a connection's OAuth tokens, a
// client's provider keys and webhook signing secrets are sealed with the connections process's key
// before they are stored (core_connection_secret) and opened only in that process. The key is a
// fleet secret, `CONNECTIONS_KEY` (32 random bytes, base64), that only the connections container
// is given (stage 70 writes it from SSM into that container's unit alone); web and worker never
// have it, so a row of core_connection_secret is unreadable to them and to anything reading the
// database.
//
// AES-256-GCM, a fresh 96-bit IV per seal. The additional data binds a sealed value to its schema,
// connection and name: a value copied to another connection or another client does not open.

const VERSION = "v1";

/** A key that seals and opens a connection's credentials. */
export interface SecretKey {
  seal(value: string, binding: string): Promise<string>;
  open(sealed: string, binding: string): Promise<string>;
}

function bytesOf(base64: string): Uint8Array {
  return Uint8Array.from(Buffer.from(base64, "base64"));
}

function base64Of(bytes: ArrayBuffer | Uint8Array): string {
  return Buffer.from(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)).toString(
    "base64",
  );
}

/** Refuses a key that is not 32 bytes of base64. */
export function parseConnectionsKey(text: string | undefined): Uint8Array {
  const raw = (text ?? "").trim();
  if (!raw) throw new Error("CONNECTIONS_KEY is not set: the connections process has no key");
  const bytes = bytesOf(raw);
  if (bytes.byteLength !== 32) {
    throw new Error("CONNECTIONS_KEY must be 32 bytes, base64 (openssl rand -base64 32)");
  }
  return bytes;
}

/** A new key, base64 (for `cos` and local development). */
export function newConnectionsKey(): string {
  return base64Of(crypto.getRandomValues(new Uint8Array(32)));
}

/** The sealing key from `CONNECTIONS_KEY`'s text. */
export async function secretKey(text: string | undefined): Promise<SecretKey> {
  const key = await crypto.subtle.importKey(
    "raw",
    parseConnectionsKey(text) as BufferSource,
    { name: "AES-GCM" },
    false,
    ["encrypt", "decrypt"],
  );
  const aad = (binding: string) => new TextEncoder().encode(`${VERSION}:${binding}`);
  return {
    async seal(value, binding) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const sealed = await crypto.subtle.encrypt(
        { name: "AES-GCM", iv, additionalData: aad(binding) },
        key,
        new TextEncoder().encode(value),
      );
      return `${VERSION}.${base64Of(iv)}.${base64Of(sealed)}`;
    },
    async open(sealed, binding) {
      const [version, iv, body] = sealed.split(".");
      if (version !== VERSION || !iv || !body) throw new Error("Not a sealed credential");
      try {
        const plain = await crypto.subtle.decrypt(
          { name: "AES-GCM", iv: bytesOf(iv) as BufferSource, additionalData: aad(binding) },
          key,
          bytesOf(body) as BufferSource,
        );
        return new TextDecoder().decode(plain);
      } catch {
        // Never says more: a wrong key and a moved row look the same.
        throw new Error("A stored credential could not be opened with this process's key");
      }
    },
  };
}
