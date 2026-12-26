// The staff's side of Community: what waits for a look, and what an answer does to it.
import type { OpsCallError } from "@composable-os/sdk";
import { createTestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import extension from "../index.ts";

const POST = "community.post";
const COMMENT = "community.comment";
const REPORT = "community.report";
const PROFILE = "community.profile";
const NAMES: Record<string, string> = {
  per_dean: "Dean Harrow",
  per_mei: "Mei Zhou",
  per_tom: "Tom Ferreira",
};

type Row = { id: string } & Record<string, unknown>;

function hostWith(over: Record<string, Row[]> = {}) {
  return createTestHost(extension, {
    records: {
      "community.group": [{ id: "grp_run", name: "Run Club", people: "join" }],
      [POST]: [
        {
          id: "pst_1",
          words: "Easy 5 km?",
          author: "per_mei",
          shownName: "Mei Z",
          group: "grp_run",
          kind: "member",
          state: "shown",
        },
      ],
      [COMMENT]: [
        {
          id: "cmt_1",
          post: "pst_1",
          words: "Slow ones stay home",
          author: "per_dean",
          shownName: "Dean H",
          state: "shown",
        },
      ],
      [REPORT]: [
        { id: "rep_1", comment: "cmt_1", person: "per_mei", reason: "unkind", state: "open" },
        { id: "rep_2", comment: "cmt_1", person: "per_tom", reason: "spam", state: "open" },
      ],
      ...over,
    },
    operations: {
      "person.list": (input) => {
        const ids = (input.filter as { value: string[] }).value;
        return {
          items: ids.filter((id) => NAMES[id]).map((id) => ({ id, displayName: NAMES[id] })),
        };
      },
      "settings.get": () => ({ orgName: "Kestrel Lane Gym" }),
    },
  });
}
const states = (host: ReturnType<typeof hostWith>, object: string) =>
  [...(host.records.get(object)?.values() ?? [])].map((row) => row.state);

describe("Community", () => {
  it("passes the contract checks, and is off until someone turns it on", () => {
    expect(hostWith().issues).toEqual([]);
    expect(extension.settings?.on).toMatchObject({ default: false, personApproves: true });
    expect(extension.settings?.on?.description).toContain("lawyer");
  });

  it("leaves every answer to a person who holds the permission", () => {
    for (const name of ["removeIt", "putBack", "removeAndPause", "endPause"] as const) {
      expect(extension.tools?.[name], name).toMatchObject({
        humanOnly: true,
        permission: "community:check",
      });
    }
    expect(extension.restricted).toEqual(["community:check"]);
  });
});

describe("to check", () => {
  it("lists a reported comment once, with why, who by, and its group", async () => {
    const { items } = await hostWith().runTool<{ items: Record<string, unknown>[] }>("toCheck", {});
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      kind: "comment",
      id: "cmt_1",
      author: { id: "per_dean", name: "Dean Harrow" },
      group: "Run Club",
    });
    const reports = items[0]?.reports as { reason: string; by: string }[];
    expect(reports.map((r) => `${r.by}: ${r.reason}`).sort()).toEqual([
      "Mei Zhou: unkind",
      "Tom Ferreira: spam",
    ]);
  });

  it("opens it with the post it answers, and what was removed before", async () => {
    const host = hostWith({
      [COMMENT]: [
        {
          id: "cmt_1",
          post: "pst_1",
          words: "Slow ones stay home",
          author: "per_dean",
          shownName: "Dean H",
          state: "shown",
        },
        { id: "cmt_0", post: "pst_1", words: "Rude", author: "per_dean", state: "removed" },
      ],
    });
    const opened = await host.runTool("checkItem", { kind: "comment", id: "cmt_1" });
    expect(opened).toMatchObject({
      around: [
        { id: "pst_1", name: "Mei Z", this: false },
        { id: "cmt_1", name: "Dean H", this: true },
      ],
      removedBefore: 1,
      pausedUntil: null,
    });
    await expect(host.runTool("checkItem", { kind: "post", id: "pst_gone" })).rejects.toThrow();
  });

  it("puts it back by answering every report, and removes it the same way", async () => {
    const kept = hostWith();
    await kept.runTool("putBack", { kind: "comment", id: "cmt_1" });
    expect(states(kept, REPORT)).toEqual(["kept", "kept"]);
    expect(states(kept, COMMENT)).toEqual(["shown"]);
    expect(await kept.runTool("toCheck", {})).toEqual({ items: [], more: false });

    const removed = hostWith();
    await removed.runTool("removeIt", { kind: "comment", id: "cmt_1" });
    expect(states(removed, REPORT)).toEqual(["removed", "removed"]);
    expect(states(removed, COMMENT)).toEqual(["removed"]);
  });

  it("removes and pauses for 7 days, and ends a pause early", async () => {
    const host = hostWith({ [PROFILE]: [] });
    const { pausedUntil } = await host.runTool<{ pausedUntil: string }>("removeAndPause", {
      kind: "comment",
      id: "cmt_1",
    });
    const days = (Date.parse(pausedUntil) - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(6.99);
    expect(days).toBeLessThanOrEqual(7);
    const [profile] = [...(host.records.get(PROFILE)?.values() ?? [])];
    expect(profile).toMatchObject({ person: "per_dean", pausedUntil });
    await host.runTool("endPause", { personId: "per_dean" });
    expect([...(host.records.get(PROFILE)?.values() ?? [])]).toEqual([
      expect.objectContaining({ person: "per_dean", pausedUntil: null }),
    ]);
  });

  it("has nobody to pause for the business's own post", async () => {
    const host = hostWith({
      [POST]: [{ id: "pst_1", words: "Track night", kind: "business", state: "shown" }],
    });
    await expect(host.runTool("removeAndPause", { kind: "post", id: "pst_1" })).rejects.toThrow(
      /own post/,
    );
    expect(states(host, POST)).toEqual(["shown"]);
  });

  it("lists a removed post its author asked about, until it is answered once", async () => {
    const host = hostWith({
      [REPORT]: [],
      [COMMENT]: [],
      [POST]: [
        {
          id: "pst_1",
          words: "Never listens",
          author: "per_dean",
          state: "removed",
          askedAgainAt: "2026-03-02T00:00:00.000Z",
          lookedAgainAt: null,
        },
      ],
    });
    const { items } = await host.runTool<{ items: unknown[] }>("toCheck", {});
    expect(items).toEqual([
      expect.objectContaining({ id: "pst_1", askedAgainAt: "2026-03-02T00:00:00.000Z" }),
    ]);
    await host.runTool("removeIt", { kind: "post", id: "pst_1" });
    expect(await host.runTool("toCheck", {})).toEqual({ items: [], more: false });
  });

  it("posts as the business, under its name", async () => {
    const host = hostWith();
    const { id } = await host.runTool<{ id: string }>("gymPost", { words: "Open late tonight" });
    expect(host.records.get(POST)?.get(id)).toMatchObject({
      kind: "business",
      state: "shown",
      shownName: "Kestrel Lane Gym",
    });
  });
});

describe("telling the admins", () => {
  const report = (id: string) => ({
    record: {
      object: REPORT,
      id,
      data: { comment: "cmt_1", person: "per_mei", reason: "unkind", state: "open" },
    },
  });

  it("says so for the first report of something, and neither the words nor who", async () => {
    const first = hostWith({
      [REPORT]: [
        { id: "rep_1", comment: "cmt_1", person: "per_mei", reason: "unkind", state: "open" },
      ],
    });
    await first.runAutomation("tellOfReport", report("rep_1") as never);
    expect(first.notifications).toHaveLength(1);
    const said = JSON.stringify(first.notifications);
    expect(said).not.toMatch(/Slow ones|Mei|Dean/);
    const second = hostWith();
    await second.runAutomation("tellOfReport", report("rep_2") as never);
    expect(second.notifications).toHaveLength(0);
  });
});

it("says when an author asks for another look, and not what they wrote", async () => {
  const host = hostWith();
  const asked = { record: { object: POST, id: "pst_1", data: { words: "Easy 5 km?" } } };
  await host.runAutomation("postAskedAgain", asked as never);
  await host.runAutomation("commentAskedAgain", asked as never);
  expect(host.notifications).toHaveLength(2);
  expect(JSON.stringify(host.notifications)).not.toContain("Easy 5 km");
});

it("tells of two reports made at the same moment once, by the older", async () => {
  // Both are there before either is looked at, as when two people press at once.
  const at = "2026-03-02T09:00:00.000Z";
  const open = { comment: "cmt_1", reason: "unkind", state: "open" };
  const host = hostWith({
    [REPORT]: [
      { id: "rep_2", person: "per_tom", createdAt: at, ...open },
      { id: "rep_1", person: "per_mei", createdAt: at, ...open },
    ],
  });
  for (const id of ["rep_2", "rep_1"]) {
    await host.runAutomation("tellOfReport", {
      record: { object: REPORT, id, data: { comment: "cmt_1" } },
    } as never);
  }
  expect(host.notifications).toHaveLength(1);
});

it("closes the reports of what was deleted, and no others", async () => {
  const report = { person: "per_mei", reason: "spam", state: "open" };
  const host = hostWith({
    [REPORT]: [
      { id: "rep_1", comment: "cmt_1", ...report },
      { id: "rep_2", post: "pst_1", ...report },
      { id: "rep_3", post: "pst_2", ...report },
    ],
  });
  const deleted = (object: string, id: string) => ({ record: { object, id, data: {} } }) as never;
  await host.runAutomation("commentDeleted", deleted(COMMENT, "cmt_1"));
  await host.runAutomation("postDeleted", deleted(POST, "pst_1"));
  expect(states(host, REPORT)).toEqual(["removed", "removed", "open"]);
});

it("shows the starter list to whoever checks reports", async () => {
  const { words } = await hostWith().runTool<{ words: string[] }>("starterWords", {});
  expect(words.length).toBeGreaterThan(20);
});

it("a first post waits for the house rules, and a blocked word is refused first", async () => {
  const standing = {
    on: true,
    refusal: null,
    pausedUntil: null,
    everyone: true,
    replies: {},
    settings: { houseRules: "Be kind.", blockedWords: "badger" },
  };
  const made: unknown[] = [];
  let seen: string | null = null;
  const host = createTestHost(extension, {
    operations: {
      "circle.standing": () => standing,
      "my.list": () => ({
        items: seen ? [{ id: "pro_1", values: { rulesSeenAt: seen } }] : [],
        nextCursor: null,
      }),
      "my.create": (input) => {
        made.push(input);
        return { id: "pst_1", values: {} };
      },
    },
  });
  const caller = { kind: "customer", customerId: "cus_1", personId: "per_tom" } as never;
  const write = (words: string) => host.runTool("write", { words }, { caller });
  const ruleOf = async (call: Promise<unknown>) => {
    const error = (await call.catch((e: unknown) => e)) as OpsCallError & { cause?: unknown };
    return JSON.stringify([error.details, error.message]);
  };
  expect(await ruleOf(write("Morning, badger"))).toContain("Change this before you post it");
  expect(await ruleOf(write("Morning all"))).toContain("house rules");
  expect(made).toEqual([]);
  seen = "2026-03-02T00:00:00.000Z";
  expect(await write("Morning all")).toEqual({ id: "pst_1" });
  expect(made).toHaveLength(1);
});
