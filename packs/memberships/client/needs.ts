// What somebody has before they can have a plan or a pass (stage 157), as its screens say it. The
// host decides, when it is started, bought or given.
import { hostDetails } from "@composable-os/client";
import { t } from "../messages/en.ts";
import type { Plan } from "./index.ts";

export { type Needs, needsIn, needsStored } from "@composable-os/sdk/needs-words";

/** "Needs Induction", with a tick for somebody who has it. */
export const needsLineOf = ({ needs }: Pick<Plan, "needs">): string | null =>
  needs && (needs.met ? t("gym.memberships.needs.have", { needs: needs.words }) : needs.words);

/** The host's refusal of somebody without what is needed first; null when it is another. */
export function needsRefusalWords(error: unknown): string | null {
  if (hostDetails(error)?.rule !== "needs") return null;
  const { message } = (error ?? {}) as { message?: unknown };
  return typeof message === "string" && message ? message : null;
}
