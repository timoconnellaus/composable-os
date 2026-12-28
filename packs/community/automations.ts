// Community's automations (stage 149).
//
// - tellOfReport: tells the admins that something was reported or that its author asked for
//   another look. It says neither the words nor who.
// - postDeleted, commentDeleted: closes the reports of what was deleted.
// - tellChat: alerts on the phone that something new was said in a chat; the host picks who.
// - clearOld: deletes what was said longer ago than the business keeps it, where it asked for that.
// - addBooked, fillGroup (in the part that needs Bookings): a group for a class type is the
//   people who book it, or for a child their parents. Someone who left it is never put back. An
//   event's group is in event-groups.ts.
import { defineAutomation, type ExtensionContext } from "@composable-os/sdk";
import {
  CHAT_MARK,
  COMMENT,
  GROUP,
  type HostRecord,
  MEMBER,
  MESSAGE,
  type Page,
  POST,
  REPORT,
} from "./names.ts";
import { alsoFor, joinsFor } from "./people.ts";
import { atOf, codeOf, text } from "./tools.ts";

const BOOKING = "bookings.booking";
/** Bookings that put a person in a class type's group. */
const BOOKED = ["booked", "attended"];
/** The most people one filling of a group adds: a group made for a busy class type. */
export const FILL = 500;

export const is = (field: string, value: unknown) => ({ field, op: "eq", value });

export const tellOfReport = defineAutomation({
  label: "Tell of something reported",
  description:
    "When someone reports a post, a comment or a message, tells the admins there is something to check. " +
    "Only the first report of each says so, and it never says what was written or who reported it.",
  trigger: { type: "record", object: REPORT, on: ["created"] },
  steps: [
    {
      name: "tell",
      label: "Tell the admins, the first time",
      reads: [REPORT],
      notifies: [{ to: "admins", message: "Something in Community was reported" }],
    },
  ],
  async run(event, step, ctx) {
    const data = event.record?.data ?? {};
    const field = text(data.comment) ? "comment" : text(data.message) ? "message" : "post";
    const about = text(data[field]);
    if (!about) return { skipped: "nothing reported" };
    return step.do("tell", async () => {
      const { items } = await ctx.ops.call<Page>("record.list", {
        object: REPORT,
        filter: { and: [is(field, about), is("state", "open")] },
        sort: { field: "createdAt", direction: "asc" },
        limit: 100,
      });
      // The oldest open one tells, not "the only one": two made at the same moment both find two
      // here, and then nobody would say so.
      const [first] = items.sort(
        (a, b) => (atOf(a) ?? "").localeCompare(atOf(b) ?? "") || (a.id < b.id ? -1 : 1),
      );
      if (!first || first.id !== event.record?.id) return { told: false };
      await ctx.notify("admins", {
        title: "Something in Community was reported",
        body: "It's hidden for whoever reported it. See why under To check, in Community.",
      });
      return { told: true };
    });
  },
});

const askedAgain = (object: string, what: string) =>
  defineAutomation({
    label: `Tell of a removed ${what} asked about again`,
    description:
      `When someone asks for another look at their removed ${what}, tells the admins there is ` +
      "something to check.",
    trigger: { type: "fieldChanged", object, field: "askedAgainAt", from: null },
    steps: [
      {
        name: "tell",
        label: "Tell the admins",
        notifies: [{ to: "admins", message: "Someone asked for another look" }],
      },
    ],
    async run(_event, step, ctx) {
      return step.do("tell", async () => {
        await ctx.notify("admins", {
          title: "Someone asked for another look",
          body: `Their ${what} was removed. It's under To check, in Community.`,
        });
        return { told: true };
      });
    },
  });

export const postAskedAgain = askedAgain(POST, "post");
export const commentAskedAgain = askedAgain(COMMENT, "comment");
export const messageAskedAgain = askedAgain(MESSAGE, "message");

/** The most reports closed when what they are about is deleted. */
const CLOSED = 500;

const closeReports = (object: string, field: "post" | "comment" | "message") =>
  defineAutomation({
    label: `Close the reports of a deleted ${field}`,
    description: `When a ${field} is deleted, closes its open reports: there is nothing left to check.`,
    trigger: { type: "record", object, on: ["deleted"] },
    steps: [
      {
        name: "close",
        label: "Close its reports",
        reads: [REPORT],
        writes: [{ object: REPORT, action: "update", count: CLOSED }],
      },
    ],
    async run(event, step, ctx) {
      const about = event.record?.id;
      if (!about) return { closed: 0 };
      return step.do("close", async () => {
        let closed = 0;
        while (closed < CLOSED) {
          const { items } = await ctx.ops.call<Page>("record.list", {
            object: REPORT,
            filter: { and: [is(field, about), is("state", "open")] },
            limit: 100,
          });
          for (const report of items) {
            await ctx.ops.call("record.update", {
              object: REPORT,
              id: report.id,
              values: { state: "removed" },
            });
          }
          closed += items.length;
          if (items.length < 100) break;
        }
        return { closed };
      });
    },
  });

export const postDeleted = closeReports(POST, "post");
export const commentDeleted = closeReports(COMMENT, "comment");
export const messageDeleted = closeReports(MESSAGE, "message");

/** The most people whose choice for one chat is read: more than any chat alerts. */
const MARKS = 5000;

export const tellChat = defineAutomation({
  label: "Alert people to a new chat message",
  description:
    "When something is said in a group's chat, alerts the people in it who have the app, as each " +
    "chose for that chat. It says the group and who wrote, never what.",
  trigger: { type: "record", object: MESSAGE, on: ["created"] },
  rails: { maxRunsPerMinute: 600, maxWritesPerHour: 100_000 },
  steps: [
    {
      name: "tell",
      label: "Alert whoever is in the chat",
      reads: [CHAT_MARK, MESSAGE],
      calls: ["circle.tell"],
    },
  ],
  async run(event, step, ctx) {
    const id = event.record?.id;
    const group = text(event.record?.data?.group);
    const answers = text(event.record?.data?.answers);
    if (!id || !group) return { told: 0 };
    return step.do("tell", async () => {
      const except: string[] = [];
      let cursor: string | null = null;
      do {
        const page: Page = await ctx.ops.call("record.list", {
          object: CHAT_MARK,
          filter: {
            and: [is("group", group), { field: "alerts", op: "in", value: ["replies", "none"] }],
          },
          limit: 100,
          ...(cursor ? { cursor } : {}),
        });
        for (const mark of page.items) {
          const person = text(mark.values.person);
          if (person) except.push(mark.values.alerts === "replies" ? `replies:${person}` : person);
        }
        cursor = page.nextCursor;
      } while (cursor && except.length < MARKS);
      // An answer to something they said alerts whoever asked for those.
      const answered = answers
        ? text(
            (await ctx.ops.call<HostRecord>("record.get", { object: MESSAGE, id: answers })).values
              .author,
          )
        : null;
      const { told } = await ctx.ops.call<{ told: number }>("circle.tell", {
        object: MESSAGE,
        id,
        except: except
          .filter((one) => one !== `replies:${answered}`)
          .map((one) => one.replace(/^replies:/, "")),
      });
      return { told };
    });
  },
});

/** The most messages cleared in one night; the rest go the next. */
const CLEARED = 2000;

/** Every report of these messages, answered or not. */
async function reportsOf(ctx: ExtensionContext, messages: string[]): Promise<HostRecord[]> {
  const out: HostRecord[] = [];
  let cursor: string | null = null;
  if (!messages.length) return out;
  do {
    const page: Page = await ctx.ops.call("record.list", {
      object: REPORT,
      filter: { field: "message", op: "in", value: messages },
      limit: 100,
      ...(cursor ? { cursor } : {}),
    });
    out.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor);
  return out;
}

/** A report without its copy of what was said: that it was made, and answered, stays. */
const forget = (ctx: ExtensionContext, report: HostRecord) =>
  ctx.ops.call("record.update", { object: REPORT, id: report.id, values: { said: null } });

export const clearOld = defineAutomation({
  label: "Delete old chat messages",
  description:
    "Each night, where Delete old chat messages is on, deletes what was said in group chats longer " +
    "ago than the months kept, and the copies kept with answered reports. One with an open report " +
    "stays until it is answered.",
  trigger: { type: "schedule", cron: "30 3 * * *" },
  steps: [
    {
      name: "clear",
      label: "Delete what is past its time",
      reads: [MESSAGE, REPORT],
      writes: [
        { object: MESSAGE, action: "update", count: CLEARED },
        { object: REPORT, action: "update", count: CLEARED },
      ],
      calls: ["extensionSettings.list"],
    },
  ],
  async run(_event, step, ctx) {
    return step.do("clear", async () => {
      const { items: own } = await ctx.ops.call<{ items: { values: Record<string, unknown> }[] }>(
        "extensionSettings.list",
        { extension: "community" },
      );
      const settings = own[0]?.values ?? {};
      const months = Number(settings.keepChatsMonths);
      if (settings.clearOldChats !== true || !(months >= 1)) return { cleared: 0 };
      const before = new Date();
      before.setUTCMonth(before.getUTCMonth() - months);
      let cleared = 0;
      let cursor: string | null = null;
      // Oldest first, a page at a time: what someone reported and nobody answered is passed over.
      do {
        const page: Page = await ctx.ops.call("record.list", {
          object: MESSAGE,
          filter: {
            and: [
              { field: "state", op: "neq", value: "cleared" },
              { field: "createdAt", op: "lt", value: before.toISOString() },
            ],
          },
          sort: { field: "createdAt", direction: "asc" },
          limit: 100,
          ...(cursor ? { cursor } : {}),
        });
        const reports = await reportsOf(
          ctx,
          page.items.map((message) => message.id),
        );
        const waiting = new Set(
          reports.filter((r) => r.values.state === "open").map((r) => text(r.values.message)),
        );
        for (const message of page.items) {
          if (waiting.has(message.id)) continue;
          await ctx.ops.call("record.update", {
            object: MESSAGE,
            id: message.id,
            values: { state: "cleared", words: null, photo: null, shownName: null, author: null },
          });
          cleared++;
        }
        for (const report of reports) {
          if (waiting.has(text(report.values.message)) || !text(report.values.said)) continue;
          await forget(ctx, report);
        }
        cursor = page.nextCursor;
      } while (cursor && cleared < CLEARED);
      // A copy whose message was deleted another way goes once the report itself is past the time.
      const { items: left } = await ctx.ops.call<Page>("record.list", {
        object: REPORT,
        filter: {
          and: [
            { field: "state", op: "neq", value: "open" },
            { field: "said", op: "is_not_null" },
            { field: "createdAt", op: "lt", value: before.toISOString() },
          ],
        },
        limit: 100,
      });
      for (const report of left) await forget(ctx, report);
      return { cleared };
    });
  },
});

/**
 * Puts a person in a group once: whoever is in it, or left it, is left as they are. A parent
 * already there for one child is there for the other who books as well. Whoever stopped going to an
 * event is back in its group when they go after all.
 */
export async function add(
  ctx: ExtensionContext,
  group: string,
  person: string,
  child: string | null,
): Promise<boolean> {
  const { items } = await ctx.ops.call<Page>("record.list", {
    object: MEMBER,
    filter: { and: [is("group", group), is("person", person)] },
    limit: 1,
  });
  const before = items[0];
  if (before) {
    if (child && before.values.state === "in") await alsoFor(ctx, before, [child]);
    if (before.values.state !== "gone") return false;
    const values = { state: "in", forChild: child ? [child] : null };
    await ctx.ops.call("record.update", { object: MEMBER, id: before.id, values });
    return true;
  }
  try {
    await ctx.ops.call("record.create", {
      object: MEMBER,
      values: { group, person, state: "in", ...(child ? { forChild: [child] } : {}) },
    });
    return true;
  } catch (error) {
    if (codeOf(error) === "conflict") return false;
    throw error;
  }
}

/** Puts people in a group, and for a child their parents. How many were added. */
export async function addAll(
  ctx: ExtensionContext,
  group: string,
  people: readonly string[],
): Promise<number> {
  let added = 0;
  for (let i = 0; i < people.length; i += 50) {
    for (const joins of await joinsFor(ctx, people.slice(i, i + 50))) {
      for (const one of joins.join) {
        if (await add(ctx, group, one, joins.child ? joins.person : null)) added++;
      }
    }
  }
  return added;
}

const classGroups = (classType: string) => ({
  and: [is("people", "rule"), is("state", "active"), is("classType", classType)],
});

export const addBooked = defineAutomation({
  label: "Add people to a class type's group",
  description:
    "When someone books a class, puts them in the groups for its class type; for a child, their " +
    "parents and never the child. Someone who left a group is not put back.",
  trigger: { type: "record", object: BOOKING, on: ["created"] },
  steps: [
    {
      name: "add",
      label: "Put them in the class type's groups",
      reads: [GROUP, MEMBER],
      writes: [
        { object: MEMBER, action: "create", count: 40 },
        { object: MEMBER, action: "update", count: 40 },
      ],
      calls: ["circle.whoJoins"],
    },
  ],
  async run(event, step, ctx) {
    const person = text(event.record?.data?.person);
    const classType = text(event.record?.data?.classType);
    const state = text(event.record?.data?.state);
    if (!person || !classType || !state || !BOOKED.includes(state)) return { added: 0 };
    return step.do("add", async () => {
      const { items } = await ctx.ops.call<Page>("record.list", {
        object: GROUP,
        filter: classGroups(classType),
        limit: 10,
      });
      if (!items.length) return { added: 0 };
      let added = 0;
      for (const group of items) added += await addAll(ctx, group.id, [person]);
      return { added };
    });
  },
});

export const fillGroup = defineAutomation({
  label: "Fill a class type's new group",
  description: `When a group is made for a class type, puts in the last ${FILL} people who booked one, and for a child their parents.`,
  trigger: { type: "record", object: GROUP, on: ["created"] },
  steps: [
    {
      name: "fill",
      label: "Put in the people who booked it",
      reads: [BOOKING, MEMBER],
      writes: [
        { object: MEMBER, action: "create", count: FILL * 2 },
        { object: MEMBER, action: "update", count: FILL },
      ],
      calls: ["circle.whoJoins"],
    },
  ],
  async run(event, step, ctx) {
    const group = event.record?.id;
    const classType = text(event.record?.data?.classType);
    if (!group || !classType || event.record?.data?.people !== "rule") return { added: 0 };
    return step.do("fill", async () => {
      const people = new Set<string>();
      let cursor: string | null = null;
      // Ten pages at most: the newest thousand bookings of the class type.
      for (let page = 0; page < 10 && people.size < FILL; page++) {
        const found: Page = await ctx.ops.call("record.list", {
          object: BOOKING,
          filter: {
            and: [is("classType", classType), { field: "state", op: "in", value: BOOKED }],
          },
          sort: { field: "createdAt", direction: "desc" },
          limit: 100,
          ...(cursor ? { cursor } : {}),
        });
        for (const booking of found.items as HostRecord[]) {
          const person = text(booking.values.person);
          if (person && people.size < FILL) people.add(person);
        }
        cursor = found.nextCursor;
        if (!cursor) break;
      }
      return { added: await addAll(ctx, group, [...people]) };
    });
  },
});
