import { formatMinor } from "@composable-os/client";
import { t } from "@composable-os/pack-jobs/messages";
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import { PartyCard } from "@composable-os/ui/components/party-card";
import { QueueGroup, WorkRow } from "@composable-os/ui/components/queue";
import {
  RecordHeader,
  RecordLayout,
  RecordSection,
  RecordTab,
  RecordTabsBar,
} from "@composable-os/ui/components/record";
import { Tabs, TabsList } from "@composable-os/ui/components/tabs";
import { EllipsisIcon } from "lucide-react";
import type { ComponentProps } from "react";

export interface PropertyViewWorkRow {
  id: string;
  fact2: string;
  fact3: string;
  line: string;
  title: string;
  divider: boolean;
}

export interface PropertyViewWorkRow2 {
  id: string;
  fact2: number;
  fact3: string;
  line: string;
  title: string;
  divider: boolean;
}

export interface PropertyViewRecordTab {
  id: string;
  countValue?: ComponentProps<typeof RecordTab>["count"];
  label: string;
  active: boolean;
  hasCount: boolean;
}

export interface PropertyViewWorkRow3 {
  id: string;
  fact2: string;
  fact3: string;
  line: string;
  title: string;
}

export interface PropertyViewQueueGroup {
  id: string;
  count: number;
  workRows: PropertyViewWorkRow3[];
}

export interface PropertyViewProps {
  firstOrder?: boolean;
  note: string;
  currency: string;
  title2: string;
  workRows: PropertyViewWorkRow[];
  count: number;
  workRows2: PropertyViewWorkRow2[];
  count2: number;
  callPress?: Partial<ComponentProps<typeof Button>>;
  detail: string;
  name: string;
  note2: string;
  detail2: string;
  name2: string;
  note3: string;
  callPress2?: Partial<ComponentProps<typeof Button>>;
  detail3: string;
  name3: string;
  note4: string;
  detail4: string;
  name4: string;
  newWorkOrderPress?: Partial<ComponentProps<typeof Button>>;
  morePress?: Partial<ComponentProps<typeof Button>>;
  count3: string;
  subtitle: string;
  title7: string;
  recordTabs: PropertyViewRecordTab[];
  subtitle2: string;
  note5: string;
  queueGroups: PropertyViewQueueGroup[];
  recordHeaderBackHref?: ComponentProps<typeof RecordHeader>["backHref"];
}

export function PropertyView({
  firstOrder = false,
  note,
  currency,
  title2,
  workRows,
  count,
  workRows2,
  count2,
  callPress,
  detail,
  name,
  note2,
  detail2,
  name2,
  note3,
  callPress2,
  detail3,
  name3,
  note4,
  detail4,
  name4,
  newWorkOrderPress,
  morePress,
  count3,
  subtitle,
  title7,
  recordTabs,
  subtitle2,
  note5,
  queueGroups,
  recordHeaderBackHref,
}: PropertyViewProps) {
  return (
    <div className="flex flex-col items-start">
      <RecordHeader
        className="self-stretch md:hidden"
        avatar="square"
        hasAvatar={false}
        title={title7}
        subtitle={subtitle2}
        backLabel={t("trade.property.back")}
        back
        backHref={recordHeaderBackHref}
        hasSubtitle
        hasBadge={false}
        actions={
          <>
            <Button className="h-11 min-w-11" variant="default" size="touch" {...newWorkOrderPress}>
              {t("trade.property.newWorkOrder")}
            </Button>
            <Button
              className="w-11 shrink-0 h-11"
              variant="outline"
              size="icon-touch"
              {...morePress}
            >
              <EllipsisIcon />
            </Button>
          </>
        }
        hasBanner={false}
      />
      <RecordTabsBar
        className="self-stretch px-4 md:hidden"
        tabs={
          <Tabs className="contents" value={recordTabs.find((tab) => tab.active)?.id}>
            <TabsList variant="line" className="contents">
              {recordTabs.map((recordTab) => (
                <RecordTab
                  tabsTriggerValue={recordTab.id}
                  key={recordTab.id}
                  className="h-11"
                  active={recordTab.active}
                  size="touch"
                  count={recordTab.countValue}
                  hasCount={recordTab.hasCount}
                  label={recordTab.label}
                />
              ))}
            </TabsList>
          </Tabs>
        }
      />
      <div className="flex flex-col gap-6 px-4 pt-4 pb-6 items-start self-stretch md:hidden">
        <QueueGroup
          className="self-stretch"
          tone="attention"
          hasNote
          label={t("trade.property.repeat.fault")}
          note={note5}
          rows={workRows.map((workRow) => (
            <WorkRow
              key={workRow.id}
              className="self-stretch"
              state="default"
              divider={workRow.divider}
              fact2={workRow.fact2}
              fact3={workRow.fact3}
              hasAction={false}
              hasAttention={false}
              hasFact1={false}
              hasFact2
              hasFact3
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
          label={t("trade.property.group.other")}
          rows={workRows2.map((workRow) => (
            <WorkRow
              key={workRow.id}
              className="self-stretch"
              state="default"
              divider={workRow.divider}
              fact2={formatMinor(workRow.fact2, currency)}
              fact3={workRow.fact3}
              hasAction={false}
              hasAttention={false}
              hasFact1={false}
              hasFact2
              hasFact3
              hasLine
              hasName={false}
              line={workRow.line}
              strongFact2={false}
              title={workRow.title}
            />
          ))}
          count={count2}
        />
        <RecordSection
          className="self-stretch"
          label={t("trade.property.section.people")}
          content={
            <div className="flex flex-col gap-3 self-stretch">
              <PartyCard
                className="self-stretch"
                frame="card"
                actions={
                  <Button className="h-11 min-w-11" variant="outline" size="touch" {...callPress}>
                    {t("trade.property.call")}
                  </Button>
                }
                detail={detail}
                hasActions
                hasDetail
                hasNote
                name={name}
                note={note2}
                partyRole={t("trade.property.role.tenant")}
              />
              <PartyCard
                className="self-stretch"
                frame="card"
                detail={detail2}
                hasActions={false}
                hasDetail
                hasNote
                name={name2}
                note={note3}
                partyRole={t("trade.property.role.landlord")}
              />
              <PartyCard
                className="self-stretch"
                frame="card"
                actions={
                  <Button className="h-11 min-w-11" variant="outline" size="touch" {...callPress2}>
                    {t("trade.property.call")}
                  </Button>
                }
                detail={detail3}
                hasActions
                hasDetail
                hasNote
                name={name3}
                note={note4}
                partyRole={t("trade.property.role.agency")}
              />
              <PartyCard
                className="self-stretch"
                frame="card"
                detail={detail4}
                hasActions={false}
                hasDetail
                hasNote={false}
                name={name4}
                partyRole={t("trade.property.role.gettingIn")}
              />
            </div>
          }
        />
      </div>
      <>
        {!firstOrder && (
          <RecordLayout
            className="min-h-0 flex-1 self-stretch max-md:hidden max-md:hidden"
            main={
              <div className="flex flex-col gap-6 self-stretch">
                <QueueGroup
                  className="self-stretch"
                  tone="attention"
                  hasNote
                  label={t("trade.property.repeat.fault")}
                  note={note}
                  rows={workRows.map((workRow) => (
                    <WorkRow
                      key={workRow.id}
                      className="self-stretch"
                      state="default"
                      divider={workRow.divider}
                      fact2={workRow.fact2}
                      fact3={workRow.fact3}
                      hasAction={false}
                      hasAttention={false}
                      hasFact1={false}
                      hasFact2
                      hasFact3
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
                  label={t("trade.property.group.other")}
                  rows={workRows2.map((workRow) => (
                    <WorkRow
                      key={workRow.id}
                      className="self-stretch"
                      state="default"
                      divider={workRow.divider}
                      fact2={formatMinor(workRow.fact2, currency)}
                      fact3={workRow.fact3}
                      hasAction={false}
                      hasAttention={false}
                      hasFact1={false}
                      hasFact2
                      hasFact3
                      hasLine
                      hasName={false}
                      line={workRow.line}
                      strongFact2={false}
                      title={workRow.title}
                    />
                  ))}
                  count={count2}
                />
              </div>
            }
            side={
              <div className="flex flex-col gap-3 self-stretch">
                <PartyCard
                  className="self-stretch"
                  frame="card"
                  actions={
                    <Button className="h-8" variant="outline" size="sm" {...callPress}>
                      {t("trade.property.call")}
                    </Button>
                  }
                  detail={detail}
                  hasActions
                  hasDetail
                  hasNote
                  name={name}
                  note={note2}
                  partyRole={t("trade.property.role.tenant")}
                />
                <PartyCard
                  className="self-stretch"
                  frame="card"
                  detail={detail2}
                  hasActions={false}
                  hasDetail
                  hasNote
                  name={name2}
                  note={note3}
                  partyRole={t("trade.property.role.landlord")}
                />
                <PartyCard
                  className="self-stretch"
                  frame="card"
                  actions={
                    <Button className="h-8" variant="outline" size="sm" {...callPress2}>
                      {t("trade.property.call")}
                    </Button>
                  }
                  detail={detail3}
                  hasActions
                  hasDetail
                  hasNote
                  name={name3}
                  note={note4}
                  partyRole={t("trade.property.role.agency")}
                />
                <PartyCard
                  className="self-stretch"
                  frame="card"
                  detail={detail4}
                  hasActions={false}
                  hasDetail
                  hasNote={false}
                  name={name4}
                  partyRole={t("trade.property.role.gettingIn")}
                />
              </div>
            }
            recordHeader={
              <RecordHeader
                className="self-stretch"
                avatar="square"
                hasAvatar={false}
                title={title7}
                subtitle={subtitle}
                backLabel={t("trade.property.back")}
                back
                backHref={recordHeaderBackHref}
                hasSubtitle
                hasBadge
                badge={<Badge variant="secondary">{count3}</Badge>}
                actions={
                  <>
                    <Button className="h-8" variant="default" size="sm" {...newWorkOrderPress}>
                      {t("trade.property.newWorkOrder")}
                    </Button>
                    <Button
                      className="w-8 shrink-0 h-8"
                      variant="outline"
                      size="icon"
                      {...morePress}
                    >
                      <EllipsisIcon />
                    </Button>
                  </>
                }
                hasBanner={false}
              />
            }
            recordTabsBar={
              <RecordTabsBar
                className="self-stretch"
                tabs={
                  <Tabs className="contents" value={recordTabs.find((tab) => tab.active)?.id}>
                    <TabsList variant="line" className="contents">
                      {recordTabs.map((recordTab) => (
                        <RecordTab
                          tabsTriggerValue={recordTab.id}
                          key={recordTab.id}
                          className="h-9"
                          active={recordTab.active}
                          size="default"
                          count={recordTab.countValue}
                          hasCount={recordTab.hasCount}
                          label={recordTab.label}
                        />
                      ))}
                    </TabsList>
                  </Tabs>
                }
              />
            }
          />
        )}
        {firstOrder && (
          <RecordLayout
            className="min-h-0 flex-1 self-stretch max-md:hidden max-md:hidden"
            main={
              <div className="flex flex-col gap-6 self-stretch">
                {queueGroups.map((queueGroup) => (
                  <QueueGroup
                    key={queueGroup.id}
                    className="self-stretch"
                    tone="plain"
                    hasNote={false}
                    label={t("trade.property.group.openOne")}
                    rows={queueGroup.workRows.map((workRow) => (
                      <WorkRow
                        key={workRow.id}
                        className="self-stretch"
                        state="default"
                        divider={false}
                        fact2={workRow.fact2}
                        fact3={workRow.fact3}
                        hasAction={false}
                        hasAttention={false}
                        hasFact1={false}
                        hasFact2
                        hasFact3
                        hasLine
                        hasName={false}
                        line={workRow.line}
                        strongFact2={false}
                        title={workRow.title}
                      />
                    ))}
                    count={queueGroup.count}
                  />
                ))}
              </div>
            }
            side={
              <div className="flex flex-col gap-3 self-stretch">
                <PartyCard
                  className="self-stretch"
                  frame="card"
                  actions={
                    <Button className="h-8" variant="outline" size="sm" {...callPress}>
                      {t("trade.property.call")}
                    </Button>
                  }
                  detail={detail}
                  hasActions
                  hasDetail
                  hasNote={false}
                  name={name}
                  partyRole={t("trade.property.role.tenant")}
                />
                <PartyCard
                  className="self-stretch"
                  frame="card"
                  detail={detail2}
                  hasActions={false}
                  hasDetail
                  hasNote={false}
                  name={name2}
                  partyRole={t("trade.property.role.landlord")}
                />
                <PartyCard
                  className="self-stretch"
                  frame="card"
                  actions={
                    <Button className="h-8" variant="outline" size="sm" {...callPress2}>
                      {t("trade.property.call")}
                    </Button>
                  }
                  detail={detail3}
                  hasActions
                  hasDetail
                  hasNote
                  name={name3}
                  note={note}
                  partyRole={t("trade.property.role.agency")}
                />
                <PartyCard
                  className="self-stretch"
                  frame="card"
                  hasActions={false}
                  hasDetail={false}
                  hasNote={false}
                  name={name4}
                  partyRole={t("trade.property.role.gettingIn")}
                />
              </div>
            }
            recordHeader={
              <RecordHeader
                className="self-stretch"
                avatar="square"
                hasAvatar={false}
                title={title2}
                subtitle={subtitle}
                backLabel={t("trade.property.back")}
                back
                backHref={recordHeaderBackHref}
                hasSubtitle
                hasBadge
                badge={<Badge variant="secondary">{count3}</Badge>}
                actions={
                  <>
                    <Button className="h-8" variant="default" size="sm" {...newWorkOrderPress}>
                      {t("trade.property.newWorkOrder")}
                    </Button>
                    <Button
                      className="w-8 shrink-0 h-8"
                      variant="outline"
                      size="icon"
                      {...morePress}
                    >
                      <EllipsisIcon />
                    </Button>
                  </>
                }
                hasBanner={false}
              />
            }
            recordTabsBar={
              <RecordTabsBar
                className="self-stretch"
                tabs={
                  <Tabs className="contents" value={recordTabs.find((tab) => tab.active)?.id}>
                    <TabsList variant="line" className="contents">
                      {recordTabs.map((recordTab) => (
                        <RecordTab
                          tabsTriggerValue={recordTab.id}
                          key={recordTab.id}
                          className="h-9"
                          active={recordTab.active}
                          size="default"
                          count={recordTab.countValue}
                          hasCount={recordTab.hasCount}
                          label={recordTab.label}
                        />
                      ))}
                    </TabsList>
                  </Tabs>
                }
              />
            }
          />
        )}
      </>
    </div>
  );
}
