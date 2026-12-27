// A class's people by level (agreed mock-up: .kim/mockups/gym/levels-and-skills/mock.html,
// #move-someone-up), beside the class's own list: who is at which level, what each has towards the
// next and who is ready. A person opens beside it, or over it on a phone. A day's-work screen.
import { formatDayTime, type ScreenLinks } from "@composable-os/client";
import type { LevelsHooks } from "@composable-os/pack-levels/client";
import { t } from "@composable-os/pack-levels/messages";
import { useState } from "react";
import { LevelGroups } from "../levels-parts/groups.tsx";
import { type PersonHooks, PersonLevelsView } from "../levels-parts/person-view.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { DockPanel, SideDock } from "../ui-side-dock/side-dock.tsx";

export function ClassLevels({
  levels,
  classId,
}: {
  levels: PersonHooks & Pick<LevelsHooks, "useClassLevels">;
  classId: string;
  links?: ScreenLinks;
}) {
  const asked = levels.useClassLevels(classId);
  const [open, setOpen] = useState<{ personId: string; setId: string } | null>(null);
  if (asked.isPending)
    return <PageSkeleton shape="list" label={t("levels.levels")} className="p-4 sm:p-6" />;
  if (asked.error || !asked.data) return <FieldError>{t("levels.notLoaded")}</FieldError>;
  const { class: klass, sets } = asked.data;
  const chosen = sets
    .flatMap((set) => set.groups.flatMap((group) => group.people))
    .find((row) => row.person.id === open?.personId);
  const when = formatDayTime(klass.startsAt, {
    zone: klass.timeZone,
    weekday: "short",
    year: false,
  });
  return (
    <SideDock scrolls>
      <PageHeader
        title={klass.title}
        description={[when, t("levels.booked", { n: klass.booked })].filter(Boolean).join(" · ")}
      />
      <div className="grid gap-8 p-4 sm:p-6">
        {klass.booked ? null : <EmptyState title={t("levels.nobodyInClass")} />}
        {klass.booked && !sets.length ? (
          <EmptyState title={t("levels.noSets")} description={t("levels.noSetsHow")} />
        ) : null}
        {klass.booked
          ? sets.map((set) => (
              <section key={set.id} aria-label={set.name} className="grid gap-4">
                {sets.length > 1 ? <h2 className="text-base font-semibold">{set.name}</h2> : null}
                <LevelGroups
                  groups={set.groups}
                  look={set.style}
                  onOpen={(personId) => setOpen({ personId, setId: set.id })}
                />
              </section>
            ))
          : null}
      </div>
      {open ? (
        <DockPanel
          key={`${open.personId}/${open.setId}`}
          title={chosen?.person.name || t("levels.noName")}
          size="wide"
          onClose={() => {
            setOpen(null);
            void asked.refetch?.();
          }}
        >
          <PersonLevelsView levels={levels} personId={open.personId} setId={open.setId} />
        </DockPanel>
      ) : null}
    </SideDock>
  );
}
