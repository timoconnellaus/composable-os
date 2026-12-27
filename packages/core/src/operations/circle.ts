// Reads a pack's tools make about a circle, records people make for each other to read (stage 149,
// ADR 2090): whether the caller takes part, and how many replies a post has; and about the people
// shown to each other (stage 156, ADR 2160): the picture beside what someone wrote, and who is
// going to a class. The seam answers all of them (visibility/circle.ts, shown.ts); nothing here
// says who made or answered anything.
import { z } from "zod";
import { keepChatAlerts } from "../chat/alerts.ts";
import { getObject } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { defineOperation } from "../operation.ts";
import { sendReadyPushes } from "../routine-mail/pushes.ts";
import { loadGeneralSettings } from "../settings.ts";
import {
  chatAlertFor,
  chatStates,
  chatsOn,
  countReplies,
  mayChat,
  readsMessage,
  readyCircle,
  shownName,
  whoJoins,
} from "../visibility/circle.ts";
import { unknownObject } from "../visibility/customer.ts";
import { GOING_SHOWN, makersPictures, readGoing } from "../visibility/shown.ts";

const postObject = z
  .string()
  .min(1)
  .max(81)
  .describe("The object whose records are the circle's posts, e.g. `community.post`");

function posts(name: string): ObjectDefinition {
  const object = getObject(name);
  if (object?.circle?.role !== "post") throw unknownObject(name);
  return object;
}

const messageObject = z
  .string()
  .min(1)
  .max(81)
  .describe("The object whose records are said in the circle's chats, e.g. `community.message`");

function messages(name: string): ObjectDefinition {
  const object = getObject(name);
  if (object?.circle?.role !== "message") throw unknownObject(name);
  return object;
}

export const circleStanding = defineOperation({
  name: "circle.standing",
  description:
    "From a tool called by a customer: whether they take part in a circle (posts people make for " +
    "each other) now. `on` is the business's switch; `refusal` is why this person reads and " +
    "makes nothing (`age`, `no_plan`) or null; `pausedUntil` is when staff's pause ends. " +
    "`everyone` says whether a post may be for everyone, `chats` whether they may be in a chat " +
    "(chats are on, and they take part or a child of theirs does), `replies` which kinds of reply " +
    "are on, `photos` whether a post may have photos, `name` how others see this person, " +
    "`business` the business's name, " +
    "`settings` the settings the pack asks to be told. Read-only.",
  input: z.object({ object: postObject }),
  output: z.object({
    on: z.boolean(),
    refusal: z.enum(["age", "no_plan"]).nullable(),
    pausedUntil: z.string().nullable(),
    everyone: z.boolean(),
    chats: z.boolean(),
    replies: z.record(z.string(), z.boolean()),
    photos: z.boolean(),
    name: z.string().describe('First name and last initial, as others see them: "Priya N"'),
    business: z.string().nullable(),
    settings: z.record(z.string(), z.unknown()),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["customer"],
  toolOnly: true,
  // It reads the caller's plans, the child mark and the pack's settings.
  hostInternal: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const object = posts(input.object);
    const standing = await readyCircle({ db: ctx.db, principal: ctx.principal }, object);
    if (!standing) throw unknownObject(input.object);
    const { group, photos } = standing.circle.post.part;
    const [name, general] = await Promise.all([
      shownName(ctx.db, standing.personId),
      loadGeneralSettings(ctx.db),
    ]);
    return {
      on: standing.on,
      refusal: standing.refusal,
      pausedUntil: standing.pausedUntil,
      chats: chatsOn(standing) && mayChat(standing),
      everyone: !group?.everyone || standing.setting(group.everyone),
      replies: Object.fromEntries(
        standing.circle.replies.map(({ object: reply, part }) => [
          reply.name,
          !part.on || standing.setting(part.on),
        ]),
      ),
      photos: photos !== undefined && standing.setting(photos.on),
      name,
      business: general.orgName,
      settings: { ...standing.told },
    };
  },
});

export const circleReplies = defineOperation({
  name: "circle.replies",
  description:
    "From a tool: how many replies of each kind (comments, likes) these posts of a circle, or " +
    "messages in its chats, have, " +
    "and whether one is the caller's own. A customer is told of the posts they may read, " +
    "counting only what they could read; staff of every live one. Who replied is never said. " +
    "Read-only.",
  input: z.object({
    object: z
      .string()
      .min(1)
      .max(81)
      .describe("The posts' object, or the messages', e.g. `community.post`"),
    ids: z.array(z.string().min(1).max(64)).min(1).max(100),
  }),
  output: z.object({
    posts: z.array(
      z.object({
        id: z.string(),
        replies: z.record(z.string(), z.object({ count: z.number().int(), mine: z.boolean() })),
      }),
    ),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer"],
  toolOnly: true,
  // It counts others' replies, of which it lists none.
  hostInternal: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const role = getObject(input.object)?.circle?.role;
    const object = role === "message" ? messages(input.object) : posts(input.object);
    const principal = ctx.onBehalfOf ?? ctx.principal;
    const counts = await countReplies({ db: ctx.db, principal }, object, input.ids);
    return {
      posts: input.ids.flatMap((id) => {
        const replies = counts.get(id);
        return replies ? [{ id, replies }] : [];
      }),
    };
  },
});

export const circleChats = defineOperation({
  name: "circle.chats",
  description:
    "From a tool called by a customer: the chats they are in, each with how many people its " +
    "group has (null: everyone's), whether anyone is in it for a child, how many of others' messages are new since the moment given " +
    "for it, and the id of the newest message they read. Empty for someone in none. Never who " +
    "is in one. Read-only.",
  input: z.object({
    object: messageObject,
    since: z
      .array(z.object({ group: z.string().min(1).max(64), at: z.string().datetime() }))
      .max(100)
      .default([])
      .describe("When they last read each chat"),
  }),
  output: z.object({
    chats: z.array(
      z.object({
        group: z.string(),
        people: z.number().int().nullable(),
        children: z.boolean(),
        unread: z.number().int(),
        last: z.string().nullable(),
      }),
    ),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["customer"],
  toolOnly: true,
  // It counts others' messages and places.
  hostInternal: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const since = new Map(input.since.map(({ group, at }) => [group, at]));
    const reader = { db: ctx.db, principal: ctx.principal };
    return { chats: await chatStates(reader, messages(input.object), since) };
  },
});

export const circleWhoJoins = defineOperation({
  name: "circle.whoJoins",
  description:
    "From a pack's own code: who to put in a group for each of these people. Themselves or, for " +
    "a child, their live parents and guardians and never the child. Someone who is gone, or a " +
    "child with no parent on record, gives nobody. Read-only.",
  input: z.object({ people: z.array(z.string().min(1).max(64)).min(1).max(50) }),
  output: z.object({
    people: z.array(
      z.object({ person: z.string(), child: z.boolean(), join: z.array(z.string()) }),
    ),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff"],
  toolOnly: true,
  automationsToo: true,
  mcp: { expose: false },
  handler: async (input, ctx) => ({ people: await whoJoins(ctx.db, input.people) }),
});

/** The most people one message is told to: a chat for a busy class type. */
const TOLD_MAX = 500;

export const circleTell = defineOperation({
  name: "circle.tell",
  description:
    "From a pack's own code: alerts on the app that something new was said in a chat. The host " +
    "picks who, asking for each person what their own app would ask: whoever may read this " +
    "message now, never the person who wrote it, anyone they blocked or were blocked by, or the " +
    "people named in `except`. It says the chat's name and who wrote, never what. Quiet hours " +
    "hold it. Telling twice sends once.",
  input: z.object({
    object: messageObject,
    id: z.string().min(1).max(64),
    except: z
      .array(z.string().min(1).max(64))
      .max(5000)
      .default([])
      .describe("People who asked for no alert from this chat, or only for replies to them"),
  }),
  output: z.object({ told: z.number().int() }),
  permission: "records:write",
  risk: "write",
  audiences: ["staff"],
  toolOnly: true,
  automationsToo: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const object = messages(input.object);
    const alert = await chatAlertFor(ctx.db, object, input.id);
    if (!alert) return { told: 0 };
    const skip = new Set(input.except);
    const candidates = alert.candidates.filter((id) => !skip.has(id)).slice(0, TOLD_MAX);
    const people: string[] = [];
    for (let i = 0; i < candidates.length; i += 8) {
      const some = candidates.slice(i, i + 8);
      const reads = await Promise.all(
        some.map((person) => readsMessage(ctx.db, person, object, input.id)),
      );
      people.push(...some.filter((_, at) => reads[at]));
    }
    const ready = await keepChatAlerts(ctx.db, {
      message: input.id,
      about: alert.about,
      title: alert.title,
      body: `New message from ${alert.from}`,
      people,
      now: ctx.now,
    });
    if (ready.length) {
      await sendReadyPushes({ db: ctx.db, integrations: ctx.integrations }, { ids: ready });
    }
    return { told: people.length };
  },
});

const picture = z
  .string()
  .describe("Their picture (mfl_…): photo.open gives its address to whoever they are shown to");

export const circlePictures = defineOperation({
  name: "circle.pictures",
  description:
    "From a tool called by a customer: the picture of whoever wrote each of these posts or " +
    "comments of a circle, for those the caller reads whose writer has a picture. Never whose it " +
    "is, and never a child's. Read-only.",
  input: z.object({
    object: z.string().min(1).max(81).describe("The circle's posts, or its comments"),
    ids: z.array(z.string().min(1).max(64)).min(1).max(100),
  }),
  output: z.object({ pictures: z.array(z.object({ id: z.string(), picture })) }),
  permission: "records:read",
  risk: "read",
  audiences: ["customer"],
  toolOnly: true,
  // It reads whose each record is, which it says nothing of.
  hostInternal: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const object = getObject(input.object);
    if (!object?.circle) throw unknownObject(input.object);
    const pictures = await makersPictures(
      { db: ctx.db, principal: ctx.principal },
      object,
      input.ids,
    );
    return { pictures: [...pictures].map(([id, picture]) => ({ id, picture })) };
  },
});

export const circleGoing = defineOperation({
  name: "circle.going",
  description:
    "From a tool called by a customer: who is going to one record with places (a class), of those " +
    `who chose to be shown on class lists: how many, and up to ${GOING_SHOWN} by picture and short name. ` +
    "Only for someone who holds a place on it or holds a plan or pass; null for anyone else, or " +
    "when the business has it off. Never a child, and never how many are going in all. Read-only.",
  input: z.object({
    object: z.string().min(1).max(81).describe("The object with places, e.g. `bookings.class`"),
    id: z.string().min(1).max(64),
  }),
  output: z.object({
    going: z
      .object({
        count: z.number().int(),
        people: z.array(z.object({ name: z.string(), picture: picture.nullable() })),
      })
      .nullable(),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["customer"],
  toolOnly: true,
  // It reads others' places and what they chose, of which it says only what they said yes to.
  hostInternal: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const reader = { db: ctx.db, principal: ctx.principal };
    return { going: await readGoing(reader, input.object, input.id) };
  },
});

export const circleOperations = [
  circleStanding,
  circleReplies,
  circlePictures,
  circleGoing,
  circleChats,
  circleWhoJoins,
  circleTell,
] as const;
