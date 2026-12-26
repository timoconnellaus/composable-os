// my.* operations (stage 22, ADR 0402, ADR 0412): a signed-in customer's own records of any object
// that declares a customer, through the visibility seam. The seam decides which rows (the ones
// whose customer field is the caller's Person) and which fields (the ones the object lists): these
// handlers never filter by customer themselves. An object that declares no customer, no
// `signedIn` (ADR 0447), no `customerVia` (ADR 0439), no `access` (ADR 0477) and is no group of a circle (ADR
// 2090) is an unknown object here.
import { z } from "zod";
import { getObject } from "../fields/index.ts";
import { filterSchema } from "../filter.ts";
import { LIST_MAX_LIMIT, sortSchema } from "../list.ts";
import { defineOperation } from "../operation.ts";
import { unknownObject } from "../visibility/customer.ts";
import { visibleCurrency } from "./public-read.ts";

/**
 * my.* is a customer's own records, the records every signed-in customer may read (ADR 0447),
 * and the records their own records point to on an object that declares `customerVia` (a
 * ticket's event, ADR 0439). The seam also lets a customer read what the public may (ADR 0438),
 * but on an object that declares only `public` that is reached through a pack's tool (public.*).
 */
function ownObject(name: string): string {
  const object = getObject(name);
  // An object with holders' parts (ADR 0477) is read here too: what the caller may read of it,
  // with the parts they hold access to.
  if (
    !object?.customer &&
    !object?.signedIn &&
    !object?.customerVia &&
    !object?.access &&
    object?.circle?.role !== "group"
  ) {
    throw unknownObject(name);
  }
  return name;
}

const objectName = z
  .string()
  .min(1)
  .max(80)
  .describe("The object, e.g. `person` or an extension object such as `shop.order`");

const recordSchema = z.object({
  object: z.string(),
  id: z.string(),
  /** The fields the object lets its customer read, by field name. */
  values: z.record(z.string(), z.unknown()),
  currency: visibleCurrency,
});

export const myList = defineOperation({
  name: "my.list",
  description:
    "A page of your own records of an object, as a signed-in customer (and the records every " +
    "signed-in customer may read, where the object shares some, and the ones a record of yours " +
    "points to, such as your ticket's event): only the records that are yours and only the " +
    "fields you may see. Filter and sort on those fields; pass nextCursor back " +
    "as cursor for the next page. Read-only.",
  input: z.object({
    object: objectName,
    filter: filterSchema.optional(),
    sort: sortSchema.optional(),
    cursor: z.string().max(1000).optional(),
    limit: z.number().int().min(1).max(LIST_MAX_LIMIT).default(50),
  }),
  output: z.object({
    items: z.array(recordSchema.omit({ currency: true })),
    nextCursor: z.string().nullable(),
    currency: visibleCurrency,
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["customer"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const { object, ...page } = input;
    return ctx.records.list(ownObject(object), page);
  },
});

export const myGet = defineOperation({
  name: "my.get",
  description:
    "One of your own records (or one that a record of yours points to, such as your ticket's " +
    "event), as a signed-in customer, with only the fields you may see. A record that is not " +
    "yours is not found. Read-only.",
  input: z.object({ object: objectName, id: z.string().min(1).max(64) }),
  output: recordSchema,
  permission: "records:read",
  risk: "read",
  audiences: ["customer"],
  mcp: { expose: false },
  async handler(input, ctx) {
    return ctx.records.get(ownObject(input.object), input.id);
  },
});

export const myGiven = defineOperation({
  name: "my.given",
  description:
    "What you are given for one of your own records (a booked class's online link), as a " +
    "signed-in customer: the value from the moment it opens until it closes, by the host's clock, " +
    "and both moments; the value is null before, after and when the business has filled in none. " +
    "Not found for a record that is not yours or no longer gives it (a cancelled booking). " +
    "Read-only.",
  input: z.object({
    object: objectName,
    id: z.string().min(1).max(64),
    key: z.string().min(1).max(40).describe("What is given, as the object declares it"),
  }),
  output: z.object({
    value: z.string().nullable(),
    opensAt: z.string().nullable(),
    closesAt: z.string().nullable(),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["customer"],
  mcp: { expose: false },
  async handler(input, ctx) {
    return ctx.records.given(input.object, input.id, input.key, ctx.now);
  },
});

export const myOperations = [myList, myGet, myGiven] as const;
