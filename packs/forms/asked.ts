// What someone asked on an enquiry form, in their own words (issue 1497): read by a screen that is
// about a person and not about forms, for one person or a whole list of them at once (ADR 1385).
import { defineTool, type ExtensionContext, z } from "@composable-os/sdk";
import { FORM, SUBMISSION } from "./tools.ts";

interface Listed {
  items: { id: string; values: Record<string, unknown>; createdAt?: string | null }[];
  nextCursor?: string | null;
}
interface Item {
  kind?: unknown;
  key?: unknown;
  long?: unknown;
  map?: unknown;
}

const text = (value: unknown): string | null => (typeof value === "string" && value ? value : null);

const asked = z.object({
  personId: z.string(),
  submissionId: z.string(),
  words: z.string().describe("What they wrote, as they wrote it"),
  via: z
    .enum(["site", "app", "page", "link", "staff"])
    .nullable()
    .describe("Where it came in: the website, the app, the form's page, a link, or staff"),
  at: z.string().nullable().describe("When it came in (ISO 8601, UTC)"),
});
export type Asked = z.infer<typeof asked>;

/** The items of the questions one version of a form asked; none when it cannot be read. */
async function questionsOf(ctx: ExtensionContext, form: string, version: number): Promise<Item[]> {
  const { values } = await ctx.ops.call<{ values: Record<string, unknown> }>("record.version", {
    object: FORM,
    id: form,
    version,
  });
  const items = (values.questions as { items?: unknown } | null)?.items;
  return Array.isArray(items) ? (items as Item[]) : [];
}

/**
 * Their own words among the answers: what they wrote in the form's own text questions, a long one
 * before a short one. Never an answer that is a detail of the person (their name, their suburb).
 */
function wordsIn(answers: unknown, questions: Item[]): string | null {
  const given = (answers as { answers?: { key?: unknown; value?: unknown }[] } | null)?.answers;
  if (!Array.isArray(given)) return null;
  const open = questions.filter((q) => q.kind === "text" && !q.map);
  for (const q of [...open.filter((o) => o.long), ...open.filter((o) => !o.long)]) {
    const words = text(given.find((a) => a.key === q.key)?.value)?.trim();
    if (words) return words;
  }
  return null;
}

export const lastAsked = defineTool({
  description:
    "What each of these people last wrote on an enquiry form, in their own words, with where and " +
    "when it came in. Someone who sent none, or wrote nothing on it, is left out, and so are " +
    "answers kept as spam. Read-only.",
  input: z.object({
    personIds: z.array(z.string().min(1).max(64)).min(1).max(100),
  }),
  output: z.object({ items: z.array(asked) }),
  risk: "read",
  permission: "forms:answer",
  async handler(input, ctx) {
    const wanted = new Set(input.personIds);
    const found = new Map<string, Asked>();
    const versions = new Map<string, Promise<Item[]>>();
    let cursor: string | null = null;
    // At most 1,000 enquiries, newest first: ten for each person of a full list.
    for (let page = 0; page < 5 && found.size < wanted.size; page++) {
      const sent: Listed = await ctx.ops.call<Listed>("record.list", {
        object: SUBMISSION,
        filter: {
          and: [
            { field: "person", op: "in", value: [...wanted] },
            { field: "kind", op: "eq", value: "enquiry" },
            { field: "status", op: "neq", value: "spam" },
          ],
        },
        sort: { field: "createdAt", direction: "desc" },
        limit: 200,
        ...(cursor ? { cursor } : {}),
      });
      for (const { id, values, createdAt } of sent.items) {
        const personId = text(values.person);
        const form = text(values.form);
        const version = Number(values.version);
        if (!personId || found.has(personId) || !form || !version) continue;
        const key = `${form} ${version}`;
        if (!versions.has(key)) versions.set(key, questionsOf(ctx, form, version));
        const words = wordsIn(values.answers, (await versions.get(key)) ?? []);
        if (!words) continue;
        const via = asked.shape.via.safeParse(values.via);
        found.set(personId, {
          personId,
          submissionId: id,
          words,
          via: via.success ? via.data : null,
          at: createdAt ?? text(values.createdAt),
        });
      }
      cursor = sent.nextCursor ?? null;
      if (!cursor) break;
    }
    return { items: [...found.values()] };
  },
});
