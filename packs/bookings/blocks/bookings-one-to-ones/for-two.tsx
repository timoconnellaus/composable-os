// One or two people, and who the second is: one of the family, or somebody else by name (stage 174,
// ADR 2343). The drawing has "How many?" on the member's phone (.kim/mockups/gym/coaching/,
// "set-up-a-one-to-one"); who the second is follows "Who is it for?". What it costs is the host's.
import type { OneToOneBooking } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useId, useState } from "react";
import { Tiles } from "../bookings-one-to-one-parts/parts.tsx";
import { Field, FieldDescription, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { Switch } from "../ui-switch/switch.tsx";

export function ForTwo({ two }: { two: NonNullable<OneToOneBooking["two"]> }) {
  const splitId = useId();
  const [other, setOther] = useState(false);
  // With nobody in the family, only a name can be given.
  const named = other || !two.others.length;
  return (
    <>
      {two.must ? (
        <p>{t("gym.oneToOne.forTwoOnly")}</p>
      ) : (
        <Tiles
          label={t("gym.oneToOne.howMany")}
          choices={[
            { key: "1", label: "1" },
            { key: "2", label: "2" },
          ]}
          chosen={two.on ? "2" : "1"}
          onChoose={(key) => two.count(key === "2" ? 2 : 1)}
        />
      )}
      {two.on ? (
        <div className="grid gap-3">
          {two.others.length ? (
            <Tiles
              label={t("gym.oneToOne.bringSomeone")}
              choices={[
                ...two.others.map((p) => ({
                  key: p.personId,
                  label: p.self ? t("gym.oneToOne.me") : p.name,
                })),
                { key: "other", label: t("gym.oneToOne.somebodyElse") },
              ]}
              chosen={named ? "other" : (two.secondId ?? "")}
              onChoose={(key) => {
                setOther(key === "other");
                two.bringPerson(key === "other" ? null : key);
              }}
            />
          ) : null}
          {named ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field need="required" missing={t("gym.oneToOne.secondMissing")}>
                <FieldLabel>{t("gym.oneToOne.theirFirstName")}</FieldLabel>
                <Input
                  className="h-11"
                  maxLength={39}
                  autoComplete="off"
                  value={two.name.first}
                  onChange={(e) => two.bringNamed({ first: e.target.value })}
                />
              </Field>
              <Field need="optional">
                <FieldLabel>{t("gym.oneToOne.theirLastName")}</FieldLabel>
                <Input
                  className="h-11"
                  maxLength={40}
                  autoComplete="off"
                  value={two.name.last}
                  onChange={(e) => two.bringNamed({ last: e.target.value })}
                />
              </Field>
            </div>
          ) : null}
          {two.problem ? <FieldError>{two.problem}</FieldError> : null}
          {two.split === null ? null : (
            <Field orientation="horizontal" className="min-h-11 items-center gap-3">
              <Switch
                id={splitId}
                aria-describedby={`${splitId}-line`}
                checked={two.split}
                onCheckedChange={two.payHalf}
              />
              <div className="grid gap-0.5">
                <FieldLabel htmlFor={splitId} className="font-normal">
                  {t("gym.oneToOne.eachPays")}
                </FieldLabel>
                <FieldDescription id={`${splitId}-line`}>
                  {t("gym.oneToOne.eachPaysLine")}
                </FieldDescription>
              </div>
            </Field>
          )}
        </div>
      ) : null}
    </>
  );
}
