import { PageBack, PageBackMark, PageHeader } from "@composable-os/ui/components/page-layout";
import { WorkRow } from "@composable-os/ui/components/queue";
import type { ComponentProps } from "react";
import { BodyPhoneGap16 } from "../../../../packs/programs/blocks/programs-parts/body-phone-gap-16";

export interface CoachPhotoItemViewWorkRow {
  id: string;
  title: string;
  divider: boolean;
}

export interface CoachPhotoItemViewProps {
  sessionName: string;
  summary: string;
  title: string;
  workRows: CoachPhotoItemViewWorkRow[];
  pageHeaderHref?: ComponentProps<typeof PageBack>["href"];
}

export function CoachPhotoItemView({
  sessionName,
  summary,
  title,
  workRows,
  pageHeaderHref,
}: CoachPhotoItemViewProps) {
  return (
    <div className="flex flex-col items-start">
      <PageHeader
        className="self-stretch"
        title={title}
        description={summary}
        count={false}
        back={
          <PageBack href={pageHeaderHref}>
            <PageBackMark />
            {sessionName}
          </PageBack>
        }
      />
      <BodyPhoneGap16
        className="self-stretch"
        content={workRows.map((workRow) => (
          <WorkRow
            key={workRow.id}
            className="self-stretch"
            state="default"
            divider={workRow.divider}
            hasAction={false}
            hasAttention={false}
            hasFact1={false}
            hasFact2={false}
            hasFact3={false}
            hasLine={false}
            hasName={false}
            strongFact2={false}
            title={workRow.title}
          />
        ))}
      />
    </div>
  );
}
