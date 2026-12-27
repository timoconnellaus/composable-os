// A person's levels in My account (agreed mock-up: .kim/mockups/gym/levels-and-skills/mock.html,
// #a-childs-level): the level they are at, what is left for the next, and a parent's children under
// their names. A single skill is one line. Read only: staff tick and move.
import {
  type InSet,
  type LevelsHooks,
  skillWords,
  timeWords,
  underLevel,
} from "@composable-os/pack-levels/client";
import { t } from "@composable-os/pack-levels/messages";
import { CheckIcon } from "lucide-react";
import { Along, LevelMark } from "../levels-parts/parts.tsx";
import { Badge } from "../ui-badge/badge.tsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui-card/card.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";

function MySet({ set }: { set: InSet }) {
  const { level, next, skill } = set;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          {level ? <LevelMark level={level} look={set.style} /> : null}
          {level?.name ?? set.set}
        </CardTitle>
        <CardDescription>{skill ? skillWords(skill) : underLevel(set)}</CardDescription>
      </CardHeader>
      {next ? (
        <CardContent className="grid gap-4">
          <h4 className="flex items-center gap-2 text-sm font-medium">
            {t("levels.for", { level: next.name })}
            {next.ready ? <Badge>{t("levels.ready")}</Badge> : null}
          </h4>
          {next.classes ? (
            <Along
              label={t("levels.classes")}
              words={t("levels.classesOf", next.classes)}
              value={next.classes.attended}
              max={next.classes.needed}
            />
          ) : null}
          {next.time ? (
            <p className="flex justify-between gap-3 text-sm">
              <span className="font-medium">{t("levels.time")}</span>
              <span>{timeWords(next.time)}</span>
            </p>
          ) : null}
          {next.skills.length ? (
            <ul className="grid">
              {next.skills.map((one) => (
                <li
                  key={one.id}
                  className="flex min-h-11 items-center justify-between gap-3 border-t py-2 text-sm first:border-t-0"
                >
                  {one.video ? (
                    <a
                      href={one.video}
                      target="_blank"
                      rel="noreferrer"
                      className="py-3 underline underline-offset-4"
                      aria-label={t("levels.videoOf", { skill: one.name })}
                    >
                      {one.name}
                    </a>
                  ) : (
                    <span>{one.name}</span>
                  )}
                  <span className="flex shrink-0 items-center gap-1 text-muted-foreground">
                    {one.done ? <CheckIcon aria-hidden="true" className="size-4" /> : null}
                    {t(one.done ? "levels.done" : "levels.notYet")}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </CardContent>
      ) : null}
    </Card>
  );
}

export function MyLevels({ levels }: { levels: Pick<LevelsHooks, "useMine"> }) {
  const { data, isPending, error } = levels.useMine();
  if (isPending) return <PageSkeleton inPage shape="record" label={t("levels.mineTitle")} />;
  if (error || !data) return <FieldError>{t("levels.mineNotLoaded")}</FieldError>;
  if (!data.people.length) return <p>{t("levels.mineEmpty")}</p>;
  return (
    <div className="grid gap-6">
      {data.people.map((person) => (
        <section key={person.personId} aria-label={person.name} className="grid gap-3">
          {person.self && data.people.length === 1 ? null : (
            <h3 className="text-base font-semibold">{person.name}</h3>
          )}
          {person.sets.map((set) => (
            <MySet key={set.setId} set={set} />
          ))}
        </section>
      ))}
    </div>
  );
}
