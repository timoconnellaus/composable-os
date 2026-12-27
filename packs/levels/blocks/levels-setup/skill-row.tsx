// One skill while levels are being set up: its name, and its settings opened under it (a video,
// how long it lasts, and with classes, done by itself after some).
import type { Problem, SkillForm } from "@composable-os/pack-levels/client";
import { t } from "@composable-os/pack-levels/messages";
import { CheckIcon, SlidersHorizontalIcon, XIcon } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Checkbox } from "../ui-checkbox/checkbox.tsx";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { type ClassType, TypeChips } from "./type-chips.tsx";

const MONTHS = [1, 3, 6, 12, 18, 24, 36, 60];

export function SkillSettings({
  skill,
  classTypes,
  oneToOnes,
  problem,
  onChange,
}: {
  skill: SkillForm;
  classTypes: readonly ClassType[] | null;
  oneToOnes: readonly ClassType[];
  problem: Problem | null;
  onChange: (change: Partial<SkillForm>) => void;
}) {
  const auto = useId();
  const places = [
    ...(classTypes ?? []).map((one) => ({ value: `class:${one.id}`, name: one.name })),
    ...oneToOnes.map((one) => ({ value: `oneToOne:${one.id}`, name: one.name })),
  ];
  const wrong = (field: Problem["field"]) =>
    problem?.skill === skill.key && problem.field === field ? problem.message : null;
  const lasts = [...new Set([...MONTHS, ...(skill.runsOutAfter ? [skill.runsOutAfter] : [])])].sort(
    (a, b) => a - b,
  );
  return (
    <div className="grid gap-4">
      <Field>
        <FieldLabel>{t("levels.runsOut")}</FieldLabel>
        <Select
          value={skill.runsOutAfter ? String(skill.runsOutAfter) : "never"}
          onValueChange={(value) =>
            onChange({ runsOutAfter: value === "never" ? null : Number(value) })
          }
        >
          <SelectTrigger className="w-full sm:w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="never">{t("levels.never")}</SelectItem>
            {lasts.map((n) => (
              <SelectItem key={n} value={String(n)}>
                {n === 1 ? t("levels.month1") : t("levels.monthsN", { n })}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      {places.length ? (
        <Field>
          <FieldLabel>{t("levels.getIt")}</FieldLabel>
          <Select
            value={skill.from || "ask"}
            onValueChange={(value) => onChange({ from: value === "ask" ? "" : value })}
          >
            <SelectTrigger className="w-full sm:w-72">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ask">{t("levels.getItAsk")}</SelectItem>
              {places.map((place) => (
                <SelectItem key={place.value} value={place.value}>
                  {place.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      ) : null}
      {skill.from.startsWith("oneToOne:") ? (
        <Field orientation="horizontal">
          <Checkbox
            id={auto}
            checked={skill.afterOneToOne}
            onCheckedChange={(on) => onChange({ afterOneToOne: on === true })}
          />
          <FieldLabel htmlFor={auto} className="font-normal">
            {t("levels.afterOneToOne")}
          </FieldLabel>
        </Field>
      ) : null}
      <Field need="optional">
        <FieldLabel>{t("levels.videoLink")}</FieldLabel>
        <Input
          type="url"
          inputMode="url"
          placeholder="https://"
          value={skill.video}
          aria-invalid={wrong("video") !== null}
          onChange={(e) => onChange({ video: e.target.value })}
        />
        {wrong("video") ? <FieldError>{wrong("video")}</FieldError> : null}
      </Field>
      {classTypes ? (
        <div className="grid gap-2">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span>{t("levels.autoAfter")}</span>
            <Input
              aria-label={`${t("levels.autoAfter")} ${t("levels.autoClasses")}`}
              className="w-20"
              inputMode="numeric"
              value={skill.autoClasses}
              aria-invalid={wrong("auto") !== null}
              onChange={(e) => onChange({ autoClasses: e.target.value })}
            />
            <span>{t("levels.autoClasses")}</span>
          </div>
          {wrong("auto") ? <FieldError>{wrong("auto")}</FieldError> : null}
          {skill.autoClasses.trim() ? (
            <TypeChips
              label={t("levels.ofTypes")}
              types={classTypes}
              value={skill.autoTypes}
              onChange={(autoTypes) => onChange({ autoTypes })}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function SkillRow({
  skill,
  classTypes,
  oneToOnes,
  problem,
  onChange,
  onRemove,
}: {
  skill: SkillForm;
  classTypes: readonly ClassType[] | null;
  oneToOnes: readonly ClassType[];
  problem: Problem | null;
  onChange: (change: Partial<SkillForm>) => void;
  onRemove: () => void;
}) {
  const [open, setOpen] = useState(false);
  const panel = useId();
  // Something to put right in here is shown, not left behind its button.
  const wrongHere = problem?.skill === skill.key;
  useEffect(() => {
    if (wrongHere) setOpen(true);
  }, [wrongHere]);
  return (
    <li className="border-t first:border-t-0">
      <div className="flex min-h-12 items-center gap-2">
        <CheckIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 text-sm break-words">{skill.name}</span>
        <Button
          variant="ghost"
          size="icon-touch"
          aria-expanded={open}
          aria-controls={panel}
          aria-label={t("levels.skillSettings", { skill: skill.name })}
          onClick={() => setOpen(!open)}
        >
          <SlidersHorizontalIcon aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="icon-touch"
          aria-label={t("levels.removeSkill", { skill: skill.name })}
          onClick={onRemove}
        >
          <XIcon aria-hidden="true" />
        </Button>
      </div>
      <div id={panel} hidden={!open} className="pb-4 pl-6">
        {open ? (
          <SkillSettings
            skill={skill}
            classTypes={classTypes}
            oneToOnes={oneToOnes}
            problem={problem}
            onChange={onChange}
          />
        ) : null}
      </div>
    </li>
  );
}
