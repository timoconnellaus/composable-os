// me.documents.* (stage 56 step 5, ADR 1730): what the business shared with a signed-in customer,
// and what they sent. Open to customers only, outside MCP and the assistant.
//
// What a customer may read is the customer's note scope in the seam
// (`visibility/shared-notes.ts`), asked on every call; anything else is the one not-found.
//
// `hostInternal`: it reads the host's own note and file rows for the caller (taken from the
// principal, never from input). `me.documents.get` also remembers that this account opened a
// shared note (`core_note_share_seen`): that row only stops it being listed as new.
//
// Cost: list is two statements (the page, its files); get is two and the seen row.
import { jsonColumn } from "@composable-os/db";
import { z } from "zod";
import { OperationError } from "../errors.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import type { CustomerPrincipal } from "../principals.ts";
import { filesOfNotes, recordFileSchema } from "../records/files.ts";
import { markSharedNoteSeen, type SharedNoteRow, sharedNotes } from "../visibility/shared-notes.ts";

/** The most documents one call lists, newest first. */
const DOCUMENTS_LISTED = 50;

const sectionSchema = z.object({ label: z.string(), text: z.string() });

const documentSummary = z.object({
  id: z.string(),
  kind: z.string().describe("The kind of note, as the business names it"),
  title: z.string().nullable().describe("The note's subject, when it has one"),
  person: z
    .object({ id: z.string(), name: z.string(), self: z.boolean() })
    .describe("Whose it is: you (self), or a child linked to you"),
  at: z.string().describe("When it was shared with you, or when you sent it"),
  sent: z.boolean().describe("True when you sent it yourself"),
  isNew: z.boolean().describe("Shared with you and not opened yet"),
  files: z.array(recordFileSchema),
});

const documentSchema = documentSummary.extend({
  text: z.string().nullable().describe("The note's text, as Markdown"),
  sections: z
    .array(sectionSchema)
    .nullable()
    .describe("A note written from a template: its sections, as their labels were"),
});

function customerOf(ctx: HandlerContext): CustomerPrincipal {
  const principal = ctx.principal;
  if (principal.kind !== "customer") {
    throw new OperationError("internal", `${ctx.operation} is for a customer's call`);
  }
  return principal;
}

const documentNotFound = () => new OperationError("not_found", "Not found", { object: "document" });

function summaryOf(
  row: SharedNoteRow,
  me: CustomerPrincipal,
  files: z.infer<typeof recordFileSchema>[],
): z.infer<typeof documentSummary> {
  const at = row.shared_at ?? row.created_at;
  return {
    id: row.id,
    kind: row.kind_name ?? "Note",
    title: row.subject,
    person: {
      id: row.person_id,
      name: row.person_name ?? "",
      self: row.person_id === me.personId,
    },
    at: typeof at === "string" ? at : new Date(at).toISOString(),
    sent: Boolean(row.mine),
    isNew: row.shared_at !== null && !row.mine && !row.seen,
    files,
  };
}

export const meDocumentsList = defineOperation({
  name: "me.documents.list",
  description:
    "The notes and files the business shared with you, as a signed-in customer, and the files " +
    "you sent, newest first: yours, and those of a child linked to you. Each says its kind, " +
    "whose it is, when it was shared, whether you have opened it and the names of its files. " +
    "Open one with me.documents.get to read it. Something the business stops sharing leaves " +
    "this list at once. Read-only.",
  input: z.object({}),
  output: z.object({ items: z.array(documentSummary) }),
  permission: "records:read",
  risk: "read",
  audiences: ["customer"],
  hostInternal: true,
  mcp: { expose: false },
  async handler(_input, ctx) {
    const me = customerOf(ctx);
    const rows = await sharedNotes(ctx.db, me, { limit: DOCUMENTS_LISTED });
    const files = await filesOfNotes(
      ctx.db,
      rows.map((row) => row.id),
    );
    return { items: rows.map((row) => summaryOf(row, me, files.get(row.id) ?? [])) };
  },
});

export const meDocumentsGet = defineOperation({
  name: "me.documents.get",
  description:
    "Read one note the business shared with you (or with a child linked to you), or one you " +
    "sent: its text and the names of its files. Opening a shared note marks it as seen, so it " +
    "is no longer listed as new. A note that is not shared with you now is not found.",
  input: z.object({ id: z.string().startsWith("act_").max(64).describe("The document's id") }),
  output: documentSchema,
  permission: "records:read",
  risk: "read",
  audiences: ["customer"],
  hostInternal: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const me = customerOf(ctx);
    const [row] = await sharedNotes(ctx.db, me, { only: input.id, limit: 1 });
    if (!row) throw documentNotFound();
    const files = await filesOfNotes(ctx.db, [row.id]);
    if (row.shared_at !== null && !row.mine && !row.seen) {
      await markSharedNoteSeen(ctx.db, me, row.id, ctx.now);
    }
    const sections = row.sections
      ? jsonColumn<{ label: string; text: string }[]>(row.sections as string)
      : null;
    return {
      ...summaryOf(row, me, files.get(row.id) ?? []),
      text: row.body,
      sections: sections?.map((s) => ({ label: s.label, text: s.text })) ?? null,
    };
  },
});

export const meDocumentsOperations = [meDocumentsList, meDocumentsGet] as const;
