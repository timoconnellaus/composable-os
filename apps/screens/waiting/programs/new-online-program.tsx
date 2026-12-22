// A new online program (design/apps/gym.figcraft#334815 "New program, online", #341153 its
// phone; stage 93 decision 36): its name, where it starts from, sessions a week, where it is done,
// how the starting level is set, its weeks and phases, and how it is sold. Waits for online
// programs and selling them as a course (stage 93, decisions 36 and 37): today an online
// program's set-up is a row in the builder. Drawn from the parts the one-person page uses
// (packs/programs/blocks/programs-builder/new-program.tsx), as that page draws them.
import { t } from "@composable-os/pack-programs/messages";
import { Input } from "@composable-os/ui/components/input";
import { PageBack, PageBackMark, PageHeader } from "@composable-os/ui/components/page-layout";
import {
  Select,
  SelectContent,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { ToggleGroup, ToggleGroupItem } from "@composable-os/ui/components/toggle-group";
import { useIsMobile } from "@composable-os/ui/hooks/use-mobile";
import type { ComponentProps, ReactNode } from "react";
import { FormFooter } from "../../../../packs/programs/blocks/programs-parts/form-footer.tsx";
import { FormRow } from "../../../../packs/programs/blocks/programs-parts/form-row.tsx";
import { OptionTiles } from "../../../../packs/programs/blocks/programs-parts/option-tiles.tsx";
import { PhaseKey } from "../../../../packs/programs/blocks/programs-parts/phase-key.tsx";
import { PhaseMark } from "../../../../packs/programs/blocks/programs-parts/phase-mark.tsx";
import { PhaseSpan } from "../../../../packs/programs/blocks/programs-parts/phase-span.tsx";
import { PhaseStrip } from "../../../../packs/programs/blocks/programs-parts/phase-strip.tsx";
import { PhaseWeek } from "../../../../packs/programs/blocks/programs-parts/phase-week.tsx";
import { StartFromTile } from "../../../../packs/programs/blocks/programs-parts/start-from-tile.tsx";
import { WeeksStepper } from "../../../../packs/programs/blocks/programs-parts/weeks-stepper.tsx";

type Phase = NonNullable<ComponentProps<typeof PhaseWeek>["phase"]>;

/** A phase on the week strip: its name, its colour and the weeks in it. */
export interface NewOnlineProgramPhase {
  id: string;
  name: string;
  phase: Phase;
  weeks: number[];
}

export interface NewOnlineProgramViewProps {
  name: string;
  startFrom: "library" | "blank";
  sessionsAWeek: number;
  where: "gym" | "home";
  startingLevel: "pick" | "test" | "first";
  phases: NewOnlineProgramPhase[];
  /** The course it is sold as, by its place in the Courses pack. */
  soldAs: string;
  backHref?: ComponentProps<typeof PageBack>["href"];
  cancelPress?: ComponentProps<typeof FormFooter>["cancelPress"];
  createPress?: ComponentProps<typeof FormFooter>["createPress"];
  soldAsOptions?: ReactNode;
}

const TOGGLE = "h-9 min-w-9 phone:h-11 phone:min-w-11";

export function NewOnlineProgramView({
  name,
  startFrom,
  sessionsAWeek,
  where,
  startingLevel,
  phases,
  soldAs,
  backHref,
  cancelPress,
  createPress,
  soldAsOptions,
}: NewOnlineProgramViewProps) {
  const phone = useIsMobile();
  const weeks = phases.reduce((n, p) => n + p.weeks.length, 0);
  const range = (p: NewOnlineProgramPhase) =>
    p.weeks.length > 1 ? `${p.weeks[0]}–${p.weeks.at(-1)}` : String(p.weeks[0] ?? "");
  const tile = (selected: boolean, title: string, detail?: string) => (
    <StartFromTile
      className="min-w-0 desk:flex-1 phone:self-stretch"
      state={selected ? "selected" : "rest"}
      title={title}
      hasDetail={Boolean(detail)}
      {...(detail ? { detail } : {})}
    />
  );
  return (
    <div className="flex flex-col items-start">
      <PageHeader
        className="self-stretch"
        title={t("gym.programs.newOnlineProgram")}
        count={false}
        back={
          <PageBack href={backHref}>
            <PageBackMark />
            {t("gym.programs.programs")}
          </PageBack>
        }
      />
      <div className="flex flex-col items-start self-stretch desk:px-8 pt-4 pb-8 phone:px-4">
        <div className="flex flex-col items-start self-stretch max-w-190">
          <FormRow
            className="self-stretch"
            label={t("gym.programs.name")}
            control={
              <Input
                className="h-9 w-95 phone:h-11 phone:w-auto phone:self-stretch"
                aria-label={t("gym.programs.name")}
                defaultValue={name}
              />
            }
          />
          <FormRow
            className="self-stretch"
            label={t("gym.programs.startFrom")}
            control={
              <OptionTiles
                className="self-stretch"
                tiles={
                  <>
                    {tile(
                      startFrom === "library",
                      t("gym.programs.programLibrary"),
                      t("gym.programs.savedOnesAClassOrAPersons"),
                    )}
                    {tile(
                      startFrom === "blank",
                      t("gym.programs.blank"),
                      t("gym.programs.weeksAndSessionsOnly"),
                    )}
                  </>
                }
              />
            }
          />
          <FormRow
            className="self-stretch"
            label={t("gym.programs.sessionsAWeek")}
            control={
              <ToggleGroup
                type="single"
                variant="outline"
                spacing={1}
                value={String(sessionsAWeek)}
              >
                {[2, 3, 4, 5].map((n) => (
                  <ToggleGroupItem key={n} className={TOGGLE} value={String(n)}>
                    {n}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            }
          />
          <FormRow
            className="self-stretch"
            label={t("gym.programs.where")}
            control={
              <ToggleGroup type="single" variant="outline" spacing={1} value={where}>
                <ToggleGroupItem className={TOGGLE} value="gym">
                  {t("gym.programs.atAGym")}
                </ToggleGroupItem>
                <ToggleGroupItem className={TOGGLE} value="home">
                  {t("gym.programs.atHome")}
                </ToggleGroupItem>
              </ToggleGroup>
            }
          />
          <FormRow
            className="self-stretch"
            label={t("gym.programs.startingLevel")}
            control={
              <OptionTiles
                className="self-stretch"
                tiles={
                  <>
                    {tile(
                      startingLevel === "pick",
                      t("gym.programs.eachPersonPicks"),
                      t("gym.programs.fromEachLevelsVideoAndStandard"),
                    )}
                    {tile(
                      startingLevel === "test",
                      t("gym.programs.aTestOnDay1"),
                      t("gym.programs.theirResultSetsTheLevel"),
                    )}
                    {tile(startingLevel === "first", t("gym.programs.everyoneAtLevel1"))}
                  </>
                }
              />
            }
          />
          <FormRow
            className="self-stretch"
            label={t("gym.programs.weeksAndPhases")}
            control={
              <>
                <WeeksStepper
                  value={String(weeks)}
                  fewerPress={{ "aria-label": t("gym.programs.oneWeekFewer") }}
                  morePress={{ "aria-label": t("gym.programs.oneWeekMore") }}
                />
                <div className="max-w-full overflow-x-auto phone:self-stretch">
                  <PhaseStrip
                    phases={phases.map((p, n) => (
                      <PhaseSpan
                        key={p.id}
                        hasLabel={!phone}
                        name={p.name}
                        hasRange={p.weeks.length > 1}
                        range={range(p)}
                        hasBoundary={n < phases.length - 1}
                        weeks={p.weeks.map((week) => (
                          <PhaseWeek
                            key={week}
                            className={phone ? "w-12 shrink-0" : "w-15"}
                            phase={p.phase}
                            size={phone ? "touch" : "default"}
                            week={String(week)}
                          />
                        ))}
                      />
                    ))}
                    key2={phases.map((p) => (
                      <PhaseKey
                        key={p.id}
                        mark={<PhaseMark phase={p.phase} />}
                        name={p.name}
                        range={range(p)}
                      />
                    ))}
                  />
                </div>
              </>
            }
          />
          <FormRow
            className="self-stretch"
            label={t("gym.programs.soldAs")}
            control={
              <Select defaultValue={soldAs}>
                <SelectTrigger
                  className="h-9 w-95 phone:h-11 phone:w-auto phone:self-stretch"
                  aria-label={t("gym.programs.soldAs")}
                >
                  <SelectValue>{soldAs}</SelectValue>
                </SelectTrigger>
                <SelectContent>{soldAsOptions}</SelectContent>
              </Select>
            }
          />
          <FormFooter
            className="self-stretch"
            create={t("gym.programs.createAndOpenSession1")}
            {...(cancelPress ? { cancelPress } : {})}
            {...(createPress ? { createPress } : {})}
          />
        </div>
      </div>
    </div>
  );
}
