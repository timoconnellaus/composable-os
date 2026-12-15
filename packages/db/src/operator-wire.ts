// What passes between `cos` and the operator process on a fleet's box (stage 70 step 5): JSON, with
// bytes carried as `{ "$bytes": "<base64>" }` both ways, since a registry statement may bind bytes
// (a sealed secret) and pg reads `bytea` as a Buffer. Nothing else is special: the registry's
// timestamps are read as ISO text (postgres.ts), which JSON keeps as it is.
//
// Web APIs only: `cos` imports this through @composable-os/release, which runs where Buffer does not.

/** One registry statement as `cos` sends it: its text and its bound values. */
export interface WireStatement {
  sql: string;
  values: unknown[];
}

/** The operator's `registry` command's input: one statement, or several as one transaction. */
export interface RegistryRequest {
  statements: WireStatement[];
  batch: boolean;
}

/** What `registry` answers for one statement: its rows and how many rows it changed. */
export interface RegistryAnswer {
  results: unknown[];
  changes: number;
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function fromBase64(text: string): Uint8Array {
  return Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
}

/** A value made ready for JSON: every byte array (a Buffer too) as `{ $bytes }`. */
export function toWire(value: unknown): unknown {
  if (value instanceof Uint8Array) return { $bytes: toBase64(value) };
  if (value instanceof ArrayBuffer) return { $bytes: toBase64(new Uint8Array(value)) };
  if (Array.isArray(value)) return value.map(toWire);
  if (value && typeof value === "object" && !(value instanceof Date)) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, toWire(v)]));
  }
  return value;
}

/** The value back from JSON: every `{ $bytes }` as a Uint8Array. */
export function fromWire(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(fromWire);
  if (value && typeof value === "object") {
    const keys = Object.keys(value);
    const bytes = (value as { $bytes?: unknown }).$bytes;
    if (keys.length === 1 && typeof bytes === "string") return fromBase64(bytes);
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fromWire(v)]));
  }
  return value;
}

/** The migrations an `op` call names as "the release's own" (the box fills them from its files). */
export const RELEASE_MIGRATIONS = "release";
