// A sign-in code refused because everyone on file at the address is a child too young for a sign-in
// of their own (stage 163, ADR 2230). Often the address is a parent's that staff put on the child's
// record, and the parent reads only the answer everyone gets. So the staff who look after families
// are told, once for each address, on the child's page.
import type { CrmDb } from "@composable-os/db";
import { firstNameOf } from "../agreements/copy.ts";
import {
  loadCustomerByEmail,
  normaliseCustomerEmail,
  tooYoungToSignIn,
} from "../customers/accounts.ts";
import { sha256Hex } from "../digest.ts";
import { tellFamilyStaffNow } from "./staff.ts";

/** Tells staff when `email` got no sign-in code for this reason; nothing for any other. */
export async function reportTooYoungToSignIn(crm: CrmDb, email: string, now: Date): Promise<void> {
  const db = crm.query;
  const address = normaliseCustomerEmail(email);
  if (!address || (await loadCustomerByEmail(db, address))) return;
  const [child] = await tooYoungToSignIn(db, address, now.toISOString());
  if (!child) return;
  const name = (await firstNameOf(db, child)) || "This child";
  await tellFamilyStaffNow(db, now.toISOString(), {
    title: "Someone could not sign in",
    body: `A sign-in code was asked for with the email address on ${name}'s record, and none was sent: ${name} is too young for a sign-in of their own. If the address is a parent's, move it to the parent's record, and they can sign in.`,
    personId: child,
    // The address itself is written nowhere here.
    dedupeKey: `family.too_young_sign_in:${await sha256Hex(address)}`,
  });
}
