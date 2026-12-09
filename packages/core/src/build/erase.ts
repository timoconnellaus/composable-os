// Erase and the builder (stage 87, ADR 1090): a change's input, answer, words and reverse may name
// a person the business erases. They are redacted as the approval queue's are (records/erase.ts):
// a change still in the draft can no longer be replayed, so it is marked failed and Publish waits
// until it is undone; a published change keeps its words, scrubbed, and loses its reverse (going
// back past it leaves it as it is).
import { type SqlBool, sql } from "kysely";
import type { HandlerContext } from "../operation.ts";
import { ERASED, mentionsSql, scrubJsonText, subjectMatcher } from "../records/erase-subject.ts";

/** Queues the redaction of every builder change that mentions the erased subject. */
export async function queueEraseBuild(
  ctx: HandlerContext,
  terms: readonly string[],
): Promise<number> {
  if (!terms.length) return 0;
  const matched = await ctx.db
    .selectFrom("core_build_change as c")
    .select(["c.id", "c.state", "c.words", "c.error"])
    .where(
      sql<SqlBool>`${mentionsSql(
        terms,
        sql`CAST(c.input AS text) || ' ' || coalesce(CAST(c.result AS text), '') || ' ' || c.words
          || ' ' || coalesce(c.error, '') || ' ' || coalesce(CAST(c.reverse AS text), '')`,
      )}`,
    )
    .execute();
  const m = subjectMatcher(terms);
  for (const row of matched) {
    const inDraft = row.state === "draft" || row.state === "failed";
    ctx.write(
      ctx.db
        .updateTable("core_build_change")
        .set({
          input: JSON.stringify(ERASED),
          result: null,
          words: m.text(row.words) ?? ERASED,
          reverse: null,
          ...(inDraft
            ? { state: "failed" as const, error: "A record it mentions was erased: undo it." }
            : { error: row.error === null ? null : scrubJsonText(row.error, m) }),
        })
        .where("id", "=", row.id),
    );
  }
  return matched.length;
}
