// The photo or PDF that proves a reason: to leave free (stage 161), or to pause (stage 162).
import { photoErrorWords } from "@composable-os/client";
import type { MembershipsHooks } from "@composable-os/pack-memberships/client";
import { t } from "@composable-os/pack-memberships/messages";
import { useId, useRef, useState } from "react";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";

/** One photo or PDF that proves the reason, sent as soon as it is chosen. */
export function Proof({
  useProofUpload,
  added,
  missing,
  onAdded,
  onSending,
}: Required<Pick<MembershipsHooks, "useProofUpload">> & {
  added: boolean;
  missing: boolean;
  onAdded: (id: string | null) => void;
  onSending: (sending: boolean) => void;
}) {
  const upload = useProofUpload();
  const id = useId();
  const [state, setState] = useState<"idle" | "sending">("idle");
  const [problem, setProblem] = useState<string | null>(null);
  // Only the last file chosen counts, whichever finishes first.
  const latest = useRef(0);

  async function send(file: File) {
    latest.current += 1;
    const mine = latest.current;
    setProblem(null);
    onAdded(null);
    setState("sending");
    onSending(true);
    try {
      const sent = await upload(
        { body: file, name: file.name, type: file.type, bytes: file.size },
        { use: "private" },
      );
      if (mine === latest.current) onAdded(sent.id);
    } catch (e) {
      if (mine === latest.current) setProblem(photoErrorWords(e));
    }
    if (mine !== latest.current) return;
    setState("idle");
    onSending(false);
  }

  const said = problem ?? (missing && !added ? t("gym.memberships.leaving.proofMissing") : null);
  return (
    <Field className="gap-2">
      <FieldLabel htmlFor={id}>{t("gym.memberships.leaving.proof")}</FieldLabel>
      <input
        id={id}
        type="file"
        accept="image/*,application/pdf"
        className="min-h-11 w-full text-sm file:mr-3 file:min-h-11 file:rounded-md file:border file:border-border file:bg-background file:px-4 file:font-medium"
        aria-invalid={said ? true : undefined}
        aria-describedby={`${id}-says`}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void send(file);
        }}
      />
      <span id={`${id}-says`} className="text-sm" role="status">
        {state === "sending"
          ? t("gym.memberships.leaving.proofSending")
          : added
            ? t("gym.memberships.leaving.proofAdded")
            : null}
      </span>
      {said ? <FieldError>{said}</FieldError> : null}
    </Field>
  );
}
