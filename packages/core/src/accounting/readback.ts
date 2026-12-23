// Paid in the books (stage 61 step 6, decision 5): twice a day the runner asks the books about
// the open invoices the host posted. A payment the books show that the host did not send becomes
// a `core_accounting_readback` row, for a person to record on the invoice or dismiss. Nothing is
// marked paid here by itself (ADR 0427).
import type { CoreDatabase } from "@composable-os/db";
import { CompiledQuery, type Kysely } from "kysely";
import { newId } from "../ids.ts";

type Db = Kysely<CoreDatabase>;

/** The books are read for payments this often. */
export const READBACK_EVERY_HOURS = 12;
/** The most refs one `documentStatus` call takes (the contract's limit). */
const REFS_PER_CALL = 100;
/** The most open invoices one read looks at. */
export const READBACK_INVOICES_PER_RUN = 500;

/** A sent invoice of these books whose invoice here still has a balance. */
export const OPEN_SENT_INVOICES = `SELECT p.id, p.books_ref, p.source_id
  FROM core_accounting_post p JOIN core_invoice inv ON inv.id = p.source_id
  WHERE p.kind = 'invoice' AND p.state = 'sent' AND p.books_ref IS NOT NULL
    AND inv.state IN ('issued', 'sent', 'part_paid')`;

export interface ReadBooksPaymentsInput {
  db: Db;
  connectionId: string;
  /** One read of the books (`documentStatus`), as the host. */
  ask: (method: string, args: unknown[]) => Promise<{ value?: unknown }>;
  now: string;
}

interface Status {
  ref?: unknown;
  paymentsNotSent?: unknown;
}

/**
 * Reads the open invoices' payments in the books and keeps each one the host did not send, once.
 * Returns how many are new. A failure of the books throws: the caller leaves `readback_at` alone
 * and the next run reads again.
 */
export async function readBooksPayments(input: ReadBooksPaymentsInput): Promise<number> {
  const { db, connectionId, now } = input;
  const open = await db.executeQuery<{ id: string; books_ref: string; source_id: string }>(
    CompiledQuery.raw(
      `${OPEN_SENT_INVOICES} AND p.connection_id = ?1 ORDER BY p.id LIMIT ${READBACK_INVOICES_PER_RUN}`,
      [connectionId],
    ),
  );
  const byRef = new Map(open.rows.map((row) => [row.books_ref, row]));
  let found = 0;
  const refs = [...byRef.keys()];
  for (let i = 0; i < refs.length; i += REFS_PER_CALL) {
    const answer = (await input.ask("documentStatus", [refs.slice(i, i + REFS_PER_CALL)])).value;
    for (const status of (Array.isArray(answer) ? answer : []) as Status[]) {
      const post = typeof status.ref === "string" ? byRef.get(status.ref) : undefined;
      if (!post || !Array.isArray(status.paymentsNotSent)) continue;
      for (const payment of status.paymentsNotSent as Record<string, unknown>[]) {
        const { ref, date, amount } = payment;
        if (
          typeof ref !== "string" ||
          typeof date !== "string" ||
          !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
          typeof amount !== "number" ||
          !Number.isSafeInteger(amount) ||
          amount <= 0
        ) {
          continue;
        }
        const made = await db.executeQuery(
          CompiledQuery.raw(
            `INSERT INTO core_accounting_readback
               (id, connection_id, post_id, invoice_id, books_ref, paid_on, amount, state, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'open', ?8)
             ON CONFLICT (connection_id, books_ref) DO NOTHING`,
            [
              newId("accountingReadback"),
              connectionId,
              post.id,
              post.source_id,
              ref,
              date,
              amount,
              now,
            ],
          ),
        );
        found += Number(made.numAffectedRows ?? 0);
      }
    }
  }
  await db.executeQuery(
    CompiledQuery.raw("UPDATE core_accounting_settings SET readback_at = ?1 WHERE id = 1", [now]),
  );
  return found;
}
