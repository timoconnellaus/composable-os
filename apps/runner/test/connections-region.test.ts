// Stage 73 criterion 10: nothing a moved gatekeeper stores leaves Sydney. Checked by listing every
// store the connections process and its modules write (the process, our gatekeeper interface, the
// modules and the provider code they import) and showing each is the client's schema in the
// deployment's Postgres or the client's part of the deployment's bucket, both of which the
// residency statement places in Sydney. A new table, bucket or storage client in that code fails
// here until it is listed with where it is kept.
//
// What a provider keeps (Stripe, the text provider, Google, Microsoft, SES while it sends) is not a
// store of ours: the residency statement names each provider a client connected (stage 70).
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { STORED_IN } from "@composable-os/core";
import { describe, expect, it } from "vitest";
import { SES_REGION } from "../../../packages/gatekeeper-email-send/src/transport.ts";
import { INBOUND_MAIL_PREFIX } from "../src/connections/modules/email.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../../..");

/** The code that runs in the connections process. */
const DIRS = [
  "apps/runner/src/connections",
  ...["google", "microsoft", "email", "email-send", "payments", "text", "webhook"].map(
    (name) => `packages/gatekeeper-${name}/src`,
  ),
];

/** Every table the connections process writes, in the client's schema, and what it keeps there. */
const TABLES: Record<string, string> = {
  core_connection_state: "a connection's plain state by part and key",
  core_connection_secret: "credentials, sealed under CONNECTIONS_KEY",
  core_connection_action: "the action journal",
  core_connection_event: "verified inbound events until delivered",
  core_integration_connection: "a connection's status and label",
  core_jobs: "wake-ups and event deliveries",
};

/**
 * Every bucket prefix the connections process writes or deletes under, in the deployment's bucket
 * under the client's key prefix (BLOBS).
 */
const PREFIXES: Record<string, string> = {
  [INBOUND_MAIL_PREFIX]: "a received message's raw MIME, deleted once ingested",
  "email-bodies/": "a message body kept for its timeline (sync.ingest's keys)",
};

/** Modules the code may import from outside the repository: none of them stores anything. */
const IMPORTS: Record<string, string> = {
  kysely: "queries on the client's database",
  "node:async_hooks": "the lock's context",
  "node:crypto": "SNS signature checks",
  "node:fs/promises": "the transport removes its own Unix socket file, nothing else",
  "node:http": "the local call over a Unix socket",
  "postal-mime": "parses a received message",
  zod: "validates inputs",
};

function* sources(dir: string): Generator<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* sources(path);
    else if (/\.tsx?$/.test(entry.name) && !/\.(test|d)\.ts$/.test(entry.name)) yield path;
  }
}

const FILES = DIRS.flatMap((dir) => [...sources(join(ROOT, dir))]).map((path) => ({
  file: relative(ROOT, path),
  text: readFileSync(path, "utf8"),
}));

const WRITE =
  /(?:insertInto|updateTable|deleteFrom)\(\s*"([a-z_]+)"|(?:INSERT INTO|INSERT OR \w+ INTO|UPDATE|DELETE FROM)\s+([a-z_]+)/g;

describe("what the connections process stores (stage 73 criterion 10)", () => {
  it("reads the code it lists", () => {
    expect(FILES.length).toBeGreaterThan(20);
    expect(FILES.map((f) => f.file)).toContain("apps/runner/src/connections/store.ts");
  });

  it("writes only the tables listed, each a core table in the client's schema", () => {
    const written = new Map<string, Set<string>>();
    for (const { file, text } of FILES) {
      for (const m of text.matchAll(WRITE)) {
        const table = (m[1] ?? m[2]) as string;
        written.set(table, (written.get(table) ?? new Set()).add(file));
      }
    }
    const unlisted = [...written].filter(([table]) => !(table in TABLES));
    expect(unlisted.map(([table, files]) => `${table} (${[...files].join(", ")})`)).toEqual([]);
    for (const table of Object.keys(TABLES)) expect(table).toMatch(/^core_/);
    // The four the process owns are all written.
    for (const table of [
      "core_connection_state",
      "core_connection_secret",
      "core_connection_action",
      "core_connection_event",
    ]) {
      expect(written.has(table), table).toBe(true);
    }
  });

  it("imports no storage client: only kysely for the database and the deployment's BLOBS", () => {
    const outside = new Map<string, Set<string>>();
    for (const { file, text } of FILES) {
      for (const m of text.matchAll(/\bfrom\s+"([^"]+)"/g)) {
        const name = m[1] as string;
        if (name.startsWith(".") || name.startsWith("@composable-os/")) continue;
        outside.set(name, (outside.get(name) ?? new Set()).add(file));
      }
    }
    const unlisted = [...outside].filter(([name]) => !(name in IMPORTS));
    expect(unlisted.map(([name, files]) => `${name} (${[...files].join(", ")})`)).toEqual([]);
    expect([...(outside.get("node:fs/promises") ?? [])]).toEqual([
      "apps/runner/src/connections/transport.ts",
    ]);
    // Nothing reaches a Cloudflare store or another bucket.
    for (const { file, text } of FILES) {
      expect(text, file).not.toMatch(/\b(?:KVNamespace|R2Bucket|DurableObjectState)\b/);
      expect(text, file).not.toMatch(/\bS3Client\b|@aws-sdk\/client-(?:s3|dynamodb)/);
    }
  });

  it("writes the bucket only through BLOBS, under the prefixes listed", () => {
    const bucketWriters = FILES.filter(({ text }) => /\bBLOBS\b/.test(text)).map((f) => f.file);
    expect(bucketWriters.sort()).toEqual([
      "apps/runner/src/connections/deliver.ts",
      "apps/runner/src/connections/host.ts",
    ]);
    const deliver = FILES.find((f) => f.file.endsWith("connections/deliver.ts"))?.text ?? "";
    // The raw message is read and deleted at its inbound-mail/ key; bodies go to sync.ingest's keys.
    expect(deliver).toMatch(/blobs\.put\(stored\.key/);
    expect(deliver).toMatch(/blobs\.delete\(key\)/);
    const host = FILES.find((f) => f.file.endsWith("connections/host.ts"))?.text ?? "";
    expect(host).toMatch(/blobs\.put\(body\.key/);
    expect(Object.keys(PREFIXES)).toEqual(["inbound-mail/", "email-bodies/"]);
    const ingest = readFileSync(join(ROOT, "packages/core/src/sync/ingest.ts"), "utf8");
    expect(ingest).toContain("`email-bodies/$" + "{encodeURIComponent(externalKey)}`");
  });

  it("keeps all of it in Sydney: the schema and the bucket are the deployment's, and SES sends from Sydney", () => {
    expect(STORED_IN).toBe("Sydney (ap-southeast-2)");
    expect(SES_REGION).toBe("ap-southeast-2");
  });
});
