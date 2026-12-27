// One level while levels are being set up (the right side of the agreed mock-up): what it is
// called and its colour, then what it takes to reach it and who moves people up.
import {
  COLORS,
  type LevelForm,
  newSkill,
  type Problem,
  type SkillForm,
} from "@composable-os/pack-levels/client";
import { t } from "@composable-os/pack-levels/messages";
import { ArrowDownIcon, ArrowUpIcon, Trash2Icon } from "lucide-react";
import { useId, useState } from "react";
import { LevelMark } from "../levels-parts/parts.tsx";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";
import { SkillRow } from "./skill-row.tsx";
import { type ClassType, TypeChips } from "./type-chips.tsx";

const WHO = ["coach", "grading", "itself"] as const;

export function LevelPanel({
  level,
  at,
  count,
  look,
  classTypes,
  oneToOnes,
  problem,
  onChange,
  onRemoveSkill,
  onMove,
  onRemove,
}: {
  level: LevelForm;
  /** Its place in the order, from 0. */
  at: number;
  count: number;
  look: "belt" | "mark";
  classTypes: readonly ClassType[] | null;
  oneToOnes: readonly ClassType[];
  problem: Problem | null;
  onChange: (change: Partial<LevelForm>) => void;
  onRemoveSkill: (skill: SkillForm) => void;
  onMove: (by: 1 | -1) => void;
  onRemove: () => void;
}) {
  const [adding, setAdding] = useState("");
  const heading = useId();
  const who = useId();
  const wrong = (field: Problem["field"]) =>
    problem?.level === level.key && !problem.skill && problem.field === field
      ? problem.message
      : null;
  const colors = COLORS.some((c) => c.value === level.color)
    ? COLORS
    : [{ value: level.color, label: level.color }, ...COLORS];
  const add = () => {
    const name = adding.trim();
    if (!name) return;
    onChange({ skills: [...level.skills, newSkill(name)] });
    setAdding("");
  };
  const setSkill = (key: string, change: Partial<SkillForm>) =>
    onChange({ skills: level.skills.map((s) => (s.key === key ? { ...s, ...change } : s)) });
  return (
    <section aria-labelledby={heading} className="grid gap-6 rounded-lg border bg-card p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <LevelMark level={level} look={look} />
        <h2 id={heading} className="min-w-0 flex-1 text-lg font-semibold break-words">
          {t("levels.toReach", { level: level.name || t("levels.newLevel", { n: at + 1 }) })}
        </h2>
        <Button
          variant="ghost"
          size="icon-touch"
          disabled={at === 0}
          aria-label={t("levels.earlier")}
          onClick={() => onMove(-1)}
        >
          <ArrowUpIcon aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="icon-touch"
          disabled={at === count - 1}
          aria-label={t("levels.later")}
          onClick={() => onMove(1)}
        >
          <ArrowDownIcon aria-hidden="true" />
        </Button>
      </div>
      <div className="grid gap-4 sm:grid-cols-[1fr_auto_auto]">
        <Field>
          <FieldLabel>{t("levels.levelName")}</FieldLabel>
          <Input
            value={level.name}
            maxLength={60}
            aria-invalid={wrong("levelName") !== null}
            onChange={(e) => onChange({ name: e.target.value })}
          />
          {wrong("levelName") ? <FieldError>{wrong("levelName")}</FieldError> : null}
        </Field>
        <Field>
          <FieldLabel>{t("levels.colour")}</FieldLabel>
          <Select value={level.color} onValueChange={(color) => onChange({ color })}>
            <SelectTrigger className="w-full sm:w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {colors.map((c) => (
                <SelectItem key={c.value} value={c.value}>
                  <LevelMark level={{ color: c.value }} look="mark" />
                  {c.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        {look === "belt" ? (
          <Field>
            <FieldLabel>{t("levels.stripes")}</FieldLabel>
            <Select
              value={String(level.stripes)}
              onValueChange={(n) => onChange({ stripes: Number(n) })}
            >
              <SelectTrigger className="w-full sm:w-24">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[0, 1, 2, 3, 4].map((n) => (
                  <SelectItem key={n} value={String(n)}>
                    {n === 0 ? t("levels.stripesNone") : n}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        ) : null}
      </div>
      <section aria-label={t("levels.skills")} className="grid gap-2">
        <h3 className="text-sm font-medium">{t("levels.skills")}</h3>
        {level.skills.length ? (
          <ul className="grid">
            {level.skills.map((skill) => (
              <SkillRow
                key={skill.key}
                skill={skill}
                classTypes={classTypes}
                oneToOnes={oneToOnes}
                problem={problem}
                onChange={(change) => setSkill(skill.key, change)}
                onRemove={() => onRemoveSkill(skill)}
              />
            ))}
          </ul>
        ) : null}
        <div className="flex gap-2">
          <Input
            className="min-w-0 flex-1"
            aria-label={t("levels.addSkill")}
            placeholder={t("levels.addSkill")}
            maxLength={120}
            value={adding}
            onChange={(e) => setAdding(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              add();
            }}
          />
          <Button variant="outline" onClick={add}>
            {t("levels.add")}
          </Button>
        </div>
      </section>
      {at > 0 && classTypes ? (
        <section aria-label={t("levels.classes")} className="grid gap-2">
          <h3 className="text-sm font-medium">{t("levels.classes")}</h3>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span>{t("levels.atLeast")}</span>
            <Input
              className="w-20"
              inputMode="numeric"
              placeholder="0"
              aria-label={`${t("levels.atLeast")} ${t("levels.classesBefore")}`}
              value={level.classes}
              aria-invalid={wrong("classes") !== null}
              onChange={(e) => onChange({ classes: e.target.value })}
            />
            <span>{t("levels.classesBefore")}</span>
          </div>
          {wrong("classes") ? <FieldError>{wrong("classes")}</FieldError> : null}
          {level.classes.trim() ? (
            <TypeChips
              label={t("levels.ofTypes")}
              types={classTypes}
              value={level.classTypes}
              onChange={(types) => onChange({ classTypes: types })}
            />
          ) : null}
        </section>
      ) : null}
      {at > 0 ? (
        <section aria-label={t("levels.timeHeading")} className="grid gap-2">
          <h3 className="text-sm font-medium">{t("levels.timeHeading")}</h3>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span>{t("levels.atLeast")}</span>
            <Input
              className="w-20"
              inputMode="numeric"
              placeholder="0"
              aria-label={t("levels.timeHeading")}
              value={level.time}
              aria-invalid={wrong("time") !== null}
              onChange={(e) => onChange({ time: e.target.value })}
            />
            <Select
              value={level.timeUnit}
              onValueChange={(unit) =>
                onChange({ timeUnit: unit === "weeks" ? "weeks" : "months" })
              }
            >
              <SelectTrigger aria-label={t("levels.countedIn")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="weeks">{t("levels.weeks")}</SelectItem>
                <SelectItem value="months">{t("levels.months")}</SelectItem>
              </SelectContent>
            </Select>
            <span>{t("levels.timeBefore")}</span>
          </div>
          {wrong("time") ? <FieldError>{wrong("time")}</FieldError> : null}
        </section>
      ) : null}
      <div className="grid gap-2">
        <h3 id={who} className="text-sm font-medium">
          {t("levels.whoMoves")}
        </h3>
        <ToggleGroup
          type="single"
          variant="outline"
          size="touch"
          spacing={2}
          className="flex-wrap"
          aria-labelledby={who}
          value={level.movedBy}
          onValueChange={(value) => {
            const chosen = WHO.find((w) => w === value);
            if (chosen) onChange({ movedBy: chosen });
          }}
        >
          {WHO.map((w) => (
            <ToggleGroupItem key={w} value={w}>
              {t(`levels.by.${w}`)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      {count > 1 ? (
        <Button variant="ghost" size="touch" className="w-fit" onClick={onRemove}>
          <Trash2Icon aria-hidden="true" />
          {t("levels.removeLevel")}
        </Button>
      ) : null}
    </section>
  );
}
