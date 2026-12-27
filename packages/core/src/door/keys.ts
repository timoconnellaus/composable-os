// A card, a fob or a code of a person's own (stage 190, ADR 2502). The number is kept by the
// connection to the lock company and nowhere else; here is its keyed hash, the last letters of a card's,
// and for a code the encrypted copy its own person is shown.
import type { CoreDatabase } from "@composable-os/db";
import { type Kysely, sql } from "kysely";
import { ConflictError, ValidationError } from "../errors.ts";
import type { HandlerContext } from "../operation.ts";
import { jsonList } from "../records/common.ts";
import { doorKeys } from "./code.ts";

type Db = Kysely<CoreDatabase>;

export const OWN_CODE_DIGITS = 6;
/** The most cards and fobs somebody is given. Their code is one more. */
export const KEYS_MAX = 20;
export const STOP_WHYS = ["lost", "returned", "stopped"] as const;

/** A card's or fob's number as it is read or printed: letters and digits, the rest left out. */
export function cardNumber(typed: string): string {
  const number = typed.toUpperCase().replace(/[^0-9A-Z]/g, "");
  if (number.length < 4 || number.length > 64) {
    throw new ValidationError("A card or fob number has 4 to 64 letters and digits.", {
      field: "number",
    });
  }
  return number;
}

/**
 * What tells one card from another in a list: the last four of its number, or half of a short one.
 * The number itself opens a door, so it is never shown whole.
 */
export const cardLabel = (number: string) =>
  number.slice(-Math.min(4, Math.floor(number.length / 2)));

/** The digits that are one of the first anybody would try: 111111, 123456, 121212, 112233. */
export function easyToGuess(code: string): boolean {
  const digits = [...code].map(Number);
  const steps = digits.slice(1).map((d, i) => (d - (digits[i] as number) + 10) % 10);
  const repeats = [1, 2, 3].some((n) => digits.every((d, i) => d === digits[i % n]));
  const counts = steps.every((s) => s === 1) || steps.every((s) => s === 9);
  // A date is the next thing tried: 010190, 311299.
  const [day, month] = [Number(code.slice(0, 2)), Number(code.slice(2, 4))];
  const date = day >= 1 && day <= 31 && month >= 1 && month <= 12;
  return repeats || counts || date || new Set(digits).size < 3;
}

/** Six figures nobody has, none easy to guess. */
export async function newCode(ctx: HandlerContext): Promise<{ code: string; hmac: string }> {
  for (let tries = 0; tries < 50; tries++) {
    // Rejected above the last whole million, so that every code is as likely as another.
    const [n = 0] = crypto.getRandomValues(new Uint32Array(1));
    if (n >= 4_294_000_000) continue;
    const code = String(n % 1_000_000).padStart(OWN_CODE_DIGITS, "0");
    if (easyToGuess(code)) continue;
    const hmac = await keyHmac(ctx, code);
    if (!(await holderOf(ctx.db, hmac))) return { code, hmac };
  }
  throw new ConflictError("No code could be made. Try again.", { rule: "no_code" });
}

/** Apart from a check-in card's hash under the same secret, so neither is ever the other. */
export const keyHmac = (ctx: HandlerContext, value: string) =>
  doorKeys(ctx).cardHmac(`door:${value}`);

export async function holderOf(db: Db, hmac: string) {
  return db
    .selectFrom("core_door_key")
    .select(["id", "person_id"])
    .where("value_hmac", "=", hmac)
    .where("stopped_at", "is", null)
    .executeTakeFirst();
}

/** The doors are to be told of these people again, before a change that touches everybody. */
export function queueTell(ctx: HandlerContext, personIds: readonly string[]): void {
  if (!personIds.length) return;
  ctx.write(
    sql`INSERT INTO core_door_entry (person_id, due_at, first, rev)
      SELECT p.value, CAST(${ctx.now} AS timestamptz), true, 1
      FROM jsonb_array_elements_text(CAST(${JSON.stringify(personIds)} AS jsonb)) AS p(value)
      ON CONFLICT (person_id) DO UPDATE SET due_at = excluded.due_at, first = true,
        rev = core_door_entry.rev + 1`.compile(ctx.db),
  );
}

/** The connection now holds this key's number: whatever comes of its person, it is to be dropped. */
export function queueHeld(ctx: HandlerContext, personId: string, keyId: string): void {
  ctx.write(
    sql`UPDATE core_door_entry SET told = CAST(jsonb_set(
        coalesce(CAST(told AS jsonb), '{"mark": "", "keys": []}'), '{keys}',
        coalesce(CAST(told AS jsonb) -> 'keys', '[]') || to_jsonb(CAST(${keyId} AS text))) AS text)
      WHERE person_id = ${personId}`.compile(ctx.db),
  );
}

export function queueStopKeys(
  ctx: HandlerContext,
  ids: readonly string[],
  why: "lost" | "returned" | "replaced" | "stopped",
  /** Whose hand it was; null: the member's own. */
  by: string | null,
): void {
  if (!ids.length) return;
  ctx.write(
    ctx.db
      .updateTable("core_door_key")
      .set({ stopped_at: ctx.now, stopped_by: by, stopped_why: why, value_enc: null })
      .where("id", "in", jsonList(ids))
      .where("stopped_at", "is", null),
  );
}
