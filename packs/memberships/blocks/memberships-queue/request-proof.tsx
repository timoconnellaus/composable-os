// The photo or PDF somebody added as proof when they asked to cancel (stage 161) or to pause (stage
// 162). It is private: its address works for this person only, and for minutes.
import type { MembershipsHooks } from "@composable-os/pack-memberships/client";
import { t } from "@composable-os/pack-memberships/messages";

export function RequestProof({
  memberships,
  proof,
}: {
  memberships: Pick<MembershipsHooks, "useProofs">;
  proof: string | null;
}) {
  const proofs = memberships.useProofs(proof ? [proof] : []);
  const [file] = proofs.data?.items ?? [];
  if (!proof || (!file && proofs.isPending)) return null;
  if (!file) return <p className="text-sm">{t("gym.memberships.requests.noProof")}</p>;
  return (
    <a
      href={file.url}
      target="_blank"
      rel="noreferrer"
      className="block w-fit underline underline-offset-4"
    >
      {file.type === "application/pdf" ? (
        <span className="inline-flex min-h-11 items-center">
          {t("gym.memberships.requests.saveProof")}
        </span>
      ) : (
        <img
          src={file.smallUrl ?? file.url}
          alt={t("gym.memberships.requests.proofAlt")}
          className="max-h-64 rounded-lg border border-border"
        />
      )}
    </a>
  );
}
