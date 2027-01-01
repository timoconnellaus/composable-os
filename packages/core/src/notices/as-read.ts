// A notice and its people written only as they were read (stage 188, ADR 2481). The minute's step
// tells people and writes their prices while staff may be calling the price off, and each judges the
// other's rows before it commits. So each first takes the rows it read, in one order, and finds them
// as they were: the second of two waits for the first, and then nothing of it lands and it reads
// again (`readAgain`). A price and the row that says it was told land together, or not at all.
import { type RawBuilder, sql } from "kysely";
import type { HandlerContext } from "../operation.ts";
import type { NoticePersonRow, NoticeRow } from "./start.ts";

type Writer = Pick<HandlerContext, "db" | "write">;

const ROWS_A_WRITE = 200;

/** Fails the batch (`moved_meanwhile`) unless each of `keys` is still `key` of its row. */
function queueAsRead(
  ctx: Writer,
  object: "core_notice" | "core_notice_person",
  from: RawBuilder<unknown>,
  key: RawBuilder<string>,
  rows: readonly { id: string; key: string }[],
) {
  // In the order of their ids, whoever takes them, so that no two wait for each other.
  const sorted = [...new Map(rows.map((r) => [r.id, r])).values()].sort((a, b) =>
    a.id < b.id ? -1 : 1,
  );
  for (let i = 0; i < sorted.length; i += ROWS_A_WRITE) {
    const some = sorted.slice(i, i + ROWS_A_WRITE);
    ctx.write(
      sql`WITH held AS (SELECT id ${from}
          WHERE id IN (${sql.join(some.map((r) => r.id))})
            AND ${key} IN (${sql.join(some.map((r) => r.key))})
          ORDER BY id FOR UPDATE)
        INSERT INTO core_write_guard (kind, object_type, record_id, expected)
        SELECT 'unmoved', ${sql.lit(object)}, CAST(${some[0]?.id} AS text), -1
        WHERE (SELECT count(*) FROM held) <> ${sql.lit(some.length)}`.compile(ctx.db),
    );
  }
}

/** Holds notices as they were read: sent or not, and called off or not. Before any other write. */
export function noticesAsRead(
  ctx: Writer,
  notices: readonly Pick<NoticeRow, "id" | "state" | "stopped_at">[],
): void {
  queueAsRead(
    ctx,
    "core_notice",
    sql`FROM core_notice`,
    sql`concat_ws(':', id, state, CASE WHEN stopped_at IS NULL THEN 'on' ELSE 'off' END)`,
    notices.map((n) => ({
      id: n.id,
      key: [n.id, n.state, n.stopped_at === null ? "on" : "off"].join(":"),
    })),
  );
}

/** Holds people's rows as they were read. After the notices, and before any other write of theirs. */
export function peopleAsRead(ctx: Writer, rows: readonly NoticePersonRow[]): void {
  queueAsRead(
    ctx,
    "core_notice_person",
    sql`FROM core_notice_person`,
    sql`concat_ws(':', id, state, sends, CASE WHEN opened_at IS NULL THEN 'new' ELSE 'read' END)`,
    rows.map((r) => ({
      id: r.id,
      key: [r.id, r.state, Number(r.sends), r.opened_at === null ? "new" : "read"].join(":"),
    })),
  );
}
