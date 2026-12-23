import { t } from "@composable-os/pack-programs/messages";
import { OutlineGroup } from "@composable-os/ui/components/outline";
import { PageHeader } from "@composable-os/ui/components/page-layout";
import type { ComponentProps } from "react";
import { BodyDesktopGap16 } from "../../../../packs/programs/blocks/programs-parts/body-desktop-gap-16";
import { ProgramLine } from "../../../../packs/programs/blocks/programs-parts/program-line";

export interface MemberProfilesViewProgramLine {
  id: string;
  summary: string;
  state: string;
  title: string;
  types: string;
  who: string;
}

export interface MemberProfilesViewProps {
  programLines: MemberProfilesViewProgramLine[];
  programLines2: MemberProfilesViewProgramLine[];
}

export function MemberProfilesView({ programLines, programLines2 }: MemberProfilesViewProps) {
  return (
    <div className="flex flex-col items-start">
      <PageHeader className="self-stretch" title={t("gym.programs.memberProfiles")} count={false} />
      <BodyDesktopGap16
        className="self-stretch"
        content={
          <>
            <OutlineGroup
              className="self-stretch"
              hasNote={false}
              label={t("gym.programs.toFollowUp")}
              rows={programLines.map((programLine) => (
                <ProgramLine
                  key={programLine.id}
                  className="self-stretch"
                  tone="strong"
                  length={programLine.summary}
                  state={programLine.state}
                  title={programLine.title}
                  types={programLine.types}
                  who={programLine.who}
                />
              ))}
            />
            <OutlineGroup
              className="self-stretch"
              hasNote={false}
              label={t("gym.programs.onTrack")}
              rows={programLines2.map((programLine) => (
                <ProgramLine
                  key={programLine.id}
                  className="self-stretch"
                  tone="plain"
                  length={programLine.summary}
                  state={programLine.state}
                  title={programLine.title}
                  types={programLine.types}
                  who={programLine.who}
                />
              ))}
            />
          </>
        }
      />
    </div>
  );
}
