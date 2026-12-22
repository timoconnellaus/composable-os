// Stage 105 step 2 (ADR 1332): the Feedback pack (packs/feedback) in the real host, its tools run in
// the sandbox, installed as a product that lists it installs it, with real Postgres.
//
// What it shows: on a live host every tool is refused before it runs; on a test environment an
// admin comments, an MCP client acting for them moves the comment to seen, working on it and fixed
// (saying what changed), asks a question, and is refused done, which only the person makes (no
// record write makes it either); the person's reply answers the question; a member without the
// grant reaches none of it; the wait answers with what a person changed; and the picture is a
// record file the comment holds, which the agent reads on a test environment only (ADR 0834,
// amended 2026-12-16).
import {
  type ActingUser,
  type ExtensionHost,
  type InvocationContext,
  invokeByName,
  type MediaStore,
  refreshSchemaRegistry,
  setDeployedTestEnvironment,
} from "@composable-os/core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GPS_JPEG } from "../../../packages/core/test/fixtures/record-files/photos.ts";
import { createAdmin, createMember, db, host } from "./helpers.ts";

const files = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>("../../../packs/feedback/*.ts", {
      query: "?raw",
      import: "default",
      eager: true,
    }),
  )
    .map(([path, text]) => [path.split("/").pop() as string, text] as const)
    .filter(([name]) => name !== "vitest.config.ts"),
);

/** The extension host of a deployment whose product lists Feedback. */
const shippedHost: ExtensionHost = {
  ...host,
  shipped: async () => [
    ...(await host.shipped()).filter((s) => s.id !== "feedback"),
    { id: "feedback", version: "0.1.0" },
  ],
  commitShipped: (id) =>
    id === "feedback"
      ? host.commit({
          id,
          files,
          message: "Shipped feedback",
          author: { name: "Composable OS", email: "release@composableos.dev" },
        })
      : host.commitShipped(id),
};

const COMMENT = "feedback.comment";

let admin: ActingUser;
let member: ActingUser;

const staff = (user: ActingUser, extra: Partial<InvocationContext> = {}): InvocationContext => ({
  actor: "human",
  user,
  origin: { surface: "ui" },
  db,
  extensionHost: shippedHost,
  ...extra,
});
const mcp = (user: ActingUser) => staff(user, { actor: "mcp", origin: { surface: "mcp" } });

/** Record files' bytes, in memory. */
const stored = new Map<string, Uint8Array>();
const media: MediaStore = {
  put: async (key, bytes) => {
    stored.set(key, bytes.slice());
  },
  get: async (key) => {
    const bytes = stored.get(key);
    return bytes ? { body: new Response(bytes).body as ReadableStream, size: bytes.length } : null;
  },
  delete: async (keys) => {
    for (const key of keys) stored.delete(key);
  },
};

function run<T = Record<string, unknown>>(
  name: string,
  input: unknown,
  ctx: InvocationContext,
): Promise<T> {
  return invokeByName(name, input, ctx) as Promise<T>;
}

/** What a call was refused with: its code and the host's details (unwrapped from a tool's). */
async function refusal(call: Promise<unknown>) {
  try {
    await call;
  } catch (error) {
    const e = error as { code?: string; message?: string; details?: Record<string, unknown> };
    const inner = (e.details?.details ?? e.details) as Record<string, unknown> | undefined;
    return { code: e.code, message: e.message, inner: e.details?.code, details: inner };
  }
  throw new Error("expected a refusal");
}

type Comment = { id: string; state: string; waiting: boolean; lastChange: string };
type Moved = { comment: Comment; reply: { byAgent: boolean; asks: boolean; answers: boolean } };

const pinned = {
  words: "The coach list is empty",
  chain: [
    "screen:classes/weekly-classes",
    "dialog:bookings.series.new",
    "field:bookings.series.staffMember",
  ],
  address: "http://localhost:5173/classes/weekly-classes",
  width: 1280,
  theme: "light",
  role: "admin",
};

beforeAll(async () => {
  admin = await createAdmin();
  await run("extension.install", { id: "feedback", shipped: true }, staff(admin));
  await refreshSchemaRegistry(db.query);
  member = await createMember();
}, 180_000);

afterAll(() => setDeployedTestEnvironment(null));

describe("the Feedback pack in the real host", () => {
  it("refuses every tool on a live host, before it runs", async () => {
    setDeployedTestEnvironment(null);
    const refused = await refusal(run("x.feedback.commentAdd", pinned, staff(admin)));
    expect(refused.code).toBe("forbidden");
    expect(refused.details).toMatchObject({ rule: "test_environment_only" });
    const listed = await run<{ items: unknown[] }>(
      "record.list",
      { object: COMMENT },
      staff(admin),
    );
    expect(listed.items).toEqual([]);
  });

  it("on a test environment: comment, move, ask, answer; done is the person's alone", async () => {
    setDeployedTestEnvironment({ COS_TEST_ENVIRONMENT: "true" });
    const made = await run<Comment>("x.feedback.commentAdd", pinned, staff(admin));
    expect(made).toMatchObject({ state: "open", lastChange: "added" });

    await run("x.feedback.commentMove", { commentId: made.id, to: "seen" }, mcp(admin));
    await run(
      "x.feedback.commentMove",
      { commentId: made.id, to: "working", from: "seen" },
      mcp(admin),
    );
    // Fixed needs what changed: the host refuses it without.
    expect(
      (
        await refusal(
          run("x.feedback.commentMove", { commentId: made.id, to: "fixed" }, mcp(admin)),
        )
      ).code,
    ).toBeDefined();
    const asked = await run<Moved>(
      "x.feedback.replyAdd",
      { commentId: made.id, words: "Every coach, or only this class type's?", asks: true },
      mcp(admin),
    );
    expect(asked.comment.waiting).toBe(true);
    expect(asked.reply).toMatchObject({ byAgent: true, asks: true });

    const answered = await run<Moved>(
      "x.feedback.replyAdd",
      { commentId: made.id, words: "Only this class type's." },
      staff(admin),
    );
    expect(answered.comment).toMatchObject({ waiting: false, lastChange: "answered" });
    expect(answered.reply).toMatchObject({ byAgent: false, answers: true });

    const fixed = await run<Moved>(
      "x.feedback.commentMove",
      { commentId: made.id, to: "fixed", words: "The list reads the class type's coaches." },
      mcp(admin),
    );
    expect(fixed.comment.state).toBe("fixed");

    // The agent may not mark it done, by the tool or by a record write.
    expect(
      (await refusal(run("x.feedback.commentDone", { commentId: made.id }, mcp(admin)))).code,
    ).toBe("forbidden");
    expect(
      (
        await refusal(
          run(
            "record.update",
            { object: COMMENT, id: made.id, values: { state: "done" } },
            staff(admin),
          ),
        )
      ).code,
    ).toBeDefined();
    const done = await run<Moved>("x.feedback.commentDone", { commentId: made.id }, staff(admin));
    expect(done.comment.state).toBe("done");
  });

  it("is the review's: a member without the grant reaches none of it", async () => {
    setDeployedTestEnvironment({ COS_TEST_ENVIRONMENT: "true" });
    expect((await refusal(run("x.feedback.commentList", {}, staff(member)))).code).toBe(
      "forbidden",
    );
  });

  it("keeps the picture as a record file of the comment; the agent reads it on a test environment", async () => {
    setDeployedTestEnvironment({ COS_TEST_ENVIRONMENT: "true" });
    const jpeg = Uint8Array.from(atob(GPS_JPEG), (c) => c.charCodeAt(0));
    const upload = async () =>
      (
        await run<{ id: string }>(
          "file.upload",
          { name: "review.jpg" },
          staff(admin, { media, upload: { bytes: jpeg } } as never),
        )
      ).id;
    const picture = await upload();
    const made = await run<Comment & { picture: string | null }>(
      "x.feedback.commentAdd",
      { ...pinned, picture },
      staff(admin),
    );
    expect(made.picture).toBe(picture);
    // Served to whoever may read the comment.
    expect(
      await run("file.serve", { id: picture }, staff(admin, { media } as never)),
    ).toMatchObject({ id: picture, type: "image/jpeg" });
    // Attached once: another comment may not take it.
    expect(
      (await refusal(run("x.feedback.commentAdd", { ...pinned, picture }, staff(admin)))).details,
    ).toMatchObject({ rule: "file_not_found" });
    // The agent attaches nothing a person uploaded.
    const mine = await upload();
    expect(
      (await refusal(run("x.feedback.commentAdd", { ...pinned, picture: mine }, mcp(admin))))
        .details,
    ).toMatchObject({ rule: "file_person" });
    // The agent reads the picture, here; on a live host it is refused.
    const read = await run<{ type: string; record: string; base64: string }>(
      "file.read",
      { id: picture },
      { ...mcp(admin), media } as never,
    );
    expect(read).toMatchObject({ type: "image/jpeg", record: made.id });
    expect(read.base64.length).toBeGreaterThan(0);
    setDeployedTestEnvironment(null);
    expect(
      (await refusal(run("file.read", { id: picture }, { ...mcp(admin), media } as never))).details,
    ).toMatchObject({ rule: "test_environment_only" });
  });

  it("the wait answers with what a person changed, and nothing after its time", async () => {
    setDeployedTestEnvironment({ COS_TEST_ENVIRONMENT: "true" });
    const first = await run<{ cursor: string }>(
      "x.feedback.commentWait",
      { waitSeconds: 0 },
      mcp(admin),
    );
    const started = Date.now();
    const none = await run<{ changes: unknown[] }>(
      "x.feedback.commentWait",
      { cursor: first.cursor, waitSeconds: 1 },
      mcp(admin),
    );
    expect(none.changes).toEqual([]);
    expect(Date.now() - started).toBeGreaterThanOrEqual(900);

    const made = await run<Comment>("x.feedback.commentAdd", pinned, staff(admin));
    const woke = await run<{ changes: Comment[] }>(
      "x.feedback.commentWait",
      { cursor: first.cursor, waitSeconds: 5 },
      mcp(admin),
    );
    expect(woke.changes.map((c) => [c.id, c.lastChange])).toEqual([[made.id, "added"]]);
  }, 30_000);
});
