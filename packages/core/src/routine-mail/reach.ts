// How a Person is reached by text or push (ADR 0670): the seam the send path asks, once per
// recipient and channel, when a routine message is prepared. Which number is textable is
// `textReach` (marks on phone numbers, a number checked by code, a STOP: ADR 0673, texts.ts);
// whether they are signed in on the business's app is `pushReach` (ADR 2080, pushes.ts). One who is
// not is `no_channel`, and their email goes as before. Each answer costs a bounded number of
// statements (the cost test counts them).
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { pushReach } from "./pushes.ts";
import { textReach } from "./texts.ts";

export type Reached =
  /** Where it goes (a number, a device), kept on the row until it is decided; and the caps' key. */
  | { to: string; key: string }
  /**
   * Why it cannot go: the row is `no_channel` with this reason; `stopped` when it is the
   * person's own stop (a STOP reply), and the row says so.
   */
  | { reason: string; stopped?: true };

export interface ChannelReach {
  /** The Person's textable mobile, or why there is none. */
  text(db: Kysely<CoreDatabase>, personId: string): Promise<Reached>;
  /** The Person's app, registered for push on a live device session, or why there is none. */
  push(db: Kysely<CoreDatabase>, personId: string): Promise<Reached>;
}

/** The host's reach: textable numbers (ADR 0673) and the app's phones (ADR 2080). */
export const HOST_REACH: ChannelReach = { text: textReach, push: pushReach };
