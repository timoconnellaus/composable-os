// Levels being set up or changed (agreed mock-up:
// .kim/mockups/gym/levels-and-skills/mock.html, #set-up-levels): the name and the levels in order on
// the left, what the open one takes on the right. A single skill has only its own settings.
// Nothing is saved until Save.
import {
  formOf,
  inputOf,
  type LevelForm,
  type LevelsHooks,
  neededWords,
  newLevel,
  type Problem,
  type SetForm,
} from "@composable-os/pack-levels/client";
import { t } from "@composable-os/pack-levels/messages";
import { ChevronRightIcon, PlusIcon } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { LevelMark, type Said, SaidNote } from "../levels-parts/parts.tsx";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { ItemButton, ItemContent, ItemTitle } from "../ui-item/item.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { SettingSentence } from "../ui-setting-sentence/setting-sentence.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";
import { LevelPanel } from "./level-panel.tsx";
import { SkillSettings } from "./skill-row.tsx";
import { type ClassType, TypeChips } from "./type-chips.tsx";

export function LevelsEditor({
  levels,
  start,
  classTypes,
  oneToOnes,
  back,
  onSaved,
  onOpenList,
}: {
  levels: Pick<LevelsHooks, "useSave">;
  start: SetForm;
  classTypes: readonly ClassType[] | null;
  oneToOnes: readonly ClassType[];
  back: ReactNode;
  /** Something was saved: the list behind this is out of date. */
  onSaved: () => void;
  onOpenList?: ((id: string) => void) | undefined;
}) {
  const save = levels.useSave();
  const [form, setForm] = useState(start);
  const [openKey, setOpenKey] = useState(start.levels[0]?.key ?? "");
  const [problem, setProblem] = useState<Problem | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const [said, setSaid] = useState<Said | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const stylePick = useId();
  const lone = form.kind === "skill";
  const at = Math.max(
    0,
    form.levels.findIndex((level) => level.key === openKey),
  );
  const open = form.levels[at];

  // What was put wrong is shown: its level opened, or the name in hand.
  useEffect(() => {
    if (problem?.level) setOpenKey(problem.level);
    else if (problem?.field === "name") nameInput.current?.focus();
  }, [problem]);

  const change = (what: Partial<SetForm>) => {
    setForm((now) => ({ ...now, ...what }));
    setSaid(null);
    setProblem(null);
    setRefused(null);
  };
  const setLevel = (key: string, what: Partial<LevelForm>) =>
    change({ levels: form.levels.map((l) => (l.key === key ? { ...l, ...what } : l)) });
  const openLevel = (key: string) => {
    setOpenKey(key);
    // On a phone the level's settings are under the list.
    if (window.matchMedia?.("(max-width: 1023px)").matches) {
      panel.current?.scrollIntoView({ block: "start" });
    }
  };
  const addLevel = () => {
    const last = form.levels.at(-1);
    const level = newLevel(
      t("levels.newLevel", { n: form.levels.length + 1 }),
      last?.color ?? "#ffffff",
    );
    change({ levels: [...form.levels, level] });
    setOpenKey(level.key);
  };
  const moveLevel = (by: 1 | -1) => {
    const next = [...form.levels];
    const [moved] = next.splice(at, 1);
    if (!moved) return;
    next.splice(at + by, 0, moved);
    change({ levels: next });
  };
  const removeLevel = (level: LevelForm) => {
    const before = form;
    const next = form.levels.filter((l) => l.key !== level.key);
    change({
      levels: next,
      ...(level.id ? { removedLevels: [...form.removedLevels, level.id] } : {}),
    });
    setOpenKey(next[Math.min(at, next.length - 1)]?.key ?? "");
    setSaid({
      words: t("levels.removed", { name: level.name }),
      undo: async () => {
        change(before);
        setOpenKey(level.key);
      },
    });
  };

  const onSave = async () => {
    setSaid(null);
    setRefused(null);
    const ready = inputOf(form);
    if ("problem" in ready) {
      setProblem(ready.problem);
      return;
    }
    setProblem(null);
    try {
      const answer = await save.mutateAsync(ready.input);
      if (answer.result === "same_name") {
        setRefused(t("levels.sameName", { name: answer.name }));
      } else if (answer.result === "in_use") {
        setRefused(t("levels.inUse", { n: answer.people, level: answer.level }));
      } else if (answer.result === "needed") {
        setRefused(neededWords(answer));
      } else if (answer.result !== "saved") {
        setRefused(t(answer.result === "not_found" ? "levels.gone" : "levels.failed"));
      } else {
        const { set } = answer;
        const now = formOf(set);
        const place = form.levels.findIndex((level) => level.key === openKey);
        setForm(now);
        setOpenKey(now.levels[Math.max(place, 0)]?.key ?? "");
        onSaved();
        setSaid({
          words: onOpenList
            ? t(lone ? "levels.savedSkill" : "levels.saved")
            : t("levels.savedOnly"),
          next: onOpenList
            ? { label: t("levels.openList"), go: () => onOpenList(set.id) }
            : undefined,
        });
      }
    } catch {
      setRefused(t("levels.failed"));
    }
  };

  const nameWrong = problem?.field === "name" ? problem.message : null;
  return (
    <div className="flex flex-col">
      <PageHeader
        title={form.name.trim() || t(lone ? "levels.newSkill" : "levels.new")}
        back={back}
        actions={
          <Button size="touch" disabled={save.isPending} onClick={() => void onSave()}>
            {t("levels.save")}
          </Button>
        }
      />
      <div className="grid gap-4 p-4 sm:p-6">
        <SaidNote said={said} />
        {refused ? <FieldError>{refused}</FieldError> : null}
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
          <div className="grid gap-6">
            <Field>
              <FieldLabel>{t("levels.name")}</FieldLabel>
              <Input
                ref={nameInput}
                value={form.name}
                maxLength={80}
                placeholder={t(lone ? "levels.skillHint" : "levels.nameHint")}
                aria-required
                aria-invalid={nameWrong !== null}
                onChange={(e) => change({ name: e.target.value })}
              />
              {nameWrong ? <FieldError>{nameWrong}</FieldError> : null}
            </Field>
            {lone ? null : (
              <section aria-label={t("levels.inOrder")} className="grid gap-2">
                <h2 className="text-sm font-medium">{t("levels.inOrder")}</h2>
                <ol className="overflow-hidden rounded-lg border bg-card">
                  {form.levels.map((level) => (
                    <li key={level.key} className="border-t first:border-t-0">
                      <ItemButton
                        variant="default"
                        className="min-h-12 flex-nowrap rounded-none py-2.5"
                        aria-pressed={level.key === open?.key}
                        onClick={() => openLevel(level.key)}
                      >
                        <LevelMark level={level} look={form.style} />
                        <ItemContent className="min-w-0">
                          <ItemTitle>{level.name || t("levels.noName")}</ItemTitle>
                        </ItemContent>
                        <ChevronRightIcon
                          aria-hidden="true"
                          className="size-4 shrink-0 text-muted-foreground"
                        />
                      </ItemButton>
                    </li>
                  ))}
                </ol>
                {form.levels.length < 30 ? (
                  <Button variant="link" size="touch" className="w-fit px-0" onClick={addLevel}>
                    <PlusIcon aria-hidden="true" />
                    {t("levels.addLevel")}
                  </Button>
                ) : null}
              </section>
            )}
            {lone ? null : (
              <div className="grid gap-2">
                <h2 id={stylePick} className="text-sm font-medium">
                  {t("levels.drawnAs")}
                </h2>
                <ToggleGroup
                  type="single"
                  variant="outline"
                  size="touch"
                  aria-labelledby={stylePick}
                  value={form.style}
                  onValueChange={(style) => {
                    if (style === "belt" || style === "mark") change({ style });
                  }}
                >
                  <ToggleGroupItem value="belt">{t("levels.drawn.belt")}</ToggleGroupItem>
                  <ToggleGroupItem value="mark">{t("levels.drawn.mark")}</ToggleGroupItem>
                </ToggleGroup>
              </div>
            )}
            {classTypes && !lone ? (
              <TypeChips
                label={t("levels.forTypes")}
                types={classTypes}
                value={form.classTypes}
                onChange={(types) => change({ classTypes: types })}
              />
            ) : null}
            <SettingSentence
              control="switch"
              before={t(lone ? "levels.parentsSeeSkill" : "levels.parentsSee")}
              switchProps={{
                checked: form.parentsSee,
                onCheckedChange: (parentsSee: boolean) => change({ parentsSee }),
              }}
            />
            {lone ? null : (
              <>
                <SettingSentence
                  control="switch"
                  before={t("levels.inviteItself")}
                  switchProps={{
                    checked: form.inviteWhen === "itself",
                    onCheckedChange: (on: boolean) =>
                      change({ inviteWhen: on ? "itself" : "staff" }),
                  }}
                />
                <SettingSentence
                  control="switch"
                  before={t("levels.certificates")}
                  switchProps={{
                    checked: form.certificate,
                    onCheckedChange: (certificate: boolean) => change({ certificate }),
                  }}
                />
              </>
            )}
          </div>
          <div ref={panel} className="min-w-0 scroll-mt-4">
            {lone ? (
              <section
                aria-label={t("levels.oneSkill")}
                className="rounded-lg border bg-card p-4 sm:p-5"
              >
                <SkillSettings
                  skill={form.skill}
                  classTypes={classTypes}
                  oneToOnes={oneToOnes}
                  problem={problem}
                  onChange={(what) => change({ skill: { ...form.skill, ...what } })}
                />
              </section>
            ) : null}
            {!lone && open ? (
              <LevelPanel
                key={open.key}
                level={open}
                at={at}
                count={form.levels.length}
                look={form.style}
                classTypes={classTypes}
                oneToOnes={oneToOnes}
                problem={problem}
                onChange={(what) => setLevel(open.key, what)}
                onRemoveSkill={(skill) =>
                  change({
                    levels: form.levels.map((l) =>
                      l.key === open.key
                        ? { ...l, skills: l.skills.filter((s) => s.key !== skill.key) }
                        : l,
                    ),
                    ...(skill.id ? { removedSkills: [...form.removedSkills, skill.id] } : {}),
                  })
                }
                onMove={moveLevel}
                onRemove={() => removeLevel(open)}
              />
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
