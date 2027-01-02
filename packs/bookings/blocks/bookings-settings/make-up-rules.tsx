// Make-up classes, as Class settings says them (stage 182, ADR 2422): whether someone who says in
// time that they can't come gets one, and until when and in what it can be used. Off, it is one
// sentence. The host gives them and holds every rule; nothing here decides one.
import type { ScreenLinks } from "@composable-os/client";
import {
  type BookingSettings,
  choicesOf,
  daysWords,
  hoursWords,
  type MakeUpClassType,
  makeUpsWords,
  minutesWords,
  numberOf,
  type SettingChanges,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { PlusIcon } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Checkbox } from "../ui-checkbox/checkbox.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../ui-dropdown-menu/dropdown-menu.tsx";
import { Field, FieldLabel } from "../ui-field/field.tsx";
import { SelectItem } from "../ui-select/select.tsx";
import { SettingChoice, SettingLine } from "../ui-setting-sentence/setting-sentence.tsx";
import { RulePick } from "./rule-choice.tsx";

export interface MakeUpRulesProps {
  values: BookingSettings;
  save: (values: SettingChanges) => void;
  /** Every class type, with what it says of make-ups. */
  classTypes: MakeUpClassType[];
  saveClassType: (
    type: MakeUpClassType,
    values: Partial<Pick<MakeUpClassType, "makeUps" | "makeUpIn" | "freeFirst">>,
  ) => void;
  /** The names of the terms whose dates are set and not over. */
  terms: readonly string[];
  links?: ScreenLinks;
}

/** One of a few words inside a sentence. */
export function WordPick({
  label,
  value,
  choices,
  onPick,
}: {
  label: string;
  value: string;
  choices: readonly { value: string; label: string }[];
  onPick: (value: string) => void;
}) {
  return (
    <SettingChoice aria-label={label} value={value} onValueChange={onPick}>
      {choices.map((choice) => (
        <SelectItem key={choice.value} value={choice.value}>
          {choice.label}
        </SelectItem>
      ))}
    </SettingChoice>
  );
}

/** Class types to tick, in a row that wraps. */
export function Ticks({
  label,
  types,
  on,
  onTick,
}: {
  label: string;
  types: readonly MakeUpClassType[];
  on: (type: MakeUpClassType) => boolean;
  onTick: (type: MakeUpClassType, ticked: boolean) => void;
}) {
  const id = useId();
  return (
    <fieldset aria-label={label} className="flex flex-wrap gap-x-5 gap-y-1 pb-1">
      {types.map((type) => (
        <Field key={type.id} orientation="horizontal" className="min-h-9 w-auto max-md:min-h-11">
          <Checkbox
            id={`${id}-${type.id}`}
            checked={on(type)}
            onCheckedChange={(ticked) => onTick(type, ticked === true)}
          />
          <FieldLabel htmlFor={`${id}-${type.id}`} className="font-normal">
            {type.name}
          </FieldLabel>
        </Field>
      ))}
    </fieldset>
  );
}

function Terms({ terms, links }: Pick<MakeUpRulesProps, "terms" | "links">) {
  return (
    <p className="text-[13px] leading-4.5 text-muted-foreground">
      {terms.length
        ? t("gym.classSettings.makeUp.terms", { terms: terms.join(", ") })
        : t("gym.classSettings.makeUp.noTerms")}
      {links && (
        <Button variant="link" className="h-auto px-1.5 py-0 text-[13px] max-md:min-h-11" asChild>
          <a href={links.list("bookings.term")}>
            {terms.length
              ? t("gym.classSettings.makeUp.changeTerms")
              : t("gym.classSettings.makeUp.addTerms")}
          </a>
        </Button>
      )}
    </p>
  );
}

/** Which other class types a make-up may be used in: only those that say so, and "+" for more. */
function AlsoIn({
  classTypes,
  giving,
  saveClassType,
}: Pick<MakeUpRulesProps, "classTypes" | "saveClassType"> & { giving: MakeUpClassType[] }) {
  // Added on this visit and nothing ticked yet: shown, with nothing of its own to save.
  const [added, setAdded] = useState<readonly string[]>([]);
  const shown = giving.filter((type) => type.makeUpIn.length || added.includes(type.id));
  const left = giving.filter((type) => !shown.includes(type));
  if (classTypes.length < 2) return null;
  return (
    <>
      {shown.map((type) => {
        const label = t("gym.classSettings.makeUp.alsoIn", { classType: type.name });
        return (
          <div key={type.id}>
            <p className="py-1.5 text-sm">{label}</p>
            <Ticks
              label={label}
              types={classTypes.filter((other) => other.id !== type.id)}
              on={(other) => type.makeUpIn.includes(other.id)}
              onTick={(other, ticked) =>
                saveClassType(type, {
                  makeUpIn: ticked
                    ? [...type.makeUpIn, other.id]
                    : type.makeUpIn.filter((id) => id !== other.id),
                })
              }
            />
          </div>
        );
      })}
      {left.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="-ml-3 self-start text-primary-ink max-md:h-11">
              <PlusIcon />
              {t("gym.classSettings.makeUp.addAlso")}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {left.map((type) => (
              <DropdownMenuItem
                key={type.id}
                className="max-md:min-h-11"
                onSelect={() => setAdded((all) => [...all, type.id])}
              >
                {type.name}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </>
  );
}

const LONG_BEFORE = [60, 120, 240, 360, 720, 1440] as const;

export function MakeUpRules({
  values,
  save,
  classTypes,
  saveClassType,
  terms,
  links,
}: MakeUpRulesProps) {
  const given = String(values.makeUps ?? "off");
  const useBy = String(values.makeUpUseBy ?? "next_month");
  const over = String(values.makeUpOver ?? "at_once");
  const said = numberOf(values.makeUpMinutes) ?? 0;
  const most = numberOf(values.makeUpMost);
  const days = numberOf(values.makeUpDays) ?? 30;
  const within = numberOf(values.makeUpWithinHours);
  const which = t("gym.classSettings.makeUp.for");
  return (
    <>
      <SettingLine>
        <span>{which}</span>
        <WordPick
          label={which}
          value={given}
          choices={[
            { value: "off", label: t("gym.classSettings.makeUp.off") },
            { value: "all", label: t("gym.classSettings.makeUp.all") },
            { value: "chosen", label: t("gym.classSettings.makeUp.chosen") },
          ]}
          onPick={(value) => save({ makeUps: value })}
        />
      </SettingLine>
      {given === "chosen" &&
        (classTypes.length ? (
          <Ticks
            label={t("gym.classSettings.makeUp.which")}
            types={classTypes}
            on={(type) => type.makeUps}
            onTick={(type, makeUps) => saveClassType(type, { makeUps })}
          />
        ) : (
          <p className="text-[13px] leading-4.5 text-muted-foreground">
            {t("gym.classSettings.makeUp.noTypes")}
          </p>
        ))}
      {given !== "off" && (
        <>
          <SettingLine says={t("gym.classSettings.makeUp.saidSays")}>
            <span>{t("gym.classSettings.makeUp.said")}</span>
            <RulePick
              label={t("gym.classSettings.makeUp.saidLabel")}
              value={said}
              choices={choicesOf(LONG_BEFORE, said, minutesWords)}
              other={{
                title: t("gym.classSettings.makeUp.saidLabel"),
                unit: "minutes",
                min: 0,
                max: 10_080,
              }}
              onPick={(value) => save({ makeUpMinutes: value })}
            />
            <span>{t("gym.classSettings.makeUp.beforeClass")}</span>
          </SettingLine>
          <SettingLine>
            <span>{t("gym.classSettings.makeUp.most")}</span>
            <RulePick
              label={t("gym.classSettings.makeUp.mostLabel")}
              value={most}
              choices={choicesOf([1, 2, 3, 4], most, makeUpsWords)}
              none={t("gym.classSettings.limit.none")}
              noneLast
              other={{
                title: t("gym.classSettings.makeUp.mostLabel"),
                unit: "classes",
                min: 1,
                max: 50,
              }}
              onPick={(value) => save({ makeUpMost: value })}
            />
            {most !== null && (
              <WordPick
                label={t("gym.classSettings.makeUp.overLabel")}
                value={over}
                choices={[
                  { value: "at_once", label: t("gym.classSettings.makeUp.atOnce") },
                  { value: "month", label: t("gym.classSettings.makeUp.month") },
                  { value: "term", label: t("gym.classSettings.makeUp.term") },
                ]}
                onPick={(value) => save({ makeUpOver: value })}
              />
            )}
          </SettingLine>
          <SettingLine>
            <span>{t("gym.classSettings.makeUp.useBy")}</span>
            <WordPick
              label={t("gym.classSettings.makeUp.useBy")}
              value={useBy}
              choices={[
                { value: "next_month", label: t("gym.classSettings.makeUp.nextMonth") },
                { value: "term", label: t("gym.classSettings.makeUp.termEnd") },
                { value: "days", label: t("gym.classSettings.makeUp.days") },
                { value: "never", label: t("gym.classSettings.makeUp.never") },
              ]}
              onPick={(value) => save({ makeUpUseBy: value })}
            />
            {useBy === "days" && (
              <RulePick
                label={t("gym.classSettings.makeUp.daysLabel")}
                value={days}
                choices={choicesOf([14, 30, 60, 90], days, daysWords)}
                other={{
                  title: t("gym.classSettings.makeUp.daysLabel"),
                  unit: "days",
                  min: 1,
                  max: 730,
                }}
                onPick={(value) => save({ makeUpDays: value })}
              />
            )}
          </SettingLine>
          {(useBy === "term" || (most !== null && over === "term")) && (
            <Terms terms={terms} {...(links ? { links } : {})} />
          )}
          <SettingLine>
            <span>{t("gym.classSettings.makeUp.books")}</span>
            <RulePick
              label={t("gym.classSettings.makeUp.books")}
              value={within}
              choices={choicesOf([2, 4, 12, 24, 48], within, hoursWords)}
              none={t("gym.classSettings.makeUp.anyTime")}
              other={{
                title: t("gym.classSettings.makeUp.books"),
                unit: "hours",
                min: 1,
                max: 1_344,
              }}
              onPick={(value) => save({ makeUpWithinHours: value })}
            />
            {within !== null && <span>{t("gym.classSettings.makeUp.beforeClass")}</span>}
          </SettingLine>
          <AlsoIn
            classTypes={classTypes}
            giving={given === "all" ? classTypes : classTypes.filter((type) => type.makeUps)}
            saveClassType={saveClassType}
          />
        </>
      )}
    </>
  );
}
