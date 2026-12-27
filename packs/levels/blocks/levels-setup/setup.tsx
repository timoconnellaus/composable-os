// Class settings, Levels and skills (agreed mock-up:
// .kim/mockups/gym/levels-and-skills/mock.html, #set-up-levels): every set there is, a new one
// started from belts, swim levels, beginner to advanced or one skill, and one opened to change. A
// set-up page.
import type { ScreenLinks } from "@composable-os/client";
import {
  formFrom,
  formOf,
  type LevelsHooks,
  neededWords,
  type OneSet,
  TEMPLATES,
  type Template,
} from "@composable-os/pack-levels/client";
import { t } from "@composable-os/pack-levels/messages";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { LevelMark, type Said, SaidNote } from "../levels-parts/parts.tsx";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { ItemButton, ItemContent, ItemDescription, ItemTitle } from "../ui-item/item.tsx";
import { PageBack, PageBackMark, PageHeader } from "../ui-page-layout/page-layout.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { LevelsEditor } from "./editor.tsx";

type Hooks = Pick<LevelsHooks, "useSets" | "useSave" | "useRemove" | "usePutBack">;

/** The four ways to start, each with its levels drawn. */
function StartFrom({ onPick }: { onPick: (template: Template) => void }) {
  return (
    <section aria-label={t("levels.startFrom")} className="grid gap-3">
      <h2 className="text-sm font-medium">{t("levels.startFrom")}</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {TEMPLATES.map((template) => (
          <ItemButton
            key={template.key}
            className="flex-col items-start gap-3 bg-card p-4"
            onClick={() => onPick(template)}
          >
            <span className="text-base font-semibold">{t(`levels.from.${template.key}`)}</span>
            {template.levels.length ? (
              <span className="grid gap-1.5">
                {template.levels.map((level) => (
                  <span key={level.name} className="flex items-center gap-2 text-sm">
                    <LevelMark level={level} look={template.style} />
                    {level.name}
                  </span>
                ))}
              </span>
            ) : (
              <span className="text-sm text-muted-foreground">{t("levels.from.skillLine")}</span>
            )}
          </ItemButton>
        ))}
      </div>
    </section>
  );
}

const lineOf = (set: OneSet) => {
  if (set.kind === "skill") return t("levels.oneSkill");
  return set.levels.length === 1
    ? t("levels.countOne")
    : t("levels.countLevels", { n: set.levels.length });
};

export function LevelsSetup({
  levels,
  recordId,
  links,
}: {
  levels: Hooks;
  recordId?: string;
  links?: ScreenLinks;
}) {
  const asked = levels.useSets();
  const takeOut = levels.useRemove();
  const putBack = levels.usePutBack();
  // The one open: a record of the list, a new one from a template, or none (the list).
  const [open, setOpen] = useState<string | null>(recordId ?? null);
  const [starting, setStarting] = useState<Template | "choose" | null>(null);
  const [said, setSaid] = useState<Said | null>(null);
  const [failed, setFailed] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  if (asked.isPending)
    return <PageSkeleton shape="list" label={t("levels.levels")} className="p-4 sm:p-6" />;
  if (asked.error || !asked.data) return <FieldError>{t("levels.notLoaded")}</FieldError>;
  const { sets, classTypes, oneToOnes } = asked.data;

  const toList = () => {
    setOpen(null);
    setStarting(null);
    setSaid(null);
  };
  const back = (
    <PageBack asChild>
      <Button
        variant="link"
        className="h-auto justify-start p-0 font-normal has-[>svg]:px-0"
        onClick={toList}
      >
        <PageBackMark />
        {t("levels.title")}
      </Button>
    </PageBack>
  );
  const editing = {
    levels,
    classTypes,
    oneToOnes,
    back,
    onSaved: () => void asked.refetch?.(),
    onOpenList: links ? (id: string) => links.go(links.screen("people", id)) : undefined,
  };
  if (starting && starting !== "choose") {
    return <LevelsEditor key={starting.key} start={formFrom(starting)} {...editing} />;
  }
  if (open) {
    const set = sets.find((one) => one.id === open);
    if (set) return <LevelsEditor key={open} start={formOf(set)} {...editing} />;
  }

  const onRemove = async (set: OneSet) => {
    setFailed(false);
    setRefused(null);
    try {
      const answer = await takeOut.mutateAsync({ id: set.id });
      if (answer.result === "needed") {
        setSaid(null);
        setRefused(neededWords(answer));
        return;
      }
      setSaid({
        words: t("levels.removed", { name: set.name }),
        undo: async () => {
          try {
            await putBack.mutateAsync({ id: set.id });
            setSaid({ words: t("levels.undone") });
          } catch {
            setFailed(true);
          }
          await asked.refetch?.();
        },
      });
    } catch {
      setSaid(null);
      setFailed(true);
    }
    await asked.refetch?.();
  };

  const choosing = starting === "choose" || !sets.length;
  return (
    <div className="flex flex-col">
      <PageHeader
        title={choosing && sets.length ? t("levels.new") : t("levels.title")}
        back={choosing && sets.length ? back : undefined}
        actions={
          choosing ? undefined : (
            <Button size="touch" onClick={() => setStarting("choose")}>
              <PlusIcon aria-hidden="true" />
              {t("levels.new")}
            </Button>
          )
        }
      />
      <div className="grid gap-4 p-4 sm:p-6">
        <SaidNote said={said} busy={putBack.isPending} />
        {failed ? <FieldError>{t("levels.failed")}</FieldError> : null}
        {refused ? <FieldError>{refused}</FieldError> : null}
        {open && !choosing ? <EmptyState title={t("levels.gone")} /> : null}
        {choosing ? <StartFrom onPick={setStarting} /> : null}
        {choosing ? null : (
          <ul className="overflow-hidden rounded-lg border bg-card" aria-label={t("levels.title")}>
            {sets.map((set) => (
              <li key={set.id} className="flex items-center gap-1 border-t pr-2 first:border-t-0">
                <ItemButton
                  variant="default"
                  className="min-h-14 min-w-0 flex-1 rounded-none"
                  onClick={() => {
                    setSaid(null);
                    setOpen(set.id);
                  }}
                >
                  <ItemContent className="min-w-0">
                    <ItemTitle>{set.name}</ItemTitle>
                    <ItemDescription>{lineOf(set)}</ItemDescription>
                  </ItemContent>
                  <span className="flex flex-wrap gap-1.5">
                    {set.levels.map((level) => (
                      <LevelMark key={level.id} level={level} look={set.style} />
                    ))}
                  </span>
                </ItemButton>
                <Button
                  variant="ghost"
                  size="icon-touch"
                  disabled={takeOut.isPending}
                  aria-label={`${t("levels.removeSet")} ${set.name}`}
                  onClick={() => void onRemove(set)}
                >
                  <Trash2Icon aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
