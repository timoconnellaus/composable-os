// A certificate as it is on paper, and the way to save it (drawn in
// .kim/mockups/gym/coaching/mock.html, #a-childs-level). Read from the record each time, so the name
// is the one they have today, and it opens for whoever may see the level (ADR 2351). It is white in
// the dark too: it is the page that will be printed.
import { certificatePath, type LevelsHooks } from "@composable-os/pack-levels/client";
import { t } from "@composable-os/pack-levels/messages";
import { AwardIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { LevelMark } from "./parts.tsx";

export type CertificateHooks = Pick<LevelsHooks, "useCertificate">;

/** Saves a file of the host's: `path` on its address. Left out, the browser downloads it. */
export type SaveFile = (path: string) => Promise<void>;

export function CertificateView({
  levels,
  standingId,
  look,
  onSave,
}: {
  levels: CertificateHooks;
  standingId: string;
  look: "belt" | "mark";
  onSave?: SaveFile | undefined;
}) {
  const asked = levels.useCertificate(standingId);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  if (asked.isPending) {
    return <PageSkeleton inPage shape="record" label={t("levels.certificate")} />;
  }
  if (asked.error || !asked.data) {
    return <FieldError>{t("levels.certificateNotLoaded")}</FieldError>;
  }
  const { certificate: says, logo, pdf } = asked.data;
  const path = certificatePath(standingId);
  const save = async () => {
    setFailed(false);
    setSaving(true);
    try {
      await onSave?.(path);
    } catch {
      setFailed(true);
    }
    setSaving(false);
  };
  return (
    <div className="grid gap-4">
      <div className="grid justify-items-center gap-1 rounded-lg border bg-white px-5 py-8 text-center text-black">
        {logo ? (
          <img src={logo} alt="" className="mb-1 max-h-14 max-w-40 object-contain" />
        ) : (
          <AwardIcon aria-hidden="true" className="mb-1 size-11" strokeWidth={1.6} />
        )}
        <p className="font-semibold">{says.business}</p>
        <p className="mt-6 text-3xl font-bold text-balance">{says.name}</p>
        <p className="mt-2">{says.says}</p>
        <p className="mt-1 mb-3 text-xl font-bold">{says.what}</p>
        {says.colour ? (
          <LevelMark
            level={{ color: says.colour }}
            look={look}
            className={look === "belt" ? "h-4 w-40" : "size-8"}
          />
        ) : null}
        <p className="mt-6">{says.on}</p>
        {says.by ? <p className="font-semibold">{says.by}</p> : null}
      </div>
      {failed ? <FieldError>{t("levels.certificateNotSaved")}</FieldError> : null}
      {!pdf ? (
        <p className="text-sm">{t("levels.certificateNoPdf")}</p>
      ) : onSave ? (
        <Button size="touch" disabled={saving} onClick={() => void save()}>
          {t("levels.saveCertificate")}
        </Button>
      ) : (
        <Button asChild size="touch">
          <a href={path} download="certificate.pdf">
            {t("levels.saveCertificate")}
          </a>
        </Button>
      )}
    </div>
  );
}
