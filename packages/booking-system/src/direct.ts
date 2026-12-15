// The session's rules over a system object: every input checked and every answer shaped, with
// nothing to record. The host reads the file source through it (core's outside copy), and the
// conformance suite runs against it (the fake in memory, or a real system from a person's test
// script).

import { checkedReads } from "./reads.js";
import type { BookingSystem } from "./system.js";
import type { BookingSystemSession } from "./types.js";

export function directSession(system: BookingSystem): BookingSystemSession {
  return checkedReads(() => system);
}
