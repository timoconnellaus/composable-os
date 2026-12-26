// Reads a pack's tools make about a circle, records people make for each other to read (stage 149,
// ADR 2090): whether the caller takes part, and how many replies a post has; and about the people
// shown to each other (stage 156, ADR 2160): the picture beside what someone wrote, and who is
// going to a class. The seam answers all of them (visibility/circle.ts, shown.ts); nothing here
// says who made or answered anything.
import { z } from "zod";
import { getObject } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { defineOperation } from "../operation.ts";
import { loadGeneralSettings } from "../settings.ts";
import { countReplies, readyCircle, shownName } from "../visibility/circle.ts";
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

export const circleStanding = defineOperation({
  name: "circle.standing",
  description:
    "From a tool called by a customer: whether they take part in a circle (posts people make for " +
    "each other) now. `on` is the business's switch; `refusal` is why this person reads and " +
    "makes nothing (`age`, `no_plan`) or null; `pausedUntil` is when staff's pause ends. " +
    "`everyone` says whether a post may be for everyone, `replies` which kinds of reply are on, " +
    "`photos` whether a post may have photos, `name` how others see this person, `business` the " +
    "business's name, " +
    "`settings` the settings the pack asks to be told. Read-only.",
  input: z.object({ object: postObject }),
  output: z.object({
    on: z.boolean(),
    refusal: z.enum(["age", "no_plan"]).nullable(),
    pausedUntil: z.string().nullable(),
    everyone: z.boolean(),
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
    "From a tool: how many replies of each kind (comments, likes) these posts of a circle have, " +
    "and whether one is the caller's own. A customer is told of the posts they may read, " +
    "counting only what they could read; staff of every live one. Who replied is never said. " +
    "Read-only.",
  input: z.object({
    object: postObject,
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
    const object = posts(input.object);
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
] as const;
