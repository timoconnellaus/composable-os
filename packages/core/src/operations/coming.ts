// Who is coming on an order booked by name (stage 183, ADR 2433).
//
//   order.people      who somebody booked places for: the buyer, and staff
//   order.guestLink   a guest's own link: emailed again to one with an address, else given
//   order.pullOutQuote, .pullOut  give one place up: what comes back, and doing it (ADR 2434)
//   guest.view, .sign the holder of a guest's link (public, reviewed: ADR 0402)
import { z } from "zod";
import { planAcceptance } from "../agreements/accept.ts";
import { dueForChild } from "../agreements/ask.ts";
import { answersSchema, signatureSchema, typedNameSchema } from "../agreements/capture.ts";
import { sendCopiesNow } from "../agreements/copy.ts";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors.ts";
import { guestUrl, sendFamilyMailNow } from "../family/mail.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import {
  countGuestLink,
  mailGuestLink,
  newGuestLink,
  placeForLink,
} from "../orders/guest-links.ts";
import { bookedWords, placeTitle } from "../orders/guest-words.ts";
import type { OrderPersonRow } from "../orders/people.ts";
import { loadPlace, pullOut } from "../orders/pull-outs.ts";
import { holdsPermission } from "../principals.ts";
import { versionOut, versionsById } from "./agreement-acceptance.ts";

const id = (what: string) => z.string().min(1).max(64).describe(what);

const comingSchema = z.object({
  id: z.string(),
  orderId: z.string(),
  kind: z.enum(["self", "child", "guest"]),
  personId: z.string().nullable().describe("Null to the buyer for a guest: whose it is is theirs"),
  name: z.string().nullable().describe("Null: a guest nobody named"),
  state: z.enum(["held", "going"]).describe("held: the order is not paid yet"),
  record: z
    .object({ object: z.string(), id: z.string() })
    .nullable()
    .describe("What it gave, once paid: their ticket"),
  link: z
    .enum(["none", "to_share", "emailed", "signed"])
    .describe(
      "A guest's own link: to_share, the buyer passes it on (order.guestLink); emailed, it went " +
        "to their address; signed, they used it to sign",
    ),
});

/** The places a caller may see: a buyer's own bookings, or any for staff. */
async function placesOf(
  ctx: HandlerContext,
  where: { orderId?: string | undefined; of?: { object: string; id: string } | undefined },
): Promise<OrderPersonRow[]> {
  let query = ctx.db
    .selectFrom("core_order_person")
    .selectAll()
    .where("state", "!=", "gone")
    .orderBy("created_at")
    .orderBy("line_id")
    .orderBy("unit")
    .limit(500);
  if (where.orderId) query = query.where("order_id", "=", where.orderId);
  if (where.of) {
    query = query.where("of_object", "=", where.of.object).where("of_id", "=", where.of.id);
  }
  if (ctx.principal.kind === "customer") {
    query = query.where("booked_by", "=", ctx.principal.personId);
  }
  return query.execute();
}

export const orderPeople = defineOperation({
  name: "order.people",
  description:
    "Who is coming on the places somebody booked by name: themselves, their children and the " +
    "guests they bring, for one order or for one thing (an event). A signed-in customer sees the " +
    "places they booked; staff see everybody's. Places given up are left out. Read-only.",
  input: z
    .object({
      orderId: id("The order (ord_…)").optional(),
      of: z
        .object({ object: z.string().min(1).max(80), id: id("The record") })
        .optional()
        .describe("What the places are at: an event"),
    })
    .refine((input) => Boolean(input.orderId) !== Boolean(input.of), "Name an order, or an event"),
  output: z.object({ people: z.array(comingSchema) }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer"],
  hostInternal: true,
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const rows = await placesOf(ctx, input);
    const ids = rows.flatMap((row) => row.person_id ?? []);
    const people = ids.length
      ? await ctx.db
          .selectFrom("core_person")
          .select(["id", "display_name"])
          .where("id", "in", ids)
          .execute()
      : [];
    const names = new Map(people.map((person) => [person.id, person.display_name]));
    const staff = ctx.principal.kind === "staff";
    return {
      people: rows.map((row) => {
        const guest = row.kind === "guest";
        const link: z.infer<typeof comingSchema>["link"] =
          !guest || row.state === "held"
            ? "none"
            : row.email && !staff
              ? // Whoever the address belongs to, and when it leads to nobody: that is not theirs to know.
                "emailed"
              : !row.person_id
                ? "none"
                : row.signed_at
                  ? "signed"
                  : row.email
                    ? "emailed"
                    : row.link_ended
                      ? "none"
                      : "to_share";
        return {
          id: row.id,
          orderId: row.order_id,
          kind: row.kind,
          personId: guest && !staff ? null : row.person_id,
          // The name the buyer typed: the one on file with that address may be another.
          name:
            guest && !staff
              ? row.name
              : ((row.person_id ? names.get(row.person_id) : null) ?? row.name),
          state: row.state === "held" ? ("held" as const) : ("going" as const),
          record:
            row.object_type && row.record_id
              ? { object: row.object_type, id: row.record_id }
              : null,
          link,
        };
      }),
    };
  },
});

export const orderGuestLink = defineOperation({
  name: "order.guestLink",
  description:
    "A guest's own link, where they read and sign what the business asks of them: for whoever " +
    "booked their place, and staff. A guest with an address is emailed it again, and it is not " +
    "shown; for one without, the link is returned to pass on, and any given before stops working.",
  input: z.object({ id: id("The place (opn_…), from order.people") }).strict(),
  output: z.object({
    url: z.string().nullable().describe("The link to pass on; null when it was emailed"),
    emailed: z.boolean(),
  }),
  permission: "records:write",
  risk: "write",
  audiences: ["staff", "customer"],
  actors: ["human"],
  hostInternal: true,
  mcp: { expose: false },
  auditSummary: (output, input) => ({ id: input.id, emailed: output.emailed }),
  async handler(input, ctx) {
    const row = await ctx.db
      .selectFrom("core_order_person")
      .selectAll()
      .where("id", "=", input.id)
      .executeTakeFirst();
    const { principal } = ctx;
    if (
      !row ||
      row.state !== "going" ||
      row.kind !== "guest" ||
      (principal.kind === "customer" && row.booked_by !== principal.personId)
    ) {
      throw new NotFoundError("place", input.id);
    }
    const { db, integrations } = ctx;
    if (!row.person_id) {
      if (row.email && principal.kind === "customer") {
        // The same answer as any address, which says nothing of whose it is. Staff were told.
        countGuestLink(ctx, row);
        return { url: null, emailed: true };
      }
      throw row.name
        ? new ConflictError(
            "This guest isn't one person in your list, so they have no link. If several people " +
              "have their address, merge them first.",
            { rule: "guest_nobody" },
          )
        : new ConflictError("This guest has no name, so they have no link.", {
            rule: "guest_no_name",
          });
    }
    if (row.email) {
      const mail = await mailGuestLink(ctx, row, row.person_id);
      if (!mail) return { url: null, emailed: true };
      return ctx.afterCommit(async () => {
        await sendFamilyMailNow({ db, integrations }, mail);
        return { url: null, emailed: true };
      });
    }
    if (row.link_ended) {
      throw new ConflictError(
        "This guest has a record here, so they have no link. They can sign in to read and sign.",
        { rule: "guest_link_ended" },
      );
    }
    const origin = await integrations?.appOrigin?.();
    if (!origin) throw new ConflictError("Links can't be made here yet.", { rule: "no_origin" });
    return { url: guestUrl(origin, row.id, await newGuestLink(ctx, row)), emailed: false };
  },
});

// --- Giving a place up ----------------------------------------------------------------------------

const gives = z
  .enum(["money", "credit", "nothing"])
  .describe("money: back the way it was paid; credit: on the buyer's account; nothing");
const placeInput = {
  object: z.string().min(1).max(80).describe("What is given up: a ticket's object"),
  id: id("The ticket"),
};
const isStaff = (ctx: HandlerContext) => ctx.principal.kind === "staff";

export const orderPullOutQuote = defineOperation({
  name: "order.pullOutQuote",
  description:
    "What giving one bought place up would give back now (a ticket): its money, credit or nothing, " +
    "how much, until when, and every step in order. `gives` is null when the buyer can't give it " +
    "up themselves: `reason` says why. For whoever bought it, and staff. Changes nothing.",
  input: z.object(placeInput).strict(),
  output: z.object({
    orderId: z.string(),
    title: z.string(),
    currency: z.string(),
    paid: z.number().describe("What this one cost, in the minor unit"),
    gives: gives.nullable(),
    amount: z.number().describe("What comes back, in the minor unit"),
    until: z.string().nullable().describe("When this step is over"),
    steps: z.array(z.object({ gives, part: z.number(), amount: z.number(), until: z.string() })),
    startsAt: z.string().nullable(),
    reason: z
      .enum(["used", "started", "staff", "deposit"])
      .nullable()
      .describe(
        "used: it is used or void already; started: it has begun; staff: only staff can; " +
          "deposit: the order still has a balance to pay",
      ),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer"],
  hostInternal: true,
  mcp: { idempotent: true },
  async handler(input, ctx) {
    return (await loadPlace(ctx, input.object, input.id)).quote;
  },
});

export const orderPullOut = defineOperation({
  name: "order.pullOut",
  description:
    "Give one bought place up (a ticket): it is void, its place is free, and the buyer gets back " +
    "what order.pullOutQuote says. A signed-in customer gives up what they bought, with `expect` " +
    "what they were shown: refused (rule pull_out_changed) when it is something else by now. " +
    "Staff may choose what it gives (`give`, the whole price; needs orders:refund), and say it " +
    "was called off (`calledOff`): then everything goes back, any gift too. Money back is a " +
    "refund that a person approves; credit is there at once.",
  input: z
    .object({
      ...placeInput,
      expect: z
        .object({ gives, amount: z.number().int().min(0) })
        .optional()
        .describe("What the person was shown"),
      give: gives.optional().describe("Staff only: what to give back, whatever the steps say"),
      calledOff: z
        .boolean()
        .default(false)
        .describe("Staff only: the business called it off. A used one is given back too"),
      reason: z.string().trim().max(300).optional().describe("Staff only: why, kept with it"),
    })
    .strict(),
  output: z.object({
    gives,
    amount: z.number().describe("In the minor unit"),
    byHand: z
      .number()
      .describe("How much of it a person pays back by hand, since it was not paid by card"),
  }),
  permission: "records:write",
  risk: "write",
  audiences: ["staff", "customer"],
  staffInput: ["give", "calledOff", "reason"],
  hostInternal: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const place = await loadPlace(ctx, input.object, input.id);
    const { quote } = place;
    const staff = isStaff(ctx);
    // What was called off after people were ticked in was still called off.
    const usedToo = staff && input.calledOff && place.used;
    if (quote.reason === "used" && !usedToo) {
      throw new ConflictError("This place was used or given up already.", {
        rule: "pull_out_used",
      });
    }
    const choosing = staff && (input.calledOff || input.give !== undefined);
    // A pack's automation says what is owed once staff call something off, as a class the business
    // cancels does (ADR 0560). It chooses no amount, and a person still approves the money.
    const owing =
      ctx.origin.surface === "automation" && input.calledOff && input.give === undefined;
    if (choosing) {
      if (!owing && !holdsPermission(ctx.user, ctx.permissionGrants, "orders:refund")) {
        throw new ForbiddenError("Giving money back needs the permission to refund orders", {
          permission: "orders:refund",
        });
      }
    } else if (quote.gives === null) {
      throw new ConflictError(
        quote.reason === "started"
          ? "It has started, so this place can't be given up."
          : quote.reason === "deposit"
            ? "This isn't paid in full yet. Message us to give it up."
            : "Message us to give this place up.",
        { rule: "pull_out_not_now", reason: quote.reason },
      );
    }
    const give = input.calledOff ? "money" : (input.give ?? quote.gives ?? "nothing");
    const amount = choosing ? (give === "nothing" ? 0 : quote.paid) : quote.amount;
    if (!staff && !input.expect) {
      throw new ValidationError("Say what you were shown", { field: "expect" });
    }
    if (input.expect && (input.expect.gives !== give || input.expect.amount !== amount)) {
      throw new ConflictError("What you'd get back has changed. Look at it again.", {
        rule: "pull_out_changed",
        gives: give,
        amount,
      });
    }
    const { byHand } = await pullOut(ctx, place, {
      why: input.calledOff ? "called_off" : staff ? "staff" : "buyer",
      gives: give,
      amount,
      reason: input.reason ?? null,
    });
    return { gives: give, amount, byHand };
  },
});

// --- The guest's page -----------------------------------------------------------------------------

const linkInput = {
  id: id("The place's id (opn_…), from the link"),
  token: z.string().min(1).max(128).describe("The token from the link"),
};
const onLink = {
  audiences: ["staff", "customer", "public"] as ["staff", "customer", "public"],
  actors: ["human"] as ["human"],
  hostInternal: true,
  mcp: { expose: false },
  redact: ["token", "typedName", "agreements"],
};

async function openPlace(ctx: HandlerContext, input: { id: string; token: string }) {
  const row = await placeForLink(ctx, input.id, input.token);
  if (!row?.person_id) throw new NotFoundError("place", input.id);
  return { row, personId: row.person_id };
}

async function documentsFor(ctx: HandlerContext, personId: string) {
  const due = await dueForChild(ctx.db, personId, ctx.now);
  const versions = await versionsById(
    ctx,
    due.map((d) => d.version.id),
  );
  return [...versions.values()];
}

export const guestView = defineOperation({
  ...onLink,
  name: "guest.view",
  description:
    "See the place somebody booked for you, from the link you were given: what it is at, who " +
    "booked it, and the documents the business asks you to sign. The link opens this one page, " +
    "until the place is given up or 60 days are over. A wrong id, a wrong token and an old link " +
    "are all not found. Read-only.",
  input: z.object(linkInput).strict(),
  output: z.object({
    business: z.string(),
    name: z.string().describe("The name the buyer gave"),
    bookedBy: z.string().nullable().describe("The first name of who booked it"),
    title: z.string().nullable().describe("What the place is at"),
    signed: z.boolean().describe("You signed from this link"),
    documents: z.array(versionOut).describe("What is still to sign"),
  }),
  permission: "records:read",
  risk: "read",
  publicLimit: { tier: "read", addressCounts: "invalid" },
  auditSummary: (output) => ({ signed: output.signed }),
  async handler(input, ctx) {
    const { row, personId } = await openPlace(ctx, input);
    const { business, booker } = await bookedWords(ctx.db, row);
    return {
      business: business.name,
      name: row.name ?? "",
      bookedBy: booker,
      title: await placeTitle(ctx.db, row),
      signed: row.signed_at !== null,
      documents: await documentsFor(ctx, personId),
    };
  },
});

export const guestSign = defineOperation({
  ...onLink,
  name: "guest.sign",
  description:
    "Sign what the business asks of you, from the link to the place somebody booked for you: say " +
    "you are 18 or over, and agree to each document the page showed (agreements, one for each). " +
    "Nobody under 18 signs for themselves: their parent or guardian books them.",
  input: z
    .object({
      ...linkInput,
      adult: z.literal(true).describe("They said they are 18 or over"),
      agreements: z
        .array(
          z
            .object({
              versionId: id("The version read (agv_…)"),
              typedName: typedNameSchema,
              signature: signatureSchema.optional(),
              answers: answersSchema.optional(),
            })
            .strict(),
        )
        .min(1)
        .max(20),
    })
    .strict(),
  output: z.object({ signed: z.literal(true) }),
  permission: "records:write",
  risk: "write",
  publicLimit: { tier: "write", addressCounts: "invalid" },
  auditSummary: (output) => output,
  async handler(input, ctx) {
    const { row, personId } = await openPlace(ctx, input);
    const due = await documentsFor(ctx, personId);
    if (!due.length) throw new ConflictError("There is nothing to sign.", { rule: "guest_signed" });
    const missing = due.find((d) => !input.agreements.some((a) => a.versionId === d.id));
    if (missing) {
      throw new ValidationError(`Read and agree to ${missing.title} too.`, {
        rule: "agreements_due",
        versionId: missing.id,
      });
    }
    const copies: string[] = [];
    for (const document of due) {
      const agreed = input.agreements.find((a) => a.versionId === document.id);
      if (!agreed) continue;
      const planned = await planAcceptance(
        ctx.db,
        {
          versionId: agreed.versionId,
          personId,
          by: "self",
          accountId: null,
          email: row.email,
          channel: "link",
          typedName: agreed.typedName,
          signature: agreed.signature,
          answers: agreed.answers,
        },
        ctx.now,
      );
      ctx.write(...planned.statements);
      copies.push(planned.id);
    }
    ctx.write(
      ctx.db
        .updateTable("core_order_person")
        .set({ signed_at: ctx.now, updated_at: ctx.now })
        .where("id", "=", row.id),
    );
    const { db, integrations } = ctx;
    return ctx.afterCommit(async () => {
      if (row.email) await sendCopiesNow({ db, integrations }, copies);
      return { signed: true as const };
    });
  },
});

export const comingOperations = [
  orderPeople,
  orderGuestLink,
  orderPullOutQuote,
  orderPullOut,
  guestView,
  guestSign,
] as const;
