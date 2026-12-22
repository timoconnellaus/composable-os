// Stage 87 step 2 (ADR 1090 Part C and D, ADR 1091): the draft on its preview copy. Opening the
// preview fills the copy and answers a ticket for the viewer; each change is applied to the copy as
// it is made; Undo rebuilds it without the change; the builder's sample rows are made only on the
// copy and never published; Publish fills a fresh copy and replays the draft on it before it
// touches live, then throws the copy away; Discard throws it away too. The copy here is the run's
// second database (a schema copied inside Postgres) behind a port shaped as
// the app's (`buildPreviewFor`).
import { catalogue } from "@composable-os/db";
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
import { db, type RawSql, rawSql, secondDatabase } from "./database.ts";
import { context, createUser, unique } from "./helpers.ts";

const copy = secondDatabase("draft-copy", { empty: true });
const SECRET = "the-clients-staff-secret-for-tickets";
/**
 * A case fills the copy up to three times: on Postgres each is the whole schema copied inside the
 * database (every table, index and trigger), seconds each on a loaded machine.
 */
const COPY_TIMEOUT = 120_000;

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
    const filled = await copy.copyOfRun();
    return { filledAt: filled.filledAt, bookmark: null, heldMs: 0, method: filled.method };
  },
  async discard() {
    log.push("discard");
    await copy.throwAway();
  },
  restore: async () => false,
  database: () => copy.db,
  invoke: (operation, input, as) =>
    invokeByName(operation, input, {
      ...context(as.user),
      actor: as.actor,
      origin: as.origin,
      db: copy.db,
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
const countOn = async (on: RawSql, text: string, value: string) =>
  Number((await on.first<{ n: number | string }>(text, value))?.n ?? 0);
const titleOn = (on: RawSql, title: string) =>
  countOn(on, "SELECT count(*) AS n FROM core_dashboards WHERE title = ?", title);
const orgOn = (on: RawSql, name: string) =>
  countOn(on, "SELECT count(*) AS n FROM core_organisation WHERE name = ?", name);
/** The copy's core tables: none once it is thrown away. */
const tables = async () =>
  (await catalogue(copy.db, ["table"])).filter((entry) => entry.name.startsWith("core_")).length;

beforeAll(async () => {
  await copy.ready();
  owner = await createUser("admin");
});

beforeEach(async () => {
  await invoke("build.discard", {}, withPreview(owner));
  log.length = 0;
  watchTitle = "";
});

describe("the preview (criteria 1 and 5)", () => {
  it("fills the copy when opened, with its sample viewers, and answers a ticket for each viewer", {
    timeout: COPY_TIMEOUT,
  }, async () => {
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
    expect(await tables()).toBeGreaterThan(10);
    const viewers = await previewViewersOf(copy.db);
    expect(viewers).not.toBeNull();
    expect(await previewViewersOf(db)).toBeNull();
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

  it("opened twice at once, fills the copy once (stage 68 step 12)", {
    timeout: COPY_TIMEOUT,
  }, async () => {
    // Rebuilds of one copy run one at a time in a process (the port's key): the second open waits
    // for the first fill and finds the copy filled.
    const keyed = withPreview(owner, { buildPreview: { ...port, key: "the-client" } });
    await Promise.all([invoke("build.preview", {}, keyed), invoke("build.preview", {}, keyed)]);
    expect(log).toEqual(["fill"]);
  });

  it("is not offered where there is no copy", { timeout: COPY_TIMEOUT }, async () => {
    await expect(invoke("build.preview", {}, context(owner))).rejects.toThrow(/not available/);
  });
});

describe("changes on the copy (criteria 1 and 6)", () => {
  it("applies each change to the copy as it is made, and Undo rebuilds the copy without it", {
    timeout: COPY_TIMEOUT,
  }, async () => {
    await invoke("build.preview", {}, withPreview(owner));
    const kept = unique("Kept board ");
    const undone = unique("Undone board ");
    await change("dashboard.create", { title: kept, shared: true });
    const second = await change("dashboard.create", { title: undone, shared: true });
    // On the copy at once; on live only at Publish.
    expect(await titleOn(copy.rawSql, kept)).toBe(1);
    expect(await titleOn(copy.rawSql, undone)).toBe(1);
    expect(await titleOn(rawSql, kept)).toBe(0);
    log.length = 0;
    await invoke("build.undo", { change: second.change.id }, withPreview(owner));
    // A new copy (no point-in-time recovery here) with the rest replayed on it.
    expect(log).toEqual(["fill"]);
    expect(await titleOn(copy.rawSql, kept)).toBe(1);
    expect(await titleOn(copy.rawSql, undone)).toBe(0);
  });

  it("Refresh fills a new copy from live and replays the draft and its sample rows", {
    timeout: COPY_TIMEOUT,
  }, async () => {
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
    expect(await orgOn(copy.rawSql, onLive)).toBe(0);
    const refreshed = (await invoke("build.refresh", {}, withPreview(owner))) as {
      failed: unknown[];
    };
    expect(refreshed.failed).toEqual([]);
    expect(await orgOn(copy.rawSql, onLive)).toBe(1);
    expect(await titleOn(copy.rawSql, board)).toBe(1);
    expect(await orgOn(copy.rawSql, made)).toBe(1);
  });
});

describe("sample rows and Publish (criteria 7 and 8)", () => {
  it("makes sample rows on the copy only; Publish replays on a fresh copy before live and never publishes them", {
    timeout: COPY_TIMEOUT,
  }, async () => {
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
    expect(await orgOn(copy.rawSql, sample)).toBe(1);
    expect(await orgOn(rawSql, sample)).toBe(0);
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
    expect(await titleOn(rawSql, board)).toBe(1);
    // The sample rows never reached live.
    expect(await orgOn(rawSql, sample)).toBe(0);
    expect(await tables()).toBe(0);
  });

  it("refuses sample rows anywhere but the copy, and more than 20 at once", {
    timeout: COPY_TIMEOUT,
  }, async () => {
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

  it("Discard throws the copy away with the draft", { timeout: COPY_TIMEOUT }, async () => {
    await invoke("build.preview", {}, withPreview(owner));
    await change("dashboard.create", { title: unique("Discarded "), shared: true });
    log.length = 0;
    await invoke("build.discard", {}, withPreview(owner));
    expect(log).toEqual(["discard"]);
    expect(await tables()).toBe(0);
  });
});
