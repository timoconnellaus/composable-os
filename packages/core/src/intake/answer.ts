// The door for a declared intake (stage 54, ADR 1721, proposed): one invited Person sends a
// record with a fixed set of fields (a review), by a personal link about one record (the ask),
// once. There is no form record: what may be sent is the object's own declaration
// (`intake: { role: "declared" }`), and every value is checked as any write is.
//
// What holds, and where:
//   - only a pack's own tool reaches it, for its own object (`assertCalledByOwner`); staff never
//     answer for anyone;
//   - only a live personal link opens it: made by the host for one Person about one record, its
//     token kept as a hash. A guessed, used, expired or wrong link, a link to a form, and a link
//     about a record that can no longer be answered (a cancelled ask) all get the one refusal;
//   - the answer, the link's use and the asked record's move to `answered` are one batch: of two
//     answers at once by one link the database keeps one (migration 1010's trigger), and the
//     asked record's states refuse a second move;
//   - the record is the link's Person's, written as the host's own change; nothing the caller
//     sends names a Person, the asked record or a state;
//   - a deployment takes at most `DECLARED_HOURLY_CAP` answers an hour for one object; the
//     operation's `publicLimit` bounds each link.
import { sql } from "kysely";
import {
  ConflictError,
  NotFoundError,
  RateLimitedError,
  UnknownOperationError,
  ValidationError,
} from "../errors.ts";
import { objectTableOf } from "../extensions/schema.ts";
import { getObject } from "../fields/index.ts";
import type { HandlerContext } from "../operation.ts";
import { createRecord, updateRecordAsHost } from "../operations/record.ts";
import { linkRefused, useLinkStatement } from "./links.ts";
import { askerOf, assertCalledByOwner, hostView, linkOfCall, RECEIVED } from "./submit.ts";

/** Most answers one declared object takes in an hour, across the deployment. */
export const DECLARED_HOURLY_CAP = 200;
const HOUR_MS = 3_600_000;

export interface AnswerInput {
  object: string;
  values: Record<string, unknown>;
  honeypot?: string | undefined;
  /** A personal link's token, from its email (ADR 0723). */
  link?: string | undefined;
  /** A signed-in customer's own personal link, by its id. */
  linkId?: string | undefined;
}

async function answersSince(ctx: HandlerContext, object: string, since: string): Promise<number> {
  const table = objectTableOf(object);
  if (!table) return 0;
  const row = await sql<{ n: number }>`
    SELECT count(*) AS n FROM ${sql.table(table)} WHERE created_at > ${since}
  `.execute(ctx.db);
  return Number(row.rows[0]?.n ?? 0);
}

/** The door for a declared intake: see the file's comment. */
export async function answerDeclared(
  ctx: HandlerContext,
  input: AnswerInput,
): Promise<typeof RECEIVED> {
  assertCalledByOwner(ctx, "intake.answer", input.object);
  if (askerOf(ctx) === "staff") throw new UnknownOperationError("intake.answer");
  const object = getObject(input.object);
  const declared = object?.intake?.role === "declared" ? object.intake : null;
  if (!object || !declared) throw new UnknownOperationError("intake.answer");

  // The link: live, to this object with no form, about a record of the asked object.
  const link = await linkOfCall(ctx, input, object.name, true);
  if (!link || !link.recordId || link.recordObject !== declared.aboutObject) throw linkRefused();
  const asked = getObject(declared.aboutObject);
  const stateField = asked?.states?.field;
  if (!asked || !stateField) throw linkRefused();

  // The honeypot: answered as a kept answer, nothing stored, the link not used.
  if (input.honeypot) return RECEIVED;

  const hourAgo = new Date(Date.parse(ctx.now) - HOUR_MS).toISOString();
  if ((await answersSince(ctx, object.name, hourAgo)) >= DECLARED_HOURLY_CAP) {
    throw new RateLimitedError("Too many answers are coming in just now: try again later", {
      rule: "intake_cap",
    });
  }

  // Only the declared fields: a key naming anything else is refused by its name, never its value.
  const allowed = new Set(declared.fields);
  const stray = Object.keys(input.values).find((key) => !allowed.has(key));
  if (stray !== undefined) {
    throw new ValidationError("Some answers need another look", {
      rule: "answers",
      issues: [{ key: stray, fault: "unknown" }],
    });
  }

  const view = hostView(ctx, false);
  // The asked record moves to `answered` first: its states let only the host make the move, and
  // only from a state it may be answered in. A record that is gone, already moved or not in such
  // a state is the link's one refusal; any other fault (the database's, say) is thrown as it is,
  // so it is never read as a bad link.
  try {
    await updateRecordAsHost(view, asked.name, link.recordId, {
      [stateField]: declared.answered,
    });
  } catch (error) {
    if (
      error instanceof NotFoundError ||
      error instanceof ConflictError ||
      error instanceof ValidationError
    ) {
      throw linkRefused();
    }
    throw error;
  }
  const id = await createRecord(
    view,
    object,
    { ...input.values, [declared.person]: link.personId, [declared.about]: link.recordId },
    { by: "host" },
  );
  // Used up in the answer's own batch, by its id alone: a second answer racing this one fails
  // whole at the database, keeping nothing.
  const caller = ctx.onBehalfOf ?? ctx.principal;
  const by =
    input.link !== undefined
      ? { personId: link.sentTo ?? null, with: "email" as const }
      : {
          personId: caller.kind === "customer" ? caller.personId : null,
          with: "account" as const,
        };
  ctx.write(useLinkStatement(ctx.db, link.id, id, ctx.now, by));
  return RECEIVED;
}
