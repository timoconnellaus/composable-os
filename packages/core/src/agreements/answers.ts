// Who may read a health form's answers without being staff (ADR 0643 as amended 2026-12-24): only
// whoever gave them. Staff read them with agreements:health, through their own operations.
//
// - A person who answered for themselves reads their own.
// - What a parent or guardian answered for a child is that guardian's alone, while the child is
//   linked to them: another guardian, and the child, see only that the questions were answered.
// - A paper form's answers for a minor: a parent or guardian linked to them now (the host cannot
//   tell which one signed), never the child. An adult's own paper form is theirs.
//
// Every customer path that could hold an answer asks here (`me.agreements.get`, the signed PDF).
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { isLiveDependant } from "../visibility/guardians.ts";
import { isMinor, personFacts } from "./due.ts";

/** Whether the signed-in customer `me` may read the answers given with `acceptance`. */
export async function mayReadAnswers(
  db: Kysely<CoreDatabase>,
  acceptance: {
    by: "self" | "guardian" | "guest" | "paper";
    person_id: string | null;
    agent_person_id: string | null;
  },
  me: string | null,
): Promise<boolean> {
  const person = acceptance.person_id;
  if (!me || !person) return false;
  switch (acceptance.by) {
    case "guardian":
      return acceptance.agent_person_id === me && (await isLiveDependant(db, me, person));
    case "paper":
      if (person !== me) return isLiveDependant(db, me, person);
      return !isMinor(await personFacts(db, person));
    default:
      return person === me;
  }
}
