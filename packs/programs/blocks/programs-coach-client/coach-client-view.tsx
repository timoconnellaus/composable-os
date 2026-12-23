import { t } from "@composable-os/pack-programs/messages";
import type { ComponentProps } from "react";
import { BodyDesktopGap16 } from "../programs-parts/body-desktop-gap-16.tsx";
import { BodyPhoneGap16 } from "../programs-parts/body-phone-gap-16.tsx";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { PageBack, PageBackMark, PageHeader } from "../ui-page-layout/page-layout.tsx";
import { QueueGroup, WorkRow } from "../ui-queue/queue.tsx";

export interface CoachClientViewWorkRow {
  id: string;
  fact1: string;
  fact2: string;
  line: string;
  title: string;
  divider: boolean;
}

export interface CoachClientViewProps {
  noProgram?: boolean;
  assignAProgramPress?: Partial<ComponentProps<typeof Button>>;
  summary: string;
  clientName: string;
  label: string;
  workRows: CoachClientViewWorkRow[];
  count: number;
  workRows2: CoachClientViewWorkRow[];
  count2: number;
  workRows3: CoachClientViewWorkRow[];
  count3: number;
  membershipName: string;
  pageHeaderHref?: ComponentProps<typeof PageBack>["href"];
}

export function CoachClientView({
  noProgram = false,
  assignAProgramPress,
  summary,
  clientName,
  label,
  workRows,
  count,
  workRows2,
  count2,
  workRows3,
  count3,
  membershipName,
  pageHeaderHref,
}: CoachClientViewProps) {
  return (
    <div className="flex flex-col items-start">
      <>
        {!noProgram && (
          <PageHeader
            className="self-stretch max-md:hidden"
            title={clientName}
            description={summary}
            count={false}
            back={
              <PageBack href={pageHeaderHref}>
                <PageBackMark />
                {t("gym.people.title")}
              </PageBack>
            }
            actions={
              <Button className="h-9" variant="outline" size="default" {...assignAProgramPress}>
                {t("gym.training.assignAProgram")}
              </Button>
            }
          />
        )}
        <PageHeader
          className="self-stretch md:hidden"
          title={clientName}
          description={summary}
          count={false}
          back={
            <PageBack href={pageHeaderHref}>
              <PageBackMark />
              {t("gym.people.title")}
            </PageBack>
          }
        />
        {noProgram && (
          <PageHeader
            className="self-stretch max-md:hidden"
            title={clientName}
            description={membershipName}
            count={false}
            back={
              <PageBack href={pageHeaderHref}>
                <PageBackMark />
                {t("gym.people.title")}
              </PageBack>
            }
            actions={
              <Button className="h-9" variant="default" size="default" {...assignAProgramPress}>
                {t("gym.training.assignAProgram")}
              </Button>
            }
          />
        )}
      </>
      <>
        {!noProgram && (
          <BodyDesktopGap16
            className="self-stretch max-md:hidden"
            content={
              <>
                <QueueGroup
                  className="self-stretch"
                  tone="plain"
                  hasNote={false}
                  label={label}
                  rows={workRows.map((workRow) => (
                    <WorkRow
                      key={workRow.id}
                      className="self-stretch"
                      state="default"
                      divider={workRow.divider}
                      fact1={workRow.fact1}
                      fact2={workRow.fact2}
                      hasAction={false}
                      hasAttention={false}
                      hasFact1
                      hasFact2
                      hasFact3={false}
                      hasLine
                      hasName={false}
                      line={workRow.line}
                      strongFact2={false}
                      title={workRow.title}
                    />
                  ))}
                  count={count}
                />
                <QueueGroup
                  className="self-stretch"
                  tone="plain"
                  hasNote={false}
                  label={t("gym.training.thisWeek")}
                  rows={workRows2.map((workRow) => (
                    <WorkRow
                      key={workRow.id}
                      className="self-stretch"
                      state="default"
                      divider={workRow.divider}
                      fact1={workRow.fact1}
                      fact2={workRow.fact2}
                      hasAction={false}
                      hasAttention={false}
                      hasFact1
                      hasFact2
                      hasFact3={false}
                      hasLine
                      hasName={false}
                      line={workRow.line}
                      strongFact2={false}
                      title={workRow.title}
                    />
                  ))}
                  count={count2}
                />
                <QueueGroup
                  className="self-stretch"
                  tone="plain"
                  hasNote={false}
                  label={t("gym.training.done")}
                  rows={workRows3.map((workRow) => (
                    <WorkRow
                      key={workRow.id}
                      className="self-stretch"
                      state="default"
                      divider={workRow.divider}
                      fact1={workRow.fact1}
                      fact2={workRow.fact2}
                      hasAction={false}
                      hasAttention={false}
                      hasFact1
                      hasFact2
                      hasFact3={false}
                      hasLine
                      hasName={false}
                      line={workRow.line}
                      strongFact2={false}
                      title={workRow.title}
                    />
                  ))}
                  count={count3}
                />
              </>
            }
          />
        )}
        <BodyPhoneGap16
          className="self-stretch md:hidden"
          content={
            <>
              <QueueGroup
                className="self-stretch"
                tone="plain"
                hasNote={false}
                label={label}
                rows={workRows.map((workRow) => (
                  <WorkRow
                    key={workRow.id}
                    className="self-stretch"
                    state="default"
                    divider={workRow.divider}
                    fact1={workRow.fact1}
                    fact2={workRow.fact2}
                    hasAction={false}
                    hasAttention={false}
                    hasFact1
                    hasFact2
                    hasFact3={false}
                    hasLine
                    hasName={false}
                    line={workRow.line}
                    strongFact2={false}
                    title={workRow.title}
                  />
                ))}
                count={count}
              />
              <QueueGroup
                className="self-stretch"
                tone="plain"
                hasNote={false}
                label={t("gym.training.thisWeek")}
                rows={workRows2.map((workRow) => (
                  <WorkRow
                    key={workRow.id}
                    className="self-stretch"
                    state="default"
                    divider={workRow.divider}
                    fact1={workRow.fact1}
                    fact2={workRow.fact2}
                    hasAction={false}
                    hasAttention={false}
                    hasFact1
                    hasFact2
                    hasFact3={false}
                    hasLine
                    hasName={false}
                    line={workRow.line}
                    strongFact2={false}
                    title={workRow.title}
                  />
                ))}
                count={count2}
              />
              <QueueGroup
                className="self-stretch"
                tone="plain"
                hasNote={false}
                label={t("gym.training.done")}
                rows={workRows3.map((workRow) => (
                  <WorkRow
                    key={workRow.id}
                    className="self-stretch"
                    state="default"
                    divider={workRow.divider}
                    fact1={workRow.fact1}
                    fact2={workRow.fact2}
                    hasAction={false}
                    hasAttention={false}
                    hasFact1
                    hasFact2
                    hasFact3={false}
                    hasLine
                    hasName={false}
                    line={workRow.line}
                    strongFact2={false}
                    title={workRow.title}
                  />
                ))}
                count={count3}
              />
            </>
          }
        />
        {noProgram && (
          <BodyDesktopGap16
            className="self-stretch max-md:hidden"
            content={
              <EmptyState className="self-stretch" title={t("gym.training.noProgramTitle")} />
            }
          />
        )}
      </>
    </div>
  );
}
