// A free first class, as Class settings says it (stage 187, ADR 2470): in which class types someone
// who has never been can book one free, how many places in each go free, and whether it is only for
// people nearby. Off, it is one sentence. The host decides who is new; nothing here does.
import {
  type BookingSettings,
  choicesOf,
  type MakeUpClassType,
  numberOf,
  placesWords,
  type SettingChanges,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useState } from "react";
import { Field, FieldDescription, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { SettingLine } from "../ui-setting-sentence/setting-sentence.tsx";
import { Ticks, WordPick } from "./make-up-rules.tsx";
import { RulePick } from "./rule-choice.tsx";

export function FreeClassRules({
  values,
  save,
  classTypes,
  saveClassType,
}: {
  values: BookingSettings;
  save: (values: SettingChanges) => void;
  classTypes: MakeUpClassType[];
  saveClassType: (type: MakeUpClassType, values: Pick<MakeUpClassType, "freeFirst">) => void;
}) {
  const given = String(values.freeClass ?? "off");
  const who = String(values.freeClassWho ?? "new");
  const most = numberOf(values.freeClassMost);
  const saved = String(values.freeClassPostcodes ?? "");
  const [postcodes, setPostcodes] = useState(saved);
  return (
    <>
      <SettingLine says={given === "off" ? undefined : t("gym.classSettings.freeClass.says")}>
        <span>{t("gym.classSettings.freeClass.for")}</span>
        <WordPick
          label={t("gym.classSettings.freeClass.for")}
          value={given}
          choices={[
            { value: "off", label: t("gym.classSettings.makeUp.off") },
            { value: "all", label: t("gym.classSettings.makeUp.all") },
            { value: "chosen", label: t("gym.classSettings.makeUp.chosen") },
          ]}
          onPick={(value) => save({ freeClass: value })}
        />
      </SettingLine>
      {given === "chosen" &&
        (classTypes.length ? (
          <Ticks
            label={t("gym.classSettings.freeClass.which")}
            types={classTypes}
            on={(type) => type.freeFirst}
            onTick={(type, freeFirst) => saveClassType(type, { freeFirst })}
          />
        ) : (
          <p className="text-[13px] leading-4.5 text-muted-foreground">
            {t("gym.classSettings.makeUp.noTypes")}
          </p>
        ))}
      {given !== "off" && (
        <>
          <SettingLine>
            <span>{t("gym.classSettings.freeClass.most")}</span>
            <RulePick
              label={t("gym.classSettings.freeClass.mostLabel")}
              value={most}
              choices={choicesOf([1, 2, 3, 5], most, placesWords)}
              none={t("gym.classSettings.limit.none")}
              noneLast
              other={{
                title: t("gym.classSettings.freeClass.mostLabel"),
                unit: "places",
                min: 1,
                max: 100,
              }}
              onPick={(value) => save({ freeClassMost: value })}
            />
          </SettingLine>
          <SettingLine>
            <span>{t("gym.classSettings.freeClass.who")}</span>
            <WordPick
              label={t("gym.classSettings.freeClass.who")}
              value={who}
              choices={[
                { value: "new", label: t("gym.classSettings.freeClass.new") },
                { value: "locals", label: t("gym.classSettings.freeClass.locals") },
              ]}
              onPick={(value) => save({ freeClassWho: value })}
            />
          </SettingLine>
          {who === "locals" && (
            <Field className="max-w-96 gap-1.5 pb-1">
              <FieldLabel htmlFor="free-class-postcodes">
                {t("gym.classSettings.freeClass.postcodes")}
              </FieldLabel>
              <Input
                id="free-class-postcodes"
                value={postcodes}
                onChange={(event) => setPostcodes(event.target.value)}
                onBlur={() => {
                  if (postcodes.trim() !== saved) save({ freeClassPostcodes: postcodes.trim() });
                }}
              />
              <FieldDescription>
                {saved
                  ? t("gym.classSettings.freeClass.postcodesHint")
                  : t("gym.classSettings.freeClass.postcodesNone")}
              </FieldDescription>
            </Field>
          )}
        </>
      )}
    </>
  );
}
