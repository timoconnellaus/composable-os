// Stage 87 step 2 (ADR 1090 Part C and D, ADR 1091): the draft on its preview copy. Opening the
// preview fills the copy and answers a ticket for the viewer; each change is applied to the copy as
// it is made; Undo rebuilds it without the change; the builder's sample rows are made only on the
// copy and never published; Publish fills a fresh copy and replays the draft on it before it
// touches live, then throws the copy away; Discard throws it away too. The copy here is a second
// D1 database behind a port shaped as the app's (`buildPreviewFor`).
import { env } from "cloudflare:workers";
import { createCrmDb } from "@composable-os/db";
import { fillCopy } from "@composable-os/db/client-draft";
import { emptyDatabase } from "@composable-os/db/sql-export";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  type ActingUser,
  type BuildPreview,
  invoke,
  invokeByName,
  previewTicketKey,
  previewViewersOf,
  signPreviewTicket,
  verifyPreviewTicket,
} from "../src/index.ts";
import { rawSql } from "./database.ts";
import { context, createUser, unique } from "./helpers.ts";

const copyDb = (env as unknown as { DRAFT_COPY: D1Database }).DRAFT_COPY;
const SECRET = "the-clients-staff-secret-for-tickets";

/** What the port did, in order. */
const log: string[] = [];
let liveDashboardWhenFilled: string | null = null;
let watchTitle = "";

const port: BuildPreview = {
  origin: "https://gym-preview.example",
  async fill() {
    if (watchTitle) {
      liveDashboardWhenFilled =
        (
          await rawSql.first<{ id: string }>(
            "SELECT id FROM core_dashboards WHERE title = ?",
            watchTitle,
          )
        )?.id ?? "none";
    }
    log.push("fill");
    const filled = await fillCopy(env.DB, copyDb, { hold: "unheld" });
    return { filledAt: filled.filledAt, bookmark: null, heldMs: 0, method: filled.method };
  },
  async discard() {
    log.push("discard");
    await emptyDatabase(copyDb);
  },
  restore: async () => false,
  database: () => copyDb,
  invoke: (operation, input, as) =>
    invokeByName(operation, input, {
      ...context(as.user),
      actor: as.actor,
      origin: as.origin,
      db: createCrmDb(copyDb),
    }),
  async ticket(viewer, subject) {
    return signPreviewTicket(await previewTicketKey(SECRET), {
      client: "",
      viewer,
      subject,
      now: Date.now(),
    });
  },
};

let owner: ActingUser;

const withPreview = (user: ActingUser, overrides = {}) =>
  context(user, { buildPreview: port, ...overrides });
const builder = (user: ActingUser) =>
  withPreview(user, { actor: "assistant", origin: { surface: "build", sessionId: "build" } });
const change = (operation: string, input: unknown) =>
  invokeByName("build.change", { operation, input }, builder(owner)) as Promise<{
    change: { id: string; seq: number };
  }>;
const titleOn = async (db: D1Database, title: string) =>
  (
    await db
      .prepare("SELECT count(*) AS n FROM core_dashboards WHERE title = ?")
      .bind(title)
      .first<{
        n: number;
      }>()
  )?.n ?? 0;
const orgOn = async (db: D1Database, name: string) =>
  (
    await db
      .prepare("SELECT count(*) AS n FROM core_organisation WHERE name = ?")
      .bind(name)
      .first<{
        n: number;
      }>()
  )?.n ?? 0;
const tables = async (db: D1Database) =>
  (
    await db
      .prepare(
        "SELECT count(*) AS n FROM sqlite_master WHERE type = 'table' AND name LIKE 'core_%'",
      )
      .first<{ n: number }>()
  )?.n ?? 0;

beforeAll(async () => {
  owner = await createUser("admin");
});

beforeEach(async () => {
  await invoke("build.discard", {}, withPreview(owner));
  log.length = 0;
  watchTitle = "";
});

describe("the preview (criteria 1 and 5)", () => {
  it("fills the copy when opened, with its sample viewers, and answers a ticket for each viewer", async () => {
    const opened = (await invoke(
      "build.preview",
      { viewer: "owner", to: "/people" },
      withPreview(owner),
    )) as {
      url: string;
      filledAt: string | null;
    };
    expect(log).toEqual(["fill"]);
    const url = new URL(opened.url);
    expect(url.origin).toBe("https://gym-preview.example");
    expect(url.pathname).toBe("/__preview/enter");
    expect(url.searchParams.get("to")).toBe("/people");
    const key = await previewTicketKey(SECRET);
    expect(
      await verifyPreviewTicket(key, url.searchParams.get("ticket"), "", Date.now()),
    ).toMatchObject({
      w: "owner",
      u: owner.id,
    });
    // The copy holds live's rows, and the viewers exist there only.
    expect(await tables(copyDb)).toBeGreaterThan(10);
    const viewers = await previewViewersOf(copyDb);
    expect(viewers).not.toBeNull();
    expect(await previewViewersOf(env.DB)).toBeNull();
    const staff = new URL(
      ((await invoke("build.preview", { viewer: "staff" }, withPreview(owner))) as { url: string })
        .url,
    );
    expect(
      await verifyPreviewTicket(key, staff.searchParams.get("ticket"), "", Date.now()),
    ).toMatchObject({ w: "staff", u: viewers?.staff });
    // Opened again, the copy is not filled again.
    expect(log).toEqual(["fill"]);
  });

  it("is not offered where there is no copy", async () => {
    await expect(invoke("build.preview", {}, context(owner))).rejects.toThrow(/not available/);
  });
});

describe("changes on the copy (criteria 1 and 6)", () => {
  it("applies each change to the copy as it is made, and Undo rebuilds the copy without it", async () => {
    await invoke("build.preview", {}, withPreview(owner));
    const kept = unique("Kept board ");
    const undone = unique("Undone board ");
    await change("dashboard.create", { title: kept, shared: true });
    const second = await change("dashboard.create", { title: undone, shared: true });
    // On the copy at once; on live only at Publish.
    expect(await titleOn(copyDb, kept)).toBe(1);
    expect(await titleOn(copyDb, undone)).toBe(1);
    expect(await titleOn(env.DB, kept)).toBe(0);
    log.length = 0;
    await invoke("build.undo", { change: second.change.id }, withPreview(owner));
    // A new copy (no point-in-time recovery here) with the rest replayed on it.
    expect(log).toEqual(["fill"]);
    expect(await titleOn(copyDb, kept)).toBe(1);
    expect(await titleOn(copyDb, undone)).toBe(0);
  });

  it("Refresh fills a new copy from live and replays the draft and its sample rows", async () => {
    await invoke("build.preview", {}, withPreview(owner));
    const board = unique("Refreshed board ");
    await change("dashboard.create", { title: board, shared: true });
    const made = unique("Sample Co ");
    await invokeByName(
      "build.sample",
      { object: "organisation", rows: [{ name: made }] },
      builder(owner),
    );
    const onLive = unique("Live since ");
    await invoke("organisation.create", { name: onLive }, context(owner));
    expect(await orgOn(copyDb, onLive)).toBe(0);
    const refreshed = (await invoke("build.refresh", {}, withPreview(owner))) as {
      failed: unknown[];
    };
    expect(refreshed.failed).toEqual([]);
    expect(await orgOn(copyDb, onLive)).toBe(1);
    expect(await titleOn(copyDb, board)).toBe(1);
    expect(await orgOn(copyDb, made)).toBe(1);
  });
});

describe("sample rows and Publish (criteria 7 and 8)", () => {
  it("makes sample rows on the copy only; Publish replays on a fresh copy before live and never publishes them", async () => {
    await invoke("build.preview", {}, withPreview(owner));
    const board = unique("Published board ");
    await change("dashboard.create", { title: board, shared: true });
    const sample = unique("Made-up Co ");
    const made = (await invokeByName(
      "build.sample",
      { object: "organisation", rows: [{ name: sample }, { name: `${sample} 2` }] },
      builder(owner),
    )) as { made: string[] };
    expect(made.made).toHaveLength(2);
    expect(await orgOn(copyDb, sample)).toBe(1);
    expect(await orgOn(env.DB, sample)).toBe(0);
    // Sample rows are not changes.
    const listed = (await invoke("build.draft", {}, withPreview(owner))) as { changes: unknown[] };
    expect(listed.changes).toHaveLength(1);

    log.length = 0;
    watchTitle = board;
    const through = (listed.changes.at(-1) as { seq: number }).seq;
    const published = (await invoke("build.publish", { through }, withPreview(owner))) as {
      version: number | null;
    };
    expect(published.version).not.toBeNull();
    // A fresh copy first, while live had no such board yet; the copy thrown away at the end.
    expect(log).toEqual(["fill", "discard"]);
    expect(liveDashboardWhenFilled).toBe("none");
    expect(await titleOn(env.DB, board)).toBe(1);
    // The sample rows never reached live.
    expect(await orgOn(env.DB, sample)).toBe(0);
    expect(await tables(copyDb)).toBe(0);
  });

  it("refuses sample rows anywhere but the copy, and more than 20 at once", async () => {
    await expect(
      invokeByName(
        "build.sample",
        { object: "organisation", rows: [{ name: "x" }] },
        context(owner),
      ),
    ).rejects.toThrow(/not available/);
    await expect(
      invokeByName(
        "build.sample",
        { object: "organisation", rows: Array.from({ length: 21 }, (_, i) => ({ name: `x${i}` })) },
        builder(owner),
      ),
    ).rejects.toThrow();
  });

  it("Discard throws the copy away with the draft", async () => {
    await invoke("build.preview", {}, withPreview(owner));
    await change("dashboard.create", { title: unique("Discarded "), shared: true });
    log.length = 0;
    await invoke("build.discard", {}, withPreview(owner));
    expect(log).toEqual(["discard"]);
    expect(await tables(copyDb)).toBe(0);
  });
});
