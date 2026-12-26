// Adding a certificate somebody holds: the dates it covers, its number and a photo or PDF of it.
// The file goes to the host first and is attached with the rest (ADR 0834); who may open it, and
// whether the certificate counts yet, are the host's.
import {
  forgetAfter,
  lastDayOf,
  type PersonCertificates,
  type RosteringHooks,
  rosterRefusal,
} from "@composable-os/pack-rostering/client";
import { t } from "@composable-os/pack-rostering/messages";
import { type FormEvent, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui-dialog/dialog.tsx";
import { Field, FieldDescription, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";

export type HoldHooks = Pick<RosteringHooks, "useCertificateHold" | "useCertificateFile">;

export function HoldForm({
  rostering,
  person,
  certificate,
  onClose,
  onAdded,
}: {
  rostering: HoldHooks;
  person: Pick<PersonCertificates, "account" | "name" | "own" | "mayCheck" | "asked">;
  certificate: string;
  onClose: () => void;
  onAdded: (said: string) => void;
}) {
  const hold = rostering.useCertificateHold();
  const send = rostering.useCertificateFile();
  const [from, setFrom] = useState("");
  const [until, setUntil] = useState("");
  // The end follows the start until somebody sets it themselves.
  const [ends, setEnds] = useState(false);
  const [number, setNumber] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const asked = person.asked.find((c) => c.id === certificate);
  const busy = hold.isPending || send.isPending;
  if (!asked) return null;

  async function add(event: FormEvent) {
    event.preventDefault();
    setRefused(null);
    try {
      const sent = file
        ? await send.mutateAsync({ name: file.name, body: file, type: file.type })
        : null;
      const made = await forgetAfter(hold, {
        certificate,
        ...(person.own ? {} : { account: person.account }),
        number: number.trim() || null,
        from: from || null,
        until: until || null,
        ...(sent ? { file: sent.id } : {}),
      });
      const key = made.checked ? "added" : "addedWaiting";
      onAdded(t(`rostering.certificates.${key}`, { name: asked?.name ?? "" }));
    } catch (error) {
      setRefused(rosterRefusal(error).message);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent>
        <form className="grid gap-4" onSubmit={add}>
          <DialogHeader>
            <DialogTitle>
              {t("rostering.certificates.form.title", { name: asked.name })}
            </DialogTitle>
            {person.mayCheck ? (
              <DialogDescription>{t("rostering.certificates.form.checkedNote")}</DialogDescription>
            ) : null}
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel>{t("rostering.certificates.form.from")}</FieldLabel>
              <Input
                type="date"
                className="phone:h-11"
                value={from}
                onChange={(e) => {
                  setFrom(e.target.value);
                  if (!ends && asked.lastsMonths && /^[12]\d{3}-/.test(e.target.value)) {
                    setUntil(lastDayOf(e.target.value, asked.lastsMonths));
                  }
                }}
              />
            </Field>
            <Field>
              <FieldLabel>{t("rostering.certificates.form.until")}</FieldLabel>
              <Input
                type="date"
                className="phone:h-11"
                value={until}
                min={from || undefined}
                onChange={(e) => {
                  setEnds(true);
                  setUntil(e.target.value);
                }}
              />
              <FieldDescription>{t("rostering.certificates.form.untilHow")}</FieldDescription>
            </Field>
          </div>
          <Field>
            <FieldLabel>{t("rostering.certificates.form.number")}</FieldLabel>
            <Input
              className="phone:h-11"
              maxLength={80}
              autoComplete="off"
              value={number}
              onChange={(e) => setNumber(e.target.value)}
            />
          </Field>
          <Field>
            <FieldLabel>{t("rostering.certificates.form.file")}</FieldLabel>
            <Input
              type="file"
              className="phone:h-11"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
            <FieldDescription>
              {person.own
                ? t("rostering.certificates.form.fileHow")
                : t("rostering.certificates.form.fileHowTheirs", { name: person.name })}
            </FieldDescription>
          </Field>
          {refused ? <FieldError>{refused}</FieldError> : null}
          <DialogFooter>
            <Button type="button" variant="outline" className="phone:h-11" onClick={onClose}>
              {t("rostering.certificates.cancel")}
            </Button>
            <Button type="submit" className="phone:h-11" disabled={busy}>
              {t("rostering.certificates.add")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
