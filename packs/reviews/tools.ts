// The Reviews pack's tools (stage 54, step 4, first part). They compose the host's operations and
// hold no rule on a write: one live ask per Person is the ask's `unique`, who may move a review is
// its `states`, staff never change an author's words (ADR 0810), nothing is published without
// consent (`publishIn`), and private feedback is the host's to keep (ADR 0811).
//
// Not here yet, because the host cannot take them yet: `answer` and `page` (the door takes a form's
// answers only, not a declared intake), and withdrawing by the thank-you email's link (a personal
// link is made for a form only). See docs/overview.md, "What is built".
import { defineTool, type ExtensionContext, OpsCallError, z } from "@composable-os/sdk";

export const ASK = "reviews.ask";
export const REVIEW = "reviews.review";
export const ASKS = "reviews:ask";
export const FEEDBACK = "reviews:feedback";

const DAY_MS = 86_400_000;
const LIVE = ["pending", "sent"];

interface HostRecord {
  id: string;
  values: Record<string, unknown>;
}

const text = (value: unknown) => (typeof value === "string" && value ? value : null);
const num = (value: unknown) => (typeof value === "number" ? value : null);
const codeOf = (error: unknown) => (error instanceof OpsCallError ? error.code : null);

/** The pack's settings, stored or default. */
export async function settings(ctx: ExtensionContext): Promise<Record<string, unknown>> {
  const { items } = await ctx.ops.call<{
    items: { extension: string; values: Record<string, unknown> }[];
  }>("extensionSettings.list", { extension: "reviews" });
  return items.find((item) => item.extension === "reviews")?.values ?? {};
}

const numberSetting = (values: Record<string, unknown>, key: string, fallback: number) =>
  num(values[key]) ?? fallback;

/** Why a Person is not asked, in words staff read. */
export const REFUSALS = {
  minor: "They are a child, and children are never asked for a review.",
  already_asked: "They have already been asked and have not answered yet.",
  asked_recently: "They were asked too recently to be asked again.",
  no_email: "They have no email address to send the ask to.",
  not_found: "This person was not found.",
} as const;
export type Refusal = keyof typeof REFUSALS;

export type AskResult = { askId: string } | { refused: Refusal };

/**
 * Makes one ask, or says why not. The one place an ask is made: the `ask` tool and both
 * automations call it. A minor is never asked (decision 6), nor a Person with a live ask or one
 * made within the cool-down (decision 7), nor one with no email address.
 */
export async function makeAsk(
  ctx: ExtensionContext,
  input: { personId: string; moment: "by_hand" | "classes"; about?: string | null },
  now = Date.now(),
): Promise<AskResult> {
  let person: { emails?: { email: string }[] };
  let status: { minor: { marked: boolean; dependant: boolean } };
  try {
    person = await ctx.ops.call("person.get", { id: input.personId });
    status = await ctx.ops.call("agreement.person", { personId: input.personId });
  } catch (error) {
    if (codeOf(error) === "not_found") return { refused: "not_found" };
    throw error;
  }
  if (status.minor.marked || status.minor.dependant) return { refused: "minor" };
  if (!person.emails?.length) return { refused: "no_email" };

  const cooldownDays = numberSetting(await settings(ctx), "cooldownDays", 180);
  const since = new Date(now - cooldownDays * DAY_MS).toISOString();
  // One bounded read: this Person's live asks, and any made within the cool-down.
  const { items } = await ctx.ops.call<{ items: HostRecord[] }>("record.list", {
    object: ASK,
    filter: {
      and: [
        { field: "person", op: "eq", value: input.personId },
        {
          or: [
            { field: "state", op: "in", value: LIVE },
            { field: "askedAt", op: "gte", value: since },
          ],
        },
      ],
    },
    limit: 20,
  });
  if (items.some((ask) => LIVE.includes(String(ask.values.state)))) {
    return { refused: "already_asked" };
  }
  if (items.some((ask) => ask.values.state !== "cancelled")) return { refused: "asked_recently" };

  const staff = ctx.caller?.kind === "staff" ? ctx.caller.userId : null;
  try {
    const made = await ctx.ops.call<{ id: string }>("record.create", {
      object: ASK,
      values: {
        person: input.personId,
        moment: input.moment,
        askedAt: new Date(now).toISOString(),
        ...(input.about ? { about: input.about.slice(0, 60) } : {}),
        ...(staff ? { askedBy: staff } : {}),
      },
    });
    return { askId: made.id };
  } catch (error) {
    // Two asks at once: the database kept one (the ask's `unique`).
    if (codeOf(error) === "conflict") return { refused: "already_asked" };
    throw error;
  }
}

const ids = z.string().min(1).max(64);

export const ask = defineTool({
  description:
    "Asks one Person, or up to 25, for a review, by hand. Each gets one ask; a Person is left " +
    "out, with the reason, when they are a child, have an ask they have not answered, were " +
    "asked within the cool-down (180 days unless Settings says otherwise) or have no email " +
    "address. Use it when staff want a review from someone in particular. `about` says what the " +
    "review is about (a class type, a service), at most 60 characters. An AI's call waits for a " +
    "person.",
  input: z.object({
    personIds: z.array(ids).min(1).max(25),
    about: z.string().trim().min(1).max(60).optional(),
  }),
  output: z.object({
    asked: z.array(z.object({ personId: z.string(), askId: z.string() })),
    notAsked: z.array(z.object({ personId: z.string(), reason: z.string(), words: z.string() })),
  }),
  risk: "bulk-write",
  permission: ASKS,
  personApproves: true,
  async handler(input, ctx) {
    const asked: { personId: string; askId: string }[] = [];
    const notAsked: { personId: string; reason: string; words: string }[] = [];
    for (const personId of new Set(input.personIds)) {
      const result = await makeAsk(ctx, { personId, moment: "by_hand", about: input.about });
      if ("askId" in result) asked.push({ personId, askId: result.askId });
      else notAsked.push({ personId, reason: result.refused, words: REFUSALS[result.refused] });
    }
    return { asked, notAsked };
  },
});

export const cancelAsk = defineTool({
  description:
    "Cancels an ask the Person has not answered yet, so it can no longer be answered. A " +
    "cancelled ask does not count towards the cool-down. Refused for an ask that is answered, " +
    "expired or already cancelled.",
  input: z.object({ askId: ids }),
  output: z.object({ askId: z.string(), state: z.string() }),
  risk: "write",
  permission: ASKS,
  async handler(input, ctx) {
    const updated = await ctx.ops.call<HostRecord>("record.update", {
      object: ASK,
      id: input.askId,
      values: { state: "cancelled" },
    });
    return { askId: updated.id, state: String(updated.values.state) };
  },
});

export const links = defineTool({
  description:
    "The public review sites the business listed in Settings (up to three, each a label and an " +
    "https address), shown to everyone after they answer, happy or not. Read-only. Empty when " +
    "the business listed none.",
  input: z.object({}),
  output: z.object({ links: z.array(z.object({ label: z.string(), url: z.string() })) }),
  risk: "read",
  audiences: ["staff", "customer", "public"],
  async handler(_input, ctx) {
    const values = await settings(ctx);
    const out: { label: string; url: string }[] = [];
    for (const n of [1, 2, 3]) {
      const url = text(values[`link${n}Url`])?.trim();
      // Only a secure address is offered to the public.
      if (!url?.startsWith("https://")) continue;
      out.push({ label: text(values[`link${n}Label`])?.trim() || "Leave a review", url });
    }
    return { links: out };
  },
});

const shown = z.object({
  id: z.string(),
  rating: z.number().nullable(),
  words: z.string().nullable(),
  shownName: z.string().nullable(),
  about: z.string().nullable(),
  date: z.string().nullable(),
});

export const list = defineTool({
  description:
    "The reviews the business shows: only those whose author agreed to show them and a person " +
    "approved, as approved. Newest first, at most 50 a page; `about` narrows to one subject (a " +
    "class type, a service). Each has its rating, words, the name its author chose, what it is " +
    "about and its date, and nothing else. Read-only.",
  input: z.object({
    about: z.string().trim().min(1).max(60).optional(),
    limit: z.number().int().min(1).max(50).default(20),
    cursor: z.string().max(500).optional(),
  }),
  output: z.object({ reviews: z.array(shown), nextCursor: z.string().nullable() }),
  risk: "read",
  audiences: ["staff", "customer", "public"],
  async handler(input, ctx) {
    // content.list serves published versions only, of records the public may read (consented).
    const page = await ctx.ops.call<{ items: HostRecord[]; nextCursor: string | null }>(
      "content.list",
      {
        object: REVIEW,
        ...(input.about ? { filter: { field: "about", op: "eq", value: input.about } } : {}),
        limit: input.limit,
        ...(input.cursor ? { cursor: input.cursor } : {}),
      },
    );
    return {
      reviews: page.items.map((item) => ({
        id: item.id,
        rating: num(item.values.rating),
        words: text(item.values.words),
        shownName: text(item.values.shownName),
        about: text(item.values.about),
        date: text(item.values.date) ?? text(item.values.publishedAt),
      })),
      nextCursor: page.nextCursor,
    };
  },
});

export const withdraw = defineTool({
  description:
    "Withdraws one of your own reviews: it stops being shown at once and cannot be shown " +
    "again. For the signed-in customer who wrote it. It cannot be undone.",
  input: z.object({ reviewId: ids }),
  output: z.object({ reviewId: z.string(), state: z.string() }),
  risk: "write",
  audiences: ["customer"],
  async handler(input, ctx) {
    const updated = await ctx.ops.call<HostRecord>("my.update", {
      object: REVIEW,
      id: input.reviewId,
      values: { state: "withdrawn" },
    });
    return { reviewId: updated.id, state: String(updated.values.state) };
  },
});

export const withdrawFor = defineTool({
  description:
    "Records that the author asked, by phone or in person, for their review to be withdrawn: " +
    "it stops being shown at once and cannot be shown again. Give the reason in a few words " +
    "(\"asked at the front desk\"). Only a person on the staff may call it; it cannot be undone.",
  input: z.object({ reviewId: ids, reason: z.string().trim().min(3).max(300) }),
  output: z.object({ reviewId: z.string(), state: z.string() }),
  risk: "write",
  permission: ASKS,
  humanOnly: true,
  async handler(input, ctx) {
    const updated = await ctx.ops.call<HostRecord>("record.update", {
      object: REVIEW,
      id: input.reviewId,
      values: { state: "withdrawn", withdrawnReason: input.reason },
    });
    return { reviewId: updated.id, state: String(updated.values.state) };
  },
});

export const feedback = defineTool({
  description:
    "What unhappy reviewers told the business privately, for up to 50 reviews by id: each " +
    "review's private feedback, or none when they left none. Only a person holding the Reviews " +
    "private feedback permission may call it, and every read is recorded. Read-only.",
  input: z.object({ reviewIds: z.array(ids).min(1).max(50) }),
  output: z.object({
    feedback: z.array(z.object({ reviewId: z.string(), words: z.string().nullable() })),
  }),
  risk: "read",
  permission: FEEDBACK,
  humanOnly: true,
  async handler(input, ctx) {
    const read = await ctx.ops.call<{ values: { id: string; value: string | null }[] }>(
      "record.readRestricted",
      { object: REVIEW, field: "privateFeedback", ids: input.reviewIds },
    );
    return { feedback: read.values.map((item) => ({ reviewId: item.id, words: item.value })) };
  },
});
