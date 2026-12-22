import { essentialOf, type RoutineMailKindManifest } from "@composable-os/sdk";
import { readStopToken, type StopScope, tokenOfLink } from "../contact/stop.ts";
import type { Db } from "./records.ts";

/** The line a stoppable email ends with, before its one-tap stop (ADR 0675). */
export const STOP_WORDS = "To stop getting these emails:";

/**
 * The stop link a prepared email's words end with, when it is a link on `site`'s stop route to a
 * token the host made for exactly `named`; else null (ADR 0675). One statement.
 */
export async function stopLinkOf(
  db: Db,
  body: string,
  site: string | null,
  named: StopScope,
): Promise<string | null> {
  const at = body.lastIndexOf(`\n${STOP_WORDS} `);
  if (at < 0) return null;
  const link = body.slice(at + STOP_WORDS.length + 2);
  const token = tokenOfLink(link, site);
  if (!token) return null;
  const found = await readStopToken(db, token);
  if (
    !found ||
    found.person !== named.person ||
    found.channel !== named.channel ||
    found.scope !== named.scope
  ) {
    return null;
  }
  return link;
}

/**
 * What a kind's one-tap stop turns off by email (ADR 0675): follow-ups on email, for a follow-up;
 * the kind itself, for an optional kind; nothing for an essential kind, whose email always goes.
 */
export function stopScopeOf(kindId: string, spec: RoutineMailKindManifest): string | null {
  if ((spec.purpose ?? "account") === "follow_up") return "follow_up";
  return essentialOf(spec) ? null : kindId;
}
