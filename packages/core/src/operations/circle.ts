// Reads a pack's tools make about a circle, records people make for each other to read (stage 149,
// ADR 2090): whether the caller takes part, and how many replies a post has. The seam answers
// both (visibility/circle.ts); nothing here says who made or answered anything.
import { z } from "zod";
import { getObject } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { defineOperation } from "../operation.ts";
import { countReplies, readyCircle } from "../visibility/circle.ts";
import { unknownObject } from "../visibility/customer.ts";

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
    "`settings` the settings the pack asks to be told. Read-only.",
  input: z.object({ object: postObject }),
  output: z.object({
    on: z.boolean(),
    refusal: z.enum(["age", "no_plan"]).nullable(),
    pausedUntil: z.string().nullable(),
    everyone: z.boolean(),
    replies: z.record(z.string(), z.boolean()),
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
    const { group } = standing.circle.post.part;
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

export const circleOperations = [circleStanding, circleReplies] as const;
