// A parent or guardian signs that a child may join (stage 163, ADR 2232): the one place that says
// whether someone may join or book yet. A business turns it on in Settings, Ages and families; it
// ships off, since the words and the law need a lawyer's reading first.
//
// Under the age the business says a parent signs until (`isMinor`, the same rule as its agreements),
// nobody starts a plan, buys a pass or is booked until a signing stands for them, whoever asks: the
// child, their parent, staff or an AI. The host's own moves and an import are not asked, as with the
// agreements. It says nothing of the agreements themselves, which are asked for after it.
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { loadAgeSettings } from "../ages/settings.ts";
import { firstNameOf } from "../agreements/copy.ts";
import { isMinor, personFacts } from "../agreements/due.ts";
import { ValidationError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import { bookedPerson } from "../person-stops/enforce.ts";
import { callerOf, type Mover } from "../records/transitions.ts";

type Db = Kysely<CoreDatabase>;

export const SIGNS_RULE = "guardian_signs";

export interface SigningState {
  /** `none`: not asked of them. `needed`: nobody is asked yet. `waiting`: an emailed link is open. */
  state: "none" | "needed" | "waiting" | "signed";
  /** Whose signature is waited for, or who signed. */
  by: string | null;
}

/** Whether a parent still has to sign for each of these People. */
export async function signingOf(
  db: Db,
  personIds: readonly string[],
  now: string,
): Promise<Map<string, SigningState>> {
  const out = new Map<string, SigningState>();
  if (!personIds.length) return out;
  const { parentSigns } = await loadAgeSettings(db);
  const rows = await db
    .selectFrom("core_guardian_signing")
    .select(["person_id", "state", "signer_name", "expires_at"])
    .where("person_id", "in", [...new Set(personIds)])
    .where("state", "in", ["waiting", "signed"])
    .execute();
  for (const id of new Set(personIds)) {
    const signed = rows.find((r) => r.person_id === id && r.state === "signed");
    if (signed) {
      out.set(id, { state: "signed", by: signed.signer_name });
      continue;
    }
    if (!parentSigns || !isMinor(await personFacts(db, id, now))) {
      out.set(id, { state: "none", by: null });
      continue;
    }
    const waiting = rows.find(
      (r) => r.person_id === id && r.state === "waiting" && (r.expires_at ?? "") > now,
    );
    out.set(
      id,
      waiting ? { state: "waiting", by: waiting.signer_name } : { state: "needed", by: null },
    );
  }
  return out;
}

/** Refuses while a parent or guardian still has to sign for `personId`. */
export async function requireSigned(ctx: HandlerContext, personId: string | null): Promise<void> {
  if (!personId) return;
  const signing = (await signingOf(ctx.db, [personId], ctx.now)).get(personId);
  if (!signing || signing.state === "none" || signing.state === "signed") return;
  // Inside a member's own write the principal is the host's; the caller is who asked.
  const caller = callerOf(ctx);
  const self = caller.kind === "customer" && caller.personId === personId;
  const who = (await firstNameOf(ctx.db, personId)) || "They";
  const waiting = signing.state === "waiting" && signing.by;
  throw new ValidationError(
    waiting
      ? `Waiting for ${signing.by} to sign.`
      : self
        ? "A parent or guardian signs before you join. Give us their name and email and we'll send them a link."
        : `A parent or guardian signs for ${who} first.`,
    {
      rule: SIGNS_RULE,
      personId,
      self,
      name: who,
      state: signing.state,
      // The parent's name is the child's and their family's to read, never a stranger's.
      ...(waiting ? { by: signing.by } : {}),
    },
  );
}

/** What is being bought: only things with ages (a plan, a pass) are joining. */
export async function enforceSignedPurchase(
  ctx: HandlerContext,
  objects: readonly string[],
  personId: string | null,
): Promise<void> {
  if (objects.some((name) => getObject(name)?.ages)) await requireSigned(ctx, personId);
}

/** A record that books a Person, entering a state that books them. */
export async function enforceSignedEntry(
  ctx: HandlerContext,
  object: ObjectDefinition,
  before: Record<string, unknown> | null,
  after: Record<string, unknown>,
  by: Mover,
  imported: boolean,
): Promise<void> {
  if (by === "host" || imported) return;
  const personId = bookedPerson(object, before, after);
  if (personId) await requireSigned(ctx, personId);
}
