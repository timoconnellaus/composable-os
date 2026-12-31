// me.notices.* (stage 188, ADR 2480): what the business told a signed-in customer, kept for them
// ("What's changed"). Open to customers only, outside MCP and the assistant.
//
// Theirs are the rows made for them; with those, what everyone was told in the last year about
// hours, rules and classes, so somebody who joined since can read it too. Never who else was told.
//
// `hostInternal`: it reads the host's own rows for the caller, taken from the principal and never
// from input. Opening one is remembered on the caller's own row alone.
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { z } from "zod";
import { OperationError } from "../errors.ts";
import { factsNow } from "../notices/again.ts";
import { saidTo, toldSince } from "../notices/send.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import type { CustomerPrincipal } from "../principals.ts";

const LISTED = 30;

const noticeOut = z.object({
  id: z.string(),
  title: z.string(),
  words: z.string(),
  at: z.string().describe("When you were told"),
  startsOn: z.string().nullable(),
  isNew: z.boolean().describe("Sent to you and not opened yet"),
  price: z
    .object({
      subscriptionId: z.string().describe("The membership it is about, for the cancel screen"),
      planObject: z.string().nullable().describe("What kind of plan it is on (memberships.plan)"),
      lines: z.array(z.string()).describe("Your price now, the new one, and by when to leave"),
      from: z.number(),
      to: z.number(),
      currency: z.string(),
      on: z.string().describe("The first payment at the new price"),
      leaveBefore: z.string(),
    })
    .nullable(),
});

function customerOf(ctx: HandlerContext): CustomerPrincipal {
  if (ctx.principal.kind !== "customer") {
    throw new OperationError("internal", `${ctx.operation} is for a customer's call`);
  }
  return ctx.principal;
}

async function mine(ctx: HandlerContext, only?: string) {
  const me = customerOf(ctx);
  const db = ctx.db as Kysely<CoreDatabase>;
  const rows = await db
    .selectFrom("core_notice as n")
    .leftJoin("core_notice_person as p", (join) =>
      join
        .onRef("p.notice_id", "=", "n.id")
        .on("p.person_id", "=", me.personId)
        .on("p.state", "in", ["queued", "told", "not_told"])
        // A child nobody could be told for: the notice is not sent to them.
        .on((eb) => eb.or([eb("p.reason", "is", null), eb("p.reason", "!=", "no_parent")]))
        // A new price once they were told of it and it holds, or when an alert led them here:
        // opening it is then how they are told. Nobody else is charged it.
        .on((eb) =>
          eb.or([
            eb("p.facts", "is", null),
            eb.and([eb("p.state", "=", "told"), eb("p.reason", "is", null)]),
            eb.and([eb("p.state", "!=", "told"), eb("p.app_state", "=", "sent")]),
          ]),
        ),
    )
    .leftJoin("core_subscription as s", "s.id", "p.subscription_id")
    .select("s.plan_object")
    .select(["n.id", "n.title", "n.words", "n.starts_on", "n.sent_at", "n.audience", "n.what"])
    .select(["p.id as row_id", "p.about_id", "p.subscription_id", "p.facts", "p.told_at"])
    .select(["p.opened_at", "p.state", "p.text_state", "p.sends"])
    .where("n.state", "=", "sent")
    .where("n.sent_at", ">", toldSince(ctx.now))
    .$if(only !== undefined, (q) => q.where("n.id", "=", only ?? ""))
    .where((eb) =>
      eb.or([
        eb("p.id", "is not", null),
        eb.and([
          eb(eb.ref("n.audience", "->>").key("kind" as never), "=", "everyone" as never),
          eb("n.what", "!=", "price"),
        ]),
      ]),
    )
    .orderBy("n.sent_at", "desc")
    .limit(LISTED)
    .execute();
  const read = await Promise.all(
    rows.map(async (r) => {
      const { row_id, state, sends, text_state } = r;
      // Not told yet: what they read now is what they are told, with the whole notice from now.
      const telling =
        row_id && r.facts !== null && state && state !== "told" && r.opened_at === null
          ? { id: row_id, notice_id: r.id, state, sends: sends ?? 1, text_state }
          : null;
      const fresh = telling
        ? await factsNow(
            db,
            { ...telling, subscription_id: r.subscription_id, facts: r.facts },
            ctx.now,
          )
        : null;
      if (telling && !fresh) return null;
      const { said, facts } = await saidTo(
        db,
        r,
        {
          person_id: me.personId,
          about_id: r.about_id,
          facts: fresh ? JSON.stringify(fresh) : r.facts,
        },
        ctx.now,
      );
      return {
        row: r.row_id,
        state: r.state,
        telling: fresh,
        out: {
          id: r.id,
          title: said.title,
          words: said.words,
          at: r.told_at ?? r.sent_at ?? ctx.now,
          startsOn: r.starts_on ? String(r.starts_on).slice(0, 10) : null,
          isNew: r.row_id !== null && r.opened_at === null,
          price:
            facts && r.subscription_id
              ? {
                  subscriptionId: r.subscription_id,
                  planObject: r.plan_object,
                  lines: said.lines,
                  from: facts.from,
                  to: facts.to,
                  currency: facts.currency,
                  on: facts.on,
                  leaveBefore: facts.leaveBefore,
                }
              : null,
        },
      };
    }),
  );
  return read.filter((r) => r !== null);
}

export const meNoticesList = defineOperation({
  name: "me.notices.list",
  description:
    "What the business told you has changed in the last year, the newest first: hours, rules, " +
    "your price. Read-only.",
  input: z.object({}),
  output: z.object({ items: z.array(noticeOut) }),
  permission: "records:read",
  risk: "read",
  audiences: ["customer"],
  hostInternal: true,
  mcp: { expose: false },
  handler: async (_input, ctx) => ({ items: (await mine(ctx)).map((n) => n.out) }),
});

export const meNoticesOpen = defineOperation({
  name: "me.notices.open",
  description:
    "Read one thing the business told you has changed. Opening it is remembered, so the business " +
    "does not send it to you again.",
  input: z.object({ id: z.string().startsWith("ntc_").max(64) }),
  output: z.object({ items: z.array(noticeOut).describe("One for each membership it is about") }),
  permission: "records:read",
  risk: "write",
  audiences: ["customer"],
  hostInternal: true,
  bookkeeping: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const found = await mine(ctx, input.id);
    if (!found.length) throw new OperationError("not_found", "Not found", { object: "notice" });
    for (const { row, state, out, telling } of found) {
      if (!row || !state || !out.isNew) continue;
      ctx.write(
        ctx.db
          .updateTable("core_notice_person")
          .set({
            opened_at: ctx.now,
            // Told by reading it: the host's next minute writes the price they just read.
            ...(telling
              ? {
                  facts: JSON.stringify(telling),
                  state: "queued" as const,
                  reason: null,
                  next_at: ctx.now,
                }
              : {}),
          })
          .where("id", "=", row)
          .where("person_id", "=", customerOf(ctx).personId)
          // As it was read: a price called off meanwhile stays called off.
          .where("state", "=", state)
          .where("opened_at", "is", null),
      );
    }
    return { items: found.map((n) => n.out) };
  },
});

export const meNoticesOperations = [meNoticesList, meNoticesOpen] as const;
