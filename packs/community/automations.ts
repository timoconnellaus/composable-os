// Community's automations (stage 149).
//
// - tellOfReport: tells the admins that something was reported or that its author asked for
//   another look. It says neither the words nor who.
// - postDeleted, commentDeleted: closes the reports of what was deleted.
// - addBooked, fillGroup (in the part that needs Bookings): a group for a class type is the
//   people who book it. Someone who left it is never put back.
import { defineAutomation, type ExtensionContext } from "@composable-os/sdk";
import { COMMENT, GROUP, type HostRecord, MEMBER, type Page, POST, REPORT } from "./names.ts";
import { atOf, codeOf, text } from "./tools.ts";

const BOOKING = "bookings.booking";
/** Bookings that put a person in a class type's group. */
const BOOKED = ["booked", "attended"];
/** The most people one filling of a group adds: a group made for a busy class type. */
export const FILL = 500;

const is = (field: string, value: unknown) => ({ field, op: "eq", value });

export const tellOfReport = defineAutomation({
  label: "Tell of something reported",
  description:
    "When someone reports a post or a comment, tells the admins there is something to check. " +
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
    const field = text(data.comment) ? "comment" : "post";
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

/** The most reports closed when what they are about is deleted. */
const CLOSED = 500;

const closeReports = (object: string, field: "post" | "comment") =>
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

/** Puts a person in a group once: whoever is in it, or left it, is left as they are. */
export async function add(ctx: ExtensionContext, group: string, person: string): Promise<boolean> {
  const { items } = await ctx.ops.call<Page>("record.list", {
    object: MEMBER,
    filter: { and: [is("group", group), is("person", person)] },
    limit: 1,
  });
  if (items.length) return false;
  try {
    await ctx.ops.call("record.create", { object: MEMBER, values: { group, person, state: "in" } });
    return true;
  } catch (error) {
    if (codeOf(error) === "conflict") return false;
    throw error;
  }
}

const classGroups = (classType: string) => ({
  and: [is("people", "rule"), is("state", "active"), is("classType", classType)],
});

export const addBooked = defineAutomation({
  label: "Add people to a class type's group",
  description:
    "When someone books a class, puts them in the groups for its class type. Someone who left a " +
    "group is not put back.",
  trigger: { type: "record", object: BOOKING, on: ["created"] },
  steps: [
    {
      name: "add",
      label: "Put them in the class type's groups",
      reads: [GROUP, MEMBER],
      writes: [{ object: MEMBER, action: "create", count: 10 }],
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
      let added = 0;
      for (const group of items) if (await add(ctx, group.id, person)) added++;
      return { added };
    });
  },
});

export const fillGroup = defineAutomation({
  label: "Fill a class type's new group",
  description: `When a group is made for a class type, puts in the last ${FILL} people who booked one.`,
  trigger: { type: "record", object: GROUP, on: ["created"] },
  steps: [
    {
      name: "fill",
      label: "Put in the people who booked it",
      reads: [BOOKING, MEMBER],
      writes: [{ object: MEMBER, action: "create", count: FILL }],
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
      let added = 0;
      for (const person of people) if (await add(ctx, group, person)) added++;
      return { added };
    });
  },
});
