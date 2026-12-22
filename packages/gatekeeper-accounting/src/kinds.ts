// The session's methods and the kinds its writes are journalled under (ADR 0880): a contact and an
// entry may be approved automatically, because the host's outbox does the approving; a void never
// is.
import type { AccountingWrite } from "./apply.js";
import type { AccountingSession } from "./types.js";

/** An action's kind, as the approval queue groups and names it. */
export type AccountingActionKind = { tag: string; label: string };

export const CONTACT_KIND: AccountingActionKind = {
  tag: "accounting.contact",
  label: "Create or update a contact in the books",
};
export const POST_KIND: AccountingActionKind = {
  tag: "accounting.post",
  label: "Post an entry to the books",
};
export const VOID_KIND: AccountingActionKind = {
  tag: "accounting.void",
  label: "Void a document in the books",
};

/** Every method of the session: the contract has no other (no delete, no edit of an entry). */
export const ACCOUNTING_SESSION_METHODS = [
  "describeBooks",
  "listAccounts",
  "listTaxRates",
  "findContacts",
  "documentStatus",
  "findByReference",
  "upsertContact",
  "postSummary",
  "postTransfer",
  "postInvoice",
  "postCreditNote",
  "postPayment",
  "postRefund",
  "voidDocument",
] as const satisfies readonly (keyof AccountingSession)[];

/** The kind a write is journalled under, and whether a host may approve it without a person. */
export function kindOfWrite(write: AccountingWrite): {
  kind: AccountingActionKind;
  autoApprovable: boolean;
} {
  if (write.kind === "contact") return { kind: CONTACT_KIND, autoApprovable: true };
  // Takes a document out of the books' totals: a person decides every one.
  if (write.kind === "void") return { kind: VOID_KIND, autoApprovable: false };
  return { kind: POST_KIND, autoApprovable: true };
}
