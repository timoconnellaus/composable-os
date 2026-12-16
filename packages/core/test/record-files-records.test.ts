// Stage 98 (ADR 0834, amended 2026-12-16): a record file that belongs to an extension's record
// through a field of type `file` (a review comment's screenshot). The file is the caller's own
// upload, attached once; its readers are exactly the record's, now (the Trash keeps it unserved);
// a new value replaces and deletes the old one; erase, a dropped field and a dropped object delete
// it with the record; the daily purge leaves it alone; `file.delete` never takes it. On a test
// environment only, an agent reads a picture of a field that declares `agentReads` (`file.read`),
// audited; refused on a live host, and not found for any other file. Against a real local R2 bucket.
import { env } from "cloudflare:workers";
import { validateManifest } from "@composable-os/sdk";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { planDropHidden } from "../src/extensions/reconciler.ts";
import {
  type ActingUser,
  type Actor,
  applyPlan,
  drainAllBlobDeletions,
  FILES_PREFIX,
  invoke,
  type MediaStore,
  purgeRecordFiles,
  refreshSchemaRegistry,
  setDeployedTestEnvironment,
} from "../src/index.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { GPS_JPEG } from "./fixtures/record-files/photos.ts";
import { context, createUser, db, refusal, unique } from "./helpers.ts";

const bucket = (env as unknown as { MEDIA_TEST: R2Bucket }).MEDIA_TEST;
const store: MediaStore = {
  put: async (key, bytes, type) => {
    await bucket.put(key, bytes, { httpMetadata: { contentType: type } });
  },
  get: async (key) => {
    const object = await bucket.get(key);
    return object ? { body: object.body, size: object.size } : null;
  },
  delete: async (keys) => {
    await bucket.delete(keys);
  },
};
const blobs = {
  get: async () => null,
  put: async () => {},
  delete: (keys: string[]) => store.delete(keys),
};

const fromBase64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const jpeg = () => fromBase64(GPS_JPEG);
const pdf = () =>
  new TextEncoder().encode(
    "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< >>\n%%EOF\n",
  );

const id = extId("shots");
const SHOT = `${id}.shot`;

const fields = (extra: Record<string, unknown> = {}) => ({
  words: { type: "text", label: "Words" },
  person: { type: "relation", label: "Person", to: "person", required: true },
  picture: { type: "file", label: "Picture", agentReads: "testEnvironment" },
  scan: { type: "file", label: "Scan" },
  ...extra,
});
const pack = (shot: Record<string, unknown> = fields(), more: Record<string, unknown> = {}) =>
  manifest(id, {
    objects: {
      shot: { label: "Shot", plural: "Shots", titleField: "words", fields: shot },
      ...more,
    } as never,
  });

let admin: ActingUser;
let author: ActingUser;
let other: ActingUser;
let person: string;

const as = (user: ActingUser, actor: Actor = "human", extra: Record<string, unknown> = {}) =>
  context(user, {
    ...(actor === "human"
      ? {}
      : { actor, origin: { surface: actor === "mcp" ? "mcp" : "assistant" } }),
    media: store,
    ...extra,
  } as never);

/** A run of the pack's own tool that `calledBy` called, as the runtime describes it. */
const asTool = (
  calledBy: { account: string; actor: string } | undefined,
  extension = id,
  standing?: "ai",
) =>
  context(admin, {
    actor: "extension",
    ...(standing ? { markStanding: standing } : {}),
    origin: { surface: "extension", extensionId: extension },
    media: store,
    extension: {
      id: extension,
      permissions: { operations: [], read: [], write: [], modules: [] } as never,
      tool: {
        name: "shoot",
        startedBy: calledBy?.account ?? admin.id,
        ...(calledBy ? { calledBy } : {}),
      } as never,
    },
  } as never);

async function upload(user: ActingUser, bytes: Uint8Array = jpeg(), name = "shot.jpg") {
  return (await invoke("file.upload", { name }, as(user, "human", { upload: { bytes } }))).id;
}

async function shot(
  values: Record<string, unknown>,
  ctx = as(author),
  object = SHOT,
): Promise<string> {
  return (
    await invoke(
      "record.create",
      { object, values: { words: unique("Shot"), person, ...values } },
      ctx,
    )
  ).id;
}

const row = (file: string) =>
  rawSql.first<{
    object_type: string | null;
    record_id: string | null;
    field: string | null;
    attached_at: string | null;
  }>("SELECT object_type, record_id, field, attached_at FROM core_record_file WHERE id = ?", file);
const serve = (user: ActingUser, file: string, actor: Actor = "human") =>
  invoke("file.serve", { id: file }, as(user, actor));
const read = (user: ActingUser, file: string, actor: Actor = "mcp") =>
  invoke("file.read", { id: file }, as(user, actor));

beforeAll(async () => {
  admin = await createUser("admin");
  author = await createUser("member");
  other = await createUser("member");
  await reconcile(pack());
  person = (await invoke("person.create", { displayName: unique("Sitter") }, as(admin))).id;
});

afterEach(() => setDeployedTestEnvironment(null));

describe("the contract", () => {
  const messages = (shotFields: Record<string, unknown>) =>
    validateManifest(pack(shotFields))
      .issues.map((i) => `${i.path}: ${i.message}`)
      .join("\n");

  it("a file field, and one that agents read on a test environment, pass", () => {
    expect(messages(fields())).toBe("");
  });

  it("agentReads is only on a file field, and a file field is never many, a title or indexed", () => {
    expect(
      messages(fields({ note: { type: "text", label: "Note", agentReads: "testEnvironment" } })),
    ).not.toBe("");
    expect(messages(fields({ many: { type: "file", label: "Many", many: true } }))).not.toBe("");
    expect(
      validateManifest(
        manifest(id, {
          objects: {
            shot: { label: "Shot", plural: "Shots", titleField: "picture", fields: fields() },
          } as never,
        }),
      ).issues.length,
    ).toBeGreaterThan(0);
  });
});

describe("attaching", () => {
  it("a person's own upload is attached to the record they write, once", async () => {
    const file = await upload(author);
    const record = await shot({ picture: file });
    expect(await row(file)).toMatchObject({
      object_type: SHOT,
      record_id: record,
      field: "picture",
    });
    expect((await row(file))?.attached_at).not.toBeNull();
    // Already attached: not found for another record, and the record is not made.
    expect((await refusal(shot({ picture: file }))).details).toMatchObject({
      rule: "file_not_found",
    });
  });

  it("another person's upload, an unknown id and an AI actor's write are refused", async () => {
    const theirs = await upload(other);
    expect((await refusal(shot({ picture: theirs }))).details).toMatchObject({
      rule: "file_not_found",
    });
    expect((await refusal(shot({ picture: "fil_nothinghere" }))).details).toMatchObject({
      rule: "file_not_found",
    });
    const mine = await upload(author);
    const ai = await refusal(shot({ picture: mine }, as(author, "mcp")));
    expect(ai.code).toBe("forbidden");
    expect(ai.details).toMatchObject({ rule: "file_person" });
    expect((await row(mine))?.attached_at).toBeNull();
    expect((await row(theirs))?.attached_at).toBeNull();
  });

  it("the pack's own tool attaches what the person who called it uploaded, and only that", async () => {
    const mine = await upload(author);
    const record = await shot({ picture: mine }, asTool({ account: author.id, actor: "human" }));
    expect(await row(mine)).toMatchObject({ record_id: record, field: "picture" });

    const again = await upload(author);
    for (const calledBy of [{ account: author.id, actor: "mcp" }, undefined]) {
      const refused = await refusal(shot({ picture: again }, asTool(calledBy)));
      expect(refused.details).toMatchObject({ rule: "file_person" });
    }
    // A run that stands as an AI's is never a person's act, whoever called the tool.
    expect(
      (
        await refusal(
          shot({ picture: again }, asTool({ account: author.id, actor: "human" }, id, "ai")),
        )
      ).details,
    ).toMatchObject({ rule: "file_person" });
    // Another person's upload through their tool call: not theirs to attach.
    const theirs = await upload(other);
    expect(
      (await refusal(shot({ picture: theirs }, asTool({ account: author.id, actor: "human" }))))
        .details,
    ).toMatchObject({ rule: "file_not_found" });
  });

  it("a new value replaces the old file, which is deleted with its R2 object", async () => {
    const first = await upload(author);
    const record = await shot({ picture: first });
    const second = await upload(author);
    await invoke(
      "record.update",
      { object: SHOT, id: record, values: { picture: second } },
      as(author),
    );
    expect(await row(first)).toBeNull();
    expect(await row(second)).toMatchObject({ record_id: record });
    await invoke(
      "record.update",
      { object: SHOT, id: record, values: { picture: null } },
      as(author),
    );
    expect(await row(second)).toBeNull();
    await drainAllBlobDeletions(db.query, blobs);
    expect(await bucket.head(`${FILES_PREFIX}${first}`)).toBeNull();
    expect(await bucket.head(`${FILES_PREFIX}${second}`)).toBeNull();
  });
});

describe("serving: the record's readers, now", () => {
  it("staff who may read the record are served it; nobody else, and nothing in the Trash", async () => {
    const file = await upload(author);
    const record = await shot({ picture: file });
    expect(await serve(other, file)).toMatchObject({ id: file, type: "image/jpeg" });
    // No AI actor is served bytes by the route's operation.
    expect((await refusal(serve(author, file, "mcp"))).code).toBe("forbidden");
    await invoke("record.delete", { object: SHOT, id: record }, as(author));
    expect((await refusal(serve(author, file))).code).toBe("not_found");
    await invoke("record.restore", { object: SHOT, id: record }, as(author));
    expect(await serve(author, file)).toMatchObject({ id: file });
  });

  it("file.delete never takes a record's file: it goes with its field or its record", async () => {
    const file = await upload(author);
    await shot({ picture: file });
    expect((await refusal(invoke("file.delete", { id: file }, as(author)))).code).toBe("not_found");
    expect(await row(file)).not.toBeNull();
  });

  it("the daily purge leaves an attached file alone", async () => {
    const file = await upload(author);
    await shot({ picture: file });
    await purgeRecordFiles(db.query, new Date(Date.now() + 25 * 3_600_000));
    expect(await row(file)).not.toBeNull();
  });
});

describe("deleting with the record", () => {
  it("erasing the Person a record requires deletes the record's files", async () => {
    const erased = (await invoke("person.create", { displayName: unique("Gone") }, as(admin))).id;
    const file = await upload(author);
    await shot({ person: erased, picture: file });
    await invoke("person.erase", { id: erased }, as(admin));
    expect(await row(file)).toBeNull();
    await drainAllBlobDeletions(db.query, blobs);
    expect(await bucket.head(`${FILES_PREFIX}${file}`)).toBeNull();
  });

  it("a renamed field keeps its files; a dropped field deletes them", async () => {
    const file = await upload(author);
    const record = await shot({ scan: file });
    const { scan, ...rest } = fields();
    await reconcile(pack({ ...rest, copy: { ...scan, renamedFrom: "scan" } }));
    expect(await row(file)).toMatchObject({ record_id: record, field: "copy" });
    expect(await serve(author, file)).toMatchObject({ id: file });

    await reconcile(pack(rest));
    const drop = await planDropHidden(db.query, id, {
      now: new Date().toISOString(),
      minAgeDays: 0,
    });
    await applyPlan((statements) => db.batch(statements), drop);
    await refreshSchemaRegistry(db.query);
    expect(await row(file)).toBeNull();
    await reconcile(pack());
  });

  it("a dropped object deletes its records' files", async () => {
    const other = { label: "Extra", plural: "Extras", titleField: "words", fields: fields() };
    await reconcile(pack(fields(), { extra: other }));
    const file = await upload(author);
    await shot({ picture: file }, as(author), `${id}.extra`);
    await reconcile(pack());
    const drop = await planDropHidden(db.query, id, {
      now: new Date().toISOString(),
      minAgeDays: 0,
    });
    await applyPlan((statements) => db.batch(statements), drop);
    await refreshSchemaRegistry(db.query);
    expect(await row(file)).toBeNull();
  });
});

describe("file.read: an agent's read of a picture, on a test environment only", () => {
  it("reads a picture of a field that declares agentReads, on a record the caller may read", async () => {
    setDeployedTestEnvironment({ COS_TEST_ENVIRONMENT: "true" });
    const file = await upload(author);
    const record = await shot({ picture: file });
    const got = await read(other, file);
    expect(got).toMatchObject({ id: file, type: "image/jpeg", object: SHOT, record });
    expect(got.bytes).toBeGreaterThan(0);
    expect(fromBase64(got.base64).byteLength).toBe(got.bytes);
    expect(await read(other, file, "assistant")).toMatchObject({ id: file });
    // Audited, ids only.
    const audited = await rawSql.first<{ n: number }>(
      "SELECT count(*) AS n FROM core_audit WHERE operation = 'file.read' AND user_id = ?",
      other.id,
    );
    expect(Number(audited?.n)).toBeGreaterThan(0);
  });

  it("is refused on a live host", async () => {
    setDeployedTestEnvironment(null);
    const file = await upload(author);
    await shot({ picture: file });
    const refused = await refusal(read(author, file));
    expect(refused.code).toBe("forbidden");
    expect(refused.details).toMatchObject({ rule: "test_environment_only" });
  });

  it("is a person's never, and not found for any other file", async () => {
    setDeployedTestEnvironment({ COS_TEST_ENVIRONMENT: "true" });
    expect((await refusal(read(author, await upload(author), "human"))).code).toBe("forbidden");
    // A field without agentReads.
    const scan = await upload(author);
    await shot({ scan });
    // A PDF in the field that declares it.
    const doc = await upload(author, pdf(), "shot.pdf");
    await shot({ picture: doc });
    // Waiting for its record.
    const waiting = await upload(author);
    // A record in the Trash.
    const trashed = await upload(author);
    const record = await shot({ picture: trashed });
    await invoke("record.delete", { object: SHOT, id: record }, as(author));
    for (const file of [scan, doc, waiting, trashed, "fil_nothinghere"]) {
      expect((await refusal(read(author, file))).code, file).toBe("not_found");
    }
  });
});
