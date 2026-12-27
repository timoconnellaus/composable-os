// Everyone at each level of a set, or who has a single skill, with no class needed (agreed
// mock-up: .kim/mockups/gym/levels-and-skills/mock.html, #move-someone-up). Someone new to the set
// is found by name and opened, and staff give them their first level there. A day's-work screen.
import { formatDay } from "@composable-os/client";
import type { LevelsHooks } from "@composable-os/pack-levels/client";
import { t } from "@composable-os/pack-levels/messages";
import { ChevronRightIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { LevelGroups } from "../levels-parts/groups.tsx";
import { type PersonHooks, PersonLevelsView } from "../levels-parts/person-view.tsx";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { ItemButton, ItemContent, ItemDescription, ItemTitle } from "../ui-item/item.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { DockPanel, SideDock } from "../ui-side-dock/side-dock.tsx";

type Hooks = PersonHooks & Pick<LevelsHooks, "useSets" | "usePeople" | "useFind">;
type Open = { kind: "person"; id: string; name: string } | { kind: "add" };

function FindPerson({
  levels,
  onPick,
}: {
  levels: Pick<LevelsHooks, "useFind">;
  onPick: (person: { id: string; name: string }) => void;
}) {
  const [typed, setTyped] = useState("");
  const found = levels.useFind(typed);
  const people = typed.trim().length > 1 ? found.data?.people : undefined;
  return (
    <div className="grid gap-4">
      <Field>
        <FieldLabel>{t("levels.findPerson")}</FieldLabel>
        <Input
          type="search"
          autoComplete="off"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
        />
      </Field>
      <div role="status">
        {people && !people.length ? <p className="text-sm">{t("levels.findNone")}</p> : null}
      </div>
      {people?.length ? (
        <ul className="overflow-hidden rounded-lg border">
          {people.map((person) => (
            <li key={person.id} className="border-t first:border-t-0">
              <ItemButton variant="default" className="rounded-none" onClick={() => onPick(person)}>
                <ItemContent>
                  <ItemTitle>{person.name || t("levels.noName")}</ItemTitle>
                  {person.email ? <ItemDescription>{person.email}</ItemDescription> : null}
                </ItemContent>
              </ItemButton>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

const skillLine = (row: { doneOn: string; runsOut: string | null; counts: boolean }) => {
  if (!row.counts && row.runsOut) return t("levels.ranOut", { day: formatDay(row.runsOut) });
  return row.runsOut
    ? t("levels.doneUntil", { day: formatDay(row.doneOn), until: formatDay(row.runsOut) })
    : t("levels.doneOn", { day: formatDay(row.doneOn) });
};

export function LevelsPeople({ levels, recordId }: { levels: Hooks; recordId?: string }) {
  const sets = levels.useSets();
  const [picked, setPicked] = useState<string | null>(recordId ?? null);
  const [open, setOpen] = useState<Open | null>(null);
  const every = sets.data?.sets ?? [];
  const set = every.find((s) => s.id === picked) ?? every[0];
  const asked = levels.usePeople(set?.id ?? null);
  if (sets.isPending)
    return <PageSkeleton shape="list" label={t("levels.levels")} className="p-4 sm:p-6" />;
  if (sets.error || !sets.data) return <FieldError>{t("levels.notLoaded")}</FieldError>;
  const { groups = [], skill = [] } = asked.data ?? {};
  const none = asked.data && !groups.length && !skill.length;
  const openPerson = (id: string) => {
    const name =
      [...groups.flatMap((group) => group.people), ...skill].find((row) => row.person.id === id)
        ?.person.name ?? "";
    setOpen({ kind: "person", id, name });
  };
  return (
    <SideDock scrolls>
      <PageHeader
        title={t("levels.levels")}
        actions={
          set ? (
            <Button onClick={() => setOpen({ kind: "add" })}>
              <PlusIcon aria-hidden="true" />
              {t("levels.addPerson")}
            </Button>
          ) : undefined
        }
        toolbar={
          every.length > 1 && set ? (
            <Select
              value={set.id}
              onValueChange={(id) => {
                setPicked(id);
                setOpen(null);
              }}
            >
              <SelectTrigger size="touch" aria-label={t("levels.whichSet")} className="min-w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {every.map((one) => (
                  <SelectItem key={one.id} value={one.id}>
                    {one.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : undefined
        }
      />
      <div className="grid gap-4 p-4 sm:p-6">
        {set ? null : (
          <EmptyState title={t("levels.noneSetUp")} description={t("levels.noSetsHow")} />
        )}
        {set && asked.isPending ? <PageSkeleton shape="list" label={t("levels.levels")} /> : null}
        {asked.error ? <FieldError>{t("levels.notLoaded")}</FieldError> : null}
        {none ? (
          <EmptyState title={t(set?.kind === "skill" ? "levels.nobodySkill" : "levels.nobody")} />
        ) : null}
        {set ? <LevelGroups groups={groups} look={set.style} onOpen={openPerson} /> : null}
        {skill.length ? (
          <ul className="overflow-hidden rounded-lg border bg-card" aria-label={set?.name}>
            {skill.map((row) => (
              <li key={row.person.id} className="border-t first:border-t-0">
                <ItemButton
                  variant="default"
                  className="min-h-14 flex-nowrap rounded-none"
                  onClick={() => openPerson(row.person.id)}
                >
                  <ItemContent className="min-w-0">
                    <ItemTitle>{row.person.name || t("levels.noName")}</ItemTitle>
                    <ItemDescription>{skillLine(row)}</ItemDescription>
                  </ItemContent>
                  <ChevronRightIcon
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted-foreground"
                  />
                </ItemButton>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {open && set ? (
        <DockPanel
          key={open.kind === "add" ? "add" : open.id}
          title={open.kind === "add" ? t("levels.addPerson") : open.name || t("levels.noName")}
          size="wide"
          onClose={() => {
            setOpen(null);
            void asked.refetch?.();
          }}
        >
          {open.kind === "add" ? (
            <FindPerson
              levels={levels}
              onPick={(person) => setOpen({ kind: "person", id: person.id, name: person.name })}
            />
          ) : (
            <PersonLevelsView levels={levels} personId={open.id} setId={set.id} />
          )}
        </DockPanel>
      ) : null}
    </SideDock>
  );
}
