// The chat tools and what happens around a message. Who may be in a chat, read it or be alerted is
// the host's: apps/runner/test/community-chat.test.ts and packages/core/test/circle-chat.test.ts.
import { OpsCallError } from "@composable-os/sdk";
import { createTestHost } from "@composable-os/sdk/testing";
import { expect, it } from "vitest";
import extension from "../index.ts";

const MESSAGE = "community.message";
const MARK = "community.chatmark";
const MEMBER = "community.member";
const GROUP = "community.group";
type Row = { id: string } & Record<string, unknown>;
type Values = Record<string, unknown>;

/** The pack beside a business's records; `tell` and `joins` keep what the host was asked. */
function gym(over: Record<string, Row[]> = {}, settings: Values = {}) {
  const told: Values[] = [];
  const host = createTestHost(extension, {
    records: {
      [GROUP]: [
        {
          id: "grp_run",
          name: "Run Club",
          state: "active",
          people: "join",
          chat: true,
          chatOpen: true,
        },
      ],
      [MESSAGE]: [
        {
          id: "msg_1",
          group: "grp_run",
          key: "abcdefgh1",
          words: "Slow ones stay home",
          author: "per_dean",
          shownName: "Dean H",
          kind: "member",
          state: "shown",
          createdAt: "2026-03-01T09:00:00.000Z",
        },
      ],
      ...over,
    },
    operations: {
      "extensionSettings.list": () => ({
        items: [
          { values: { chats: true, childrenPhotos: false, keepChatsMonths: 24, ...settings } },
        ],
      }),
      "circle.replies": (input) => ({
        posts: (input.ids as string[]).map((id) => ({ id, replies: {} })),
      }),
      "circle.tell": (input) => {
        told.push(input as Values);
        return { told: 1 };
      },
      "circle.whoJoins": (input) => ({
        // The host leaves out somebody in the Trash.
        people: (input.people as string[])
          .filter((person) => !person.startsWith("trash_"))
          .map((person) =>
            person.startsWith("kid_")
              ? { person, child: true, join: ["per_priya"] }
              : { person, child: false, join: [person] },
          ),
      }),
    },
  });
  const rows = (object: string) => [...(host.records.get(object)?.values() ?? [])] as Row[];
  return { host, told, rows };
}

/** One member's side: the host's answers for `chats`, `chat` and their own acts. */
function app(standing: Values = {}, clash?: string, chat: Values = {}) {
  const calls: [string, Values][] = [];
  const act = (name: string) => (input: unknown) => {
    calls.push([name, input as Values]);
    if (clash === "stale" && name === "create") {
      throw new OpsCallError("conflict", "Changed since", { reason: "stale" });
    }
    if (clash && name === "create") {
      throw new OpsCallError(clash, "Already there", { rule: "unique" });
    }
    return { id: "new_1", values: {} };
  };
  const rows: Record<string, Row[]> = {
    [GROUP]: [
      { id: "grp_kids", name: "Junior Gymnastics", children: true, chatOpen: true },
      { id: "grp_open", name: "Open gym", chatOpen: true },
    ],
    [MEMBER]: [{ id: "mem_1", group: "grp_kids", state: "in", forChild: ["per_leo", "per_ivy"] }],
    [MESSAGE]: [
      {
        id: "msg_1",
        group: "grp_kids",
        words: "Beam on Saturday",
        shownName: "Tess",
        kind: "staff",
        state: "shown",
      },
      {
        id: "msg_2",
        group: "grp_kids",
        words: null,
        shownName: "Priya N",
        author: "per_priya",
        kind: "member",
        state: "gone",
        answers: "msg_1",
      },
    ],
    [MARK]: [],
    "community.profile": [{ id: "pro_1", rulesSeenAt: "2026-03-01T00:00:00.000Z" }],
  };
  const page = (object: unknown) => ({
    items: (rows[String(object)] ?? []).map(({ id, ...values }) => ({ id, values })),
    nextCursor: null,
  });
  const host = createTestHost(extension, {
    operations: {
      "circle.standing": () => ({
        on: false,
        chats: true,
        refusal: null,
        pausedUntil: null,
        everyone: false,
        replies: {},
        settings: { houseRules: "Be kind.", contact: "", childrenPhotos: false },
        ...standing,
      }),
      "circle.chats": () => ({
        chats: [
          { group: "grp_kids", people: 8, children: true, unread: 2, last: "msg_2", ...chat },
        ],
      }),
      "circle.replies": (input) => ({
        posts: (input.ids as string[]).map((id) => ({
          id,
          replies: { "community.messagelike": { count: 4, mine: false } },
        })),
      }),
      "me.family": () => ({
        self: "per_priya",
        dependants: [
          { personId: "per_leo", name: "Leo Nair" },
          { personId: "per_ivy", name: "Ivy Nair" },
        ],
        guardians: [],
      }),
      "my.list": (input) => page(input.object),
      "my.get": (input) => page(input.object).items.find((row) => row.id === input.id),
      "my.create": act("create"),
      "my.update": act("update"),
      "my.delete": act("delete"),
    },
  });
  const caller = { kind: "customer", customerId: "cus_1", personId: "per_priya" } as never;
  return {
    calls,
    run: <T = Values>(tool: string, input: Values = {}) => host.runTool<T>(tool, input, { caller }),
  };
}

it("chats: off in every business until someone turns them on, with a word about the lawyer", () => {
  const { chats, childrenPhotos, clearOldChats } = extension.settings ?? {};
  for (const setting of [chats, childrenPhotos, clearOldChats]) {
    expect(setting).toMatchObject({ default: false, personApproves: true });
    expect(setting?.description).toContain("lawyer");
  }
  expect(extension.objects?.group?.fields.chat).toMatchObject({ default: false });
});

it("chats says who a parent is there for by first name, and the last thing said", async () => {
  const { chats } = await app().run<{ chats: Values[] }>("chats");
  expect(chats).toMatchObject([
    {
      name: "Junior Gymnastics",
      forChild: "Leo and Ivy",
      parents: true,
      unread: 2,
      youMayLeave: true,
    },
  ]);
  expect(chats[0]?.last).toMatchObject({ gone: true, name: "Priya N", words: null });
});

it("chat gives names, never ids, and quotes what a message answers", async () => {
  const said = await app().run<{ messages: Values[] }>("chat", { chatId: "grp_kids" });
  expect(said.messages).toMatchObject([
    { name: "Tess", staff: true, yours: false, likes: { count: 4 } },
    { yours: true, gone: true, answers: { name: "Tess", words: "Beam on Saturday" } },
  ]);
  expect(JSON.stringify(said)).not.toContain("per_");
  await expect(app().run("chat", { chatId: "grp_other" })).rejects.toThrow("not in this chat");
});

it("say: sent twice is sent once, and a photo waits in a children's class's chat", async () => {
  const words = { chatId: "grp_kids", key: "phone-key-1", words: "He loved it" };
  const { run, calls } = app();
  await run("say", words);
  expect(calls).toEqual([
    [
      "create",
      {
        object: MESSAGE,
        values: { group: "grp_kids", key: "phone-key-1", words: "He loved it" },
      },
    ],
  ]);
  expect(await app({}, "conflict").run("say", words)).toEqual({ sent: true });
  // Any other clash did not keep it: the phone must know.
  await expect(app({}, "stale").run("say", words)).rejects.toThrow("Changed since");
  await expect(app({}, "forbidden").run("say", words)).rejects.toThrow();
  await expect(run("say", { ...words, words: undefined })).rejects.toThrow();
  await expect(run("say", { ...words, photo: "fil_1" })).rejects.toThrow("Photos are off");
  // One the business never said is a children's, with another member's child in it, is one too.
  const other = (children: boolean) => app({}, undefined, { group: "grp_open", children });
  const photo = { ...words, chatId: "grp_open", photo: "fil_1" };
  await expect(other(true).run("say", photo)).rejects.toThrow("Photos are off");
  expect(await other(false).run("say", photo)).toEqual({ sent: true });
  const allowed = app({ settings: { childrenPhotos: true } });
  expect(await allowed.run("say", { ...words, photo: "fil_1" })).toEqual({ sent: true });
  await expect(run("say", { ...words, words: "what a wh0re" })).rejects.toThrow(
    "Change this before you send it",
  );
});

it("unsend takes the words and the photo; likeMessage, readChat and chatAlerts are their own", async () => {
  const { run, calls } = app();
  await run("unsend", { messageId: "msg_2" });
  expect(calls[0]?.[1]).toMatchObject({ values: { state: "gone", words: null, photo: null } });
  expect(await run("likeMessage", { messageId: "msg_1" })).toEqual({ on: true });
  expect(await app({}, "conflict").run("likeMessage", { messageId: "msg_1" })).toEqual({
    on: true,
  });
  await run("readChat", { chatId: "grp_kids" });
  await run("chatAlerts", { chatId: "grp_kids", alerts: "replies" });
  expect(calls.at(-1)?.[1]).toMatchObject({
    object: MARK,
    values: { group: "grp_kids", alerts: "replies" },
  });
});

it("staffChats, staffChatOpen and staffSay: under a first name, marked staff, and closed when off", async () => {
  const { host, rows } = gym();
  const listed = await host.runTool<{ chats: Values[] }>("staffChats", {});
  expect(listed).toMatchObject({
    on: true,
    chats: [{ name: "Run Club", people: 0, last: { name: "Dean H" } }],
  });
  const caller = { kind: "staff", userId: "usr_1", name: "Tess Walker" } as never;
  const say = { chatId: "grp_run", key: "screen-key-1", words: "Moved to 7", answers: "msg_1" };
  await host.runTool("staffSay", say, { caller });
  expect(rows(MESSAGE)).toHaveLength(2);
  expect(rows(MESSAGE)[1]).toMatchObject({ kind: "staff", shownName: "Tess", words: "Moved to 7" });
  const open = await host.runTool<{ messages: Values[] }>("staffChatOpen", { chatId: "grp_run" });
  expect(open.messages).toHaveLength(2);
  expect(extension.tools?.staffSay).toMatchObject({ personApproves: true });
  await expect(gym({}, { chats: false }).host.runTool("staffSay", say, { caller })).rejects.toThrow(
    "This chat is closed",
  );
});

it("staffSay: a photo waits where anyone is there for a child, whatever the group says", async () => {
  const caller = { kind: "staff", userId: "usr_1", name: "Tess Walker" } as never;
  const photo = { chatId: "grp_run", key: "screen-key-2", photo: "fil_1" };
  const place = (state: string, forChild: string[] | null) => ({
    [MEMBER]: [{ id: "mem_1", group: "grp_run", person: "per_priya", state, forChild }],
  });
  const { host } = gym(place("in", ["kid_leo"]));
  await expect(host.runTool("staffSay", photo, { caller })).rejects.toThrow("Photos are off");
  expect(await host.runTool("staffChats", {})).toMatchObject({ chats: [{ parents: true }] });
  for (const over of [place("left", ["kid_leo"]), place("in", null)]) {
    const open = gym(over).host;
    const own = { ...photo, photo: open.upload({ by: "usr_1", members: "shared" }) };
    expect(await open.runTool("staffSay", own, { caller })).toEqual({ sent: true });
  }
});

it("tellChat leaves out whoever asked for none, or for answers to them alone", async () => {
  const mark = (id: string, person: string, alerts: string) => ({
    id,
    group: "grp_run",
    person,
    alerts,
  });
  const said = { group: "grp_run", words: "Hi", author: "per_tom", state: "shown" };
  const { host, told } = gym({
    [MESSAGE]: [
      { id: "msg_1", ...said, author: "per_dean" },
      { id: "msg_2", ...said },
      { id: "msg_3", ...said, answers: "msg_1" },
    ],
    [MARK]: [
      mark("mrk_1", "per_dean", "replies"),
      mark("mrk_2", "per_mei", "replies"),
      mark("mrk_3", "per_kai", "none"),
      mark("mrk_4", "per_tom", "all"),
    ],
  });
  for (const id of ["msg_2", "msg_3"]) {
    await host.runAutomation("tellChat", { record: { object: MESSAGE, id } } as never);
  }
  const except = told.map((one) => [...(one.except as string[])].sort());
  expect(except).toEqual([
    ["per_dean", "per_kai", "per_mei"],
    ["per_kai", "per_mei"],
  ]);
});

it("clearOld deletes nothing until it is on, and keeps what someone reported", async () => {
  const old = (id: string) => ({
    id,
    group: "grp_run",
    words: "Old news",
    author: "per_dean",
    shownName: "Dean H",
    state: "shown",
    createdAt: "2020-01-01T00:00:00.000Z",
  });
  const at = "2020-01-02T00:00:00.000Z";
  const recent = { ...old("msg_new"), createdAt: new Date().toISOString() };
  const over = {
    [MESSAGE]: [old("msg_1"), old("msg_2"), recent],
    "community.report": [
      { id: "rep_1", message: "msg_2", state: "open", said: "Old news", createdAt: at },
      { id: "rep_2", message: "msg_1", state: "kept", said: "Old news", createdAt: at },
      { id: "rep_3", message: "msg_deleted", state: "removed", said: "Older", createdAt: at },
    ],
  };
  const off = gym(over);
  await off.host.runAutomation("clearOld", {} as never);
  expect(off.rows(MESSAGE).map((row) => row.state)).toEqual(["shown", "shown", "shown"]);
  const on = gym(over, { clearOldChats: true });
  await on.host.runAutomation("clearOld", {} as never);
  expect(on.rows(MESSAGE).map((row) => [row.id, row.state, row.words])).toEqual([
    ["msg_1", "cleared", null],
    ["msg_2", "shown", "Old news"],
    ["msg_new", "shown", "Old news"],
  ]);
  const copies = on.rows("community.report").map((row) => row.said ?? null);
  expect(copies).toEqual(["Old news", null, null]);
});

it("clearOld reads past a page of messages whose reports are all open", async () => {
  const many = Array.from({ length: 130 }, (_, i) => ({
    id: `msg_${String(i).padStart(3, "0")}`,
    group: "grp_run",
    words: "Old",
    state: "shown",
    createdAt: new Date(Date.UTC(2020, 0, 1, 0, i)).toISOString(),
  }));
  const reports = many.slice(0, 120).map((one, i) => ({
    id: `rep_${i}`,
    message: one.id,
    state: "open",
    createdAt: one.createdAt,
  }));
  const { host, rows } = gym(
    { [MESSAGE]: many, "community.report": reports },
    { clearOldChats: true },
  );
  await host.runAutomation("clearOld", {} as never);
  const cleared = rows(MESSAGE).flatMap((row) => (row.state === "cleared" ? [row.id] : []));
  expect(cleared).toEqual(many.slice(120).map((one) => one.id));
});

it("messageAskedAgain tells who checks, and messageDeleted closes its reports", async () => {
  const { host, rows } = gym({
    "community.report": [{ id: "rep_1", message: "msg_1", state: "open" }],
  });
  const record = { object: MESSAGE, id: "msg_1", data: { words: "Slow ones stay home" } };
  await host.runAutomation("messageAskedAgain", { record } as never);
  expect(host.notifications).toHaveLength(1);
  expect(JSON.stringify(host.notifications)).not.toContain("Slow ones");
  await host.runAutomation("messageDeleted", { record } as never);
  expect(rows("community.report")[0]?.state).toBe("removed");
});

it("a child who books brings a parent in, never the child, and for each child of theirs", async () => {
  const booking = (id: string, classType: string, person: string) => ({
    id,
    classType,
    person,
    state: "booked",
  });
  const group = { state: "active", people: "rule" };
  const { host, rows } = gym({
    [GROUP]: [
      { id: "grp_kids", name: "Juniors", classType: "typ_kids", ...group },
      { id: "grp_open", name: "Open gym", classType: "typ_open", ...group },
    ],
    "bookings.booking": [
      booking("bkg_1", "typ_kids", "kid_leo"),
      booking("bkg_2", "typ_kids", "kid_ava"),
      booking("bkg_3", "typ_open", "per_tom"),
      booking("bkg_4", "typ_open", "kid_leo"),
    ],
    [MEMBER]: [],
  });
  for (const id of ["bkg_1", "bkg_2", "bkg_3", "bkg_4"]) {
    await host.runAutomation("addBooked", { record: { object: "bookings.booking", id } } as never);
  }
  const people = () => rows(MEMBER).map((row) => [row.group, row.person, row.forChild ?? null]);
  expect(people()).toEqual([
    ["grp_kids", "per_priya", ["kid_leo", "kid_ava"]],
    ["grp_open", "per_tom", null],
    ["grp_open", "per_priya", ["kid_leo"]],
  ]);

  const later = gym({
    [GROUP]: [{ id: "grp_new", name: "Juniors", classType: "typ_kids", ...group }],
    "bookings.booking": [booking("bkg_1", "typ_kids", "kid_leo")],
    [MEMBER]: [],
  });
  await later.host.runAutomation("fillGroup", {
    record: { object: GROUP, id: "grp_new" },
  } as never);
  expect(later.rows(MEMBER)).toMatchObject([{ person: "per_priya", forChild: ["kid_leo"] }]);
});

it("an event's group is whoever has a ticket, until they give it up or it is over", async () => {
  const ticket = (id: string, holder: string, state = "valid") => ({
    id,
    holder,
    state,
    event: "evt_1",
    order: "ord_1",
  });
  const group = { state: "active", people: "rule", name: "Fun day" };
  const people = (rows: (object: string) => Row[]) =>
    rows(MEMBER).map((row) => [row.person, row.state, row.forChild ?? null]);
  const tickets = [
    ticket("tkt_1", "per_priya"),
    ticket("tkt_2", "kid_leo"),
    ticket("tkt_3", "kid_ava"),
    ticket("tkt_4", "per_tom"),
  ];
  const { host, rows } = gym({
    [GROUP]: [{ id: "grp_day", event: "evt_1", ...group }],
    "ticketing.ticket": tickets,
    [MEMBER]: [],
  });
  const change = async (id: string, state?: string) => {
    const held = host.records.get("ticketing.ticket")?.get(id) as Row;
    if (state) held.state = state;
    await host.runAutomation("eventGoing", { record: { object: "ticketing.ticket", id } } as never);
  };
  for (const one of tickets) await change(one.id);
  // Priya goes herself, so Leo's and Ava's tickets put nobody else in.
  expect(people(rows)).toEqual([
    ["per_priya", "in", null],
    ["per_tom", "in", null],
  ]);
  await change("tkt_1", "void");
  expect(people(rows)[0]).toEqual(["per_priya", "in", ["kid_leo", "kid_ava"]]);
  await change("tkt_2", "void");
  await change("tkt_3", "void");
  expect(people(rows)[0]).toEqual(["per_priya", "gone", null]);
  await change("tkt_3", "valid");
  expect(people(rows)[0]).toEqual(["per_priya", "in", ["kid_ava"]]);
  // Tom left by himself: his ticket ticked at the door does not put him back.
  const tom = rows(MEMBER)[1] as Row;
  tom.state = "left";
  await change("tkt_4", "used");
  expect(people(rows)[1]).toEqual(["per_tom", "left", null]);

  const later = gym({
    [GROUP]: [
      { id: "grp_day", event: "evt_1", ...group },
      { id: "grp_next", event: "evt_2", ...group },
      { id: "grp_run", name: "Run Club", state: "active", people: "join" },
    ],
    "ticketing.ticket": [ticket("tkt_1", "kid_leo"), ticket("tkt_2", "per_tom", "void")],
    "ticketing.event": [
      { id: "evt_1", startsAt: "2020-01-01T09:00:00.000Z", endsAt: "2020-01-01T11:00:00.000Z" },
      { id: "evt_2", startsAt: "2999-01-01T09:00:00.000Z" },
    ],
    [MEMBER]: [],
  });
  await later.host.runAutomation("fillEventGroup", {
    record: { object: GROUP, id: "grp_day" },
  } as never);
  expect(people(later.rows)).toEqual([["per_priya", "in", ["kid_leo"]]]);
  await later.host.runAutomation("closeEventGroups", {} as never);
  expect(later.rows(GROUP).map((row) => row.state)).toEqual(["archived", "active", "active"]);
});

it("a ticket given up takes out nobody else who is going", async () => {
  const ticket = (id: string, holder: string, order = "ord_1") => ({
    id,
    holder,
    state: "valid",
    event: "evt_1",
    order,
  });
  const day = (tickets: Row[], members: Row[] = []) => {
    const { host, rows } = gym({
      [GROUP]: [{ id: "grp_day", event: "evt_1", state: "active", people: "rule" }],
      "ticketing.ticket": tickets,
      [MEMBER]: members,
    });
    return {
      people: () => rows(MEMBER).map((row) => [row.person, row.state, row.forChild ?? null]),
      async change(id: string, state = "valid") {
        (host.records.get("ticketing.ticket")?.get(id) as Row).state = state;
        const record = { object: "ticketing.ticket", id };
        await host.runAutomation("eventGoing", { record } as never);
      },
    };
  };
  // The child's ticket was handled before their parent's own: the parent still goes.
  const first = day([ticket("tkt_1", "kid_leo"), ticket("tkt_2", "per_priya")]);
  await first.change("tkt_1");
  await first.change("tkt_2");
  expect(first.people()).toEqual([["per_priya", "in", ["kid_leo"]]]);
  await first.change("tkt_1", "void");
  expect(first.people()).toEqual([["per_priya", "in", null]]);
  await first.change("tkt_2", "void");
  expect(first.people()).toEqual([["per_priya", "gone", null]]);

  // The parent on one order and the child on another.
  const two = day([ticket("tkt_1", "per_priya"), ticket("tkt_2", "kid_leo", "ord_2")]);
  await two.change("tkt_1");
  await two.change("tkt_2");
  await two.change("tkt_1", "void");
  expect(two.people()).toEqual([["per_priya", "in", ["kid_leo"]]]);
  await two.change("tkt_2", "void");
  expect(two.people()).toEqual([["per_priya", "gone", null]]);

  // One of two tickets of their own.
  const both = day([ticket("tkt_1", "per_tom"), ticket("tkt_2", "per_tom", "ord_2")]);
  await both.change("tkt_1");
  await both.change("tkt_1", "void");
  expect(both.people()).toEqual([["per_tom", "in", null]]);

  // Whoever gave it up is in the Trash: the others on the order stay.
  const trash = day(
    [ticket("tkt_1", "trash_ana"), ticket("tkt_2", "per_tom")],
    [{ id: "mem_1", group: "grp_day", person: "per_tom", state: "in" }],
  );
  await trash.change("tkt_1", "void");
  expect(trash.people()).toEqual([["per_tom", "in", null]]);
});

it("closes every event's group that is over, past one it can't read", async () => {
  const many = Array.from({ length: 101 }, (_, i) => `evt_${i}`);
  const { host, rows } = gym({
    [GROUP]: ["evt_trash", ...many, "evt_over"].map((event) => ({
      id: `grp_${event}`,
      event,
      state: "active",
      people: "rule",
    })),
    "ticketing.event": [
      ...many.map((id) => ({ id, startsAt: "2999-01-01T09:00:00.000Z" })),
      { id: "evt_over", startsAt: "2020-01-01T09:00:00.000Z" },
    ],
  });
  await host.runAutomation("closeEventGroups", {} as never);
  const closed = rows(GROUP).filter((row) => row.state === "archived");
  expect(closed.map((row) => row.event)).toEqual(["evt_over"]);
});
