// One certificate the business asks for, being added or changed: its name, whether it is needed,
// how long it lasts and who needs it, by role and by the work they do.
// Drawn in .kim/mockups/gym/coach-pages/, `certificates-1`.
import {
  type AskedCertificate,
  type CertificateInput,
  type CertificatesAsked,
  lastsWords,
  ROLE_NEED,
} from "@composable-os/pack-rostering/client";
import { t } from "@composable-os/pack-rostering/messages";
import { type FormEvent, useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldDescription, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { Picker } from "../ui-picker/picker.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";

const NEVER = "never";
const USUAL = [12, 24, 36, 60];

const keyOf = (n: { object: string; id: string }) => `${n.object}|${n.id}`;
const needOf = (key: string) => {
  const at = key.indexOf("|");
  return { object: key.slice(0, at), id: key.slice(at + 1) };
};

export function CertificateForm({
  start,
  asked,
  busy,
  refused,
  onSave,
  onRemove,
}: {
  start: Omit<AskedCertificate, "id"> & { id?: string };
  asked: Pick<CertificatesAsked, "kinds" | "roles">;
  busy: boolean;
  refused: string | null;
  onSave: (certificate: CertificateInput) => void;
  onRemove?: () => void;
}) {
  const [name, setName] = useState(start.name);
  const [needed, setNeeded] = useState(start.needed);
  const [lasts, setLasts] = useState(start.lastsMonths);
  const [needs, setNeeds] = useState(start.needs.map(keyOf));
  const [wrong, setWrong] = useState(false);
  const neededId = useId();
  const roleOptions = asked.roles.map((r) => ({
    value: keyOf({ object: ROLE_NEED, id: r.id }),
    label: r.label,
  }));
  // Two kinds of work of one name (a class and a duty) say which each is.
  const twice = (kind: string) => asked.kinds.filter((k) => k.name === kind).length > 1;
  const kindOptions = asked.kinds.map((k) => ({
    value: keyOf(k),
    label: twice(k.name) ? `${k.name} (${k.objectLabel})` : k.name,
  }));
  const isRole = (key: string) => needOf(key).object === ROLE_NEED;
  const roles = needs.filter(isRole);
  const kinds = needs.filter((key) => !isRole(key));
  const children = asked.kinds.filter((k) => k.children).map(keyOf);
  const left = children.filter((key) => !needs.includes(key));
  const lengths = [...new Set([...USUAL, ...(lasts === null ? [] : [lasts])])].sort(
    (a, b) => a - b,
  );

  function save(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return setWrong(true);
    onSave({
      ...(start.id ? { id: start.id } : {}),
      name: name.trim(),
      needed,
      lastsMonths: lasts,
      needs: needs.map(needOf),
    });
  }

  return (
    <form className="grid gap-6 p-4 sm:p-6" onSubmit={save}>
      <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
        <Field>
          <FieldLabel>{t("rostering.certificates.setup.name")}</FieldLabel>
          <Input
            className="phone:h-11"
            maxLength={80}
            value={name}
            aria-invalid={wrong}
            onChange={(e) => {
              setWrong(false);
              setName(e.target.value);
            }}
          />
          {wrong ? <FieldError>{t("rostering.certificates.setup.nameNeeded")}</FieldError> : null}
        </Field>
        <Field>
          <FieldLabel>{t("rostering.certificates.setup.lasts")}</FieldLabel>
          <Select
            value={lasts === null ? NEVER : String(lasts)}
            onValueChange={(v) => setLasts(v === NEVER ? null : Number(v))}
          >
            <SelectTrigger className="w-full sm:w-44 phone:h-11">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NEVER}>{lastsWords(null)}</SelectItem>
              {lengths.map((n) => (
                <SelectItem key={n} value={String(n)}>
                  {lastsWords(n)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>
      <div className="grid gap-2">
        <p id={neededId} className="text-sm font-medium">
          {t("rostering.certificates.setup.needed")}
        </p>
        <ToggleGroup
          type="single"
          variant="outline"
          size="touch"
          spacing={2}
          aria-labelledby={neededId}
          value={needed ? "yes" : "no"}
          onValueChange={(v) => (v ? setNeeded(v === "yes") : undefined)}
        >
          <ToggleGroupItem value="yes">
            {t("rostering.certificates.setup.neededYes")}
          </ToggleGroupItem>
          <ToggleGroupItem value="no">{t("rostering.certificates.setup.neededNo")}</ToggleGroupItem>
        </ToggleGroup>
      </div>
      <div className="grid gap-2">
        <p className="text-sm font-medium">{t("rostering.certificates.setup.roles")}</p>
        <Picker
          className="phone:[&_button]:min-h-11"
          label={t("rostering.certificates.setup.roles")}
          options={roleOptions}
          value={roles}
          onValueChange={(chosen) => setNeeds([...chosen, ...kinds])}
        />
      </div>
      {kindOptions.length ? (
        <div className="grid gap-2">
          <p className="text-sm font-medium">{t("rostering.certificates.setup.kinds")}</p>
          <FieldDescription>{t("rostering.certificates.setup.kindsHow")}</FieldDescription>
          <Picker
            className="phone:[&_button]:min-h-11"
            label={t("rostering.certificates.setup.kinds")}
            placeholder={t("rostering.certificates.setup.kindsPlaceholder")}
            options={kindOptions}
            value={kinds}
            onValueChange={(chosen) => setNeeds([...roles, ...chosen])}
          />
          {left.length ? (
            <Button
              type="button"
              variant="outline"
              size="touch"
              className="w-fit"
              onClick={() => {
                setNeeds([...needs, ...left]);
                setNeeded(true);
              }}
            >
              {t("rostering.certificates.setup.children")}
            </Button>
          ) : null}
        </div>
      ) : null}
      {refused ? <FieldError>{refused}</FieldError> : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="touch" disabled={busy}>
          {t("rostering.certificates.save")}
        </Button>
        {onRemove ? (
          <Button type="button" variant="ghost" size="touch" disabled={busy} onClick={onRemove}>
            {t("rostering.certificates.setup.remove")}
          </Button>
        ) : null}
      </div>
    </form>
  );
}
