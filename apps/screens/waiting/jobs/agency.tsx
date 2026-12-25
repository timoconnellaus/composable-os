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
import { TileRow, TodayTile } from "@composable-os/ui/components/today";
import { EllipsisIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { AgencyTilesPhone } from "../../../../packs/jobs/blocks/jobs-parts/agency-tiles-phone";

export interface AgencyViewWorkRow {
  id: string;
  attention: string;
  fact2: number;
  fact3: string;
  line: string;
  title: string;
  divider: boolean;
}

export interface AgencyViewWorkRow2 {
  id: string;
  fact2: number;
  fact3: string;
  line: string;
  title: string;
}

export interface AgencyViewWorkRow3 {
  id: string;
  attention?: string;
  fact3: string;
  line: string;
  title: string;
  divider: boolean;
  hasAttention: boolean;
}

export interface AgencyViewRecordTab {
  id: string;
  label: string;
  countValue?: ComponentProps<typeof RecordTab>["count"];
  active: boolean;
  hasCount: boolean;
}

export interface AgencyViewWorkRow4 {
  id: string;
  fact2: number;
  fact3: string;
  line: string;
  title: string;
  divider: boolean;
}

export interface AgencyViewWorkRow5 {
  id: string;
  fact3: string;
  line: string;
  title: string;
  divider: boolean;
}

export interface AgencyViewProps {
  nothingOverdue?: boolean;
  detail: string;
  value: number;
  currency: string;
  attentionLabel: string;
  detail2: string;
  value2: number;
  attentionLabel2: string;
  detail3: string;
  value3: string;
  attentionLabel3: string;
  note: string;
  workRows: AgencyViewWorkRow[];
  count: number;
  workRows2: AgencyViewWorkRow2[];
  count2: number;
  title8: string;
  workRows3: AgencyViewWorkRow3[];
  count3: number;
  callPress?: Partial<ComponentProps<typeof Button>>;
  detail4: string;
  name: string;
  note2: string;
  callPress2?: Partial<ComponentProps<typeof Button>>;
  detail5: string;
  name2: string;
  note3: string;
  detail6: string;
  name3: string;
  detail7: string;
  name4: string;
  statementPress?: Partial<ComponentProps<typeof Button>>;
  morePress?: Partial<ComponentProps<typeof Button>>;
  count4: string;
  subtitle: string;
  title10: string;
  recordTabs: AgencyViewRecordTab[];
  subtitle2: string;
  label6: string;
  recordTabs2: AgencyViewRecordTab[];
  unpaidCount: number;
  unpaid: number;
  overdueCount: number;
  oldestDays: number;
  overdue: number;
  termsDays: number;
  usualTimeToPay: string;
  workRows4: AgencyViewWorkRow4[];
  workRows5: AgencyViewWorkRow5[];
  callPress3?: Partial<ComponentProps<typeof Button>>;
  detail8: string;
  name5: string;
  recordHeaderBackHref?: ComponentProps<typeof RecordHeader>["backHref"];
}

export function AgencyView({
  nothingOverdue = false,
  detail,
  value,
  currency,
  attentionLabel,
  detail2,
  value2,
  attentionLabel2,
  detail3,
  value3,
  attentionLabel3,
  note,
  workRows,
  count,
  workRows2,
  count2,
  title8,
  workRows3,
  count3,
  callPress,
  detail4,
  name,
  note2,
  callPress2,
  detail5,
  name2,
  note3,
  detail6,
  name3,
  detail7,
  name4,
  statementPress,
  morePress,
  count4,
  subtitle,
  title10,
  recordTabs,
  subtitle2,
  label6,
  recordTabs2,
  unpaidCount,
  unpaid,
  overdueCount,
  oldestDays,
  overdue,
  termsDays,
  usualTimeToPay,
  workRows4,
  workRows5,
  callPress3,
  detail8,
  name5,
  recordHeaderBackHref,
}: AgencyViewProps) {
  return (
    <div className="flex flex-col items-start">
      <RecordHeader
        className="self-stretch md:hidden"
        avatar="square"
        hasAvatar={false}
        title={title10}
        subtitle={subtitle2}
        backLabel={t("trade.agency.back")}
        back
        backHref={recordHeaderBackHref}
        hasSubtitle
        hasBadge={false}
        actions={
          <>
            <Button className="h-11 min-w-11" variant="default" size="touch" {...statementPress}>
              {t("trade.agency.statement")}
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
          <>
            <Tabs className="contents" value={recordTabs2.find((tab) => tab.active)?.id}>
              <TabsList variant="line" className="contents">
                {recordTabs2.map((recordTab) => (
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
                <RecordTab
                  className="h-11 min-w-11"
                  active={false}
                  size="touch"
                  hasCount={false}
                  label={label6}
                />
              </TabsList>
            </Tabs>
          </>
        }
      />
      <div className="flex flex-col gap-6 px-4 pt-4 pb-6 items-start self-stretch md:hidden">
        <AgencyTilesPhone
          className="self-stretch"
          unpaidCount={unpaidCount}
          unpaid={unpaid}
          currency={currency}
          attentionLabel={attentionLabel}
          overdueCount={overdueCount}
          oldestDays={oldestDays}
          overdue={overdue}
          termsDays={termsDays}
          usualTimeToPay={usualTimeToPay}
        />
        <QueueGroup
          className="self-stretch"
          tone="plain"
          hasNote={false}
          label={t("trade.agency.group.overdue")}
          rows={workRows.map((workRow) => (
            <WorkRow
              key={workRow.id}
              className="self-stretch"
              state="default"
              attention={workRow.attention}
              divider={workRow.divider}
              fact2={formatMinor(workRow.fact2, currency)}
              fact3={workRow.fact3}
              hasAction={false}
              hasAttention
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
          label={t("trade.agency.group.notDue")}
          rows={workRows2.map((workRow) => (
            <WorkRow
              key={workRow.id}
              className="self-stretch"
              state="default"
              divider={false}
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
        <QueueGroup
          className="self-stretch"
          tone="plain"
          hasNote={false}
          label={t("trade.agency.group.open")}
          rows={workRows3.map((workRow) => (
            <WorkRow
              key={workRow.id}
              className="self-stretch"
              state="default"
              attention={workRow.attention}
              divider={workRow.divider}
              fact3={workRow.fact3}
              hasAction={false}
              hasAttention={workRow.hasAttention}
              hasFact1={false}
              hasFact2={false}
              hasFact3
              hasLine
              hasName={false}
              line={workRow.line}
              strongFact2={false}
              title={workRow.title}
            />
          ))}
          count={count3}
        />
        <RecordSection
          className="self-stretch"
          label={t("trade.agency.section.people")}
          content={
            <div className="flex flex-col gap-3 self-stretch">
              <PartyCard
                className="self-stretch"
                frame="card"
                actions={
                  <Button className="h-11 min-w-11" variant="outline" size="touch" {...callPress}>
                    {t("trade.agency.call")}
                  </Button>
                }
                detail={detail4}
                hasActions
                hasDetail
                hasNote
                name={name}
                note={note2}
                partyRole={t("trade.agency.role.propertyManager")}
              />
              <PartyCard
                className="self-stretch"
                frame="card"
                actions={
                  <Button className="h-11 min-w-11" variant="outline" size="touch" {...callPress2}>
                    {t("trade.agency.call")}
                  </Button>
                }
                detail={detail5}
                hasActions
                hasDetail
                hasNote
                name={name2}
                note={note3}
                partyRole={t("trade.agency.role.accounts")}
              />
              <PartyCard
                className="self-stretch"
                frame="card"
                detail={detail6}
                hasActions={false}
                hasDetail
                hasNote={false}
                name={name3}
                partyRole={t("trade.agency.role.paymentTerms")}
              />
              <PartyCard
                className="self-stretch"
                frame="card"
                detail={detail7}
                hasActions={false}
                hasDetail
                hasNote={false}
                name={name4}
                partyRole={t("trade.agency.role.usualSpendingLimit")}
              />
            </div>
          }
        />
      </div>
      <>
        {!nothingOverdue && (
          <RecordLayout
            className="desk:h-auto self-stretch max-md:hidden max-md:hidden"
            main={
              <div className="flex flex-col gap-6 self-stretch">
                <TileRow
                  className="self-stretch"
                  tiles={
                    <>
                      <TodayTile
                        className="min-w-0 flex-1 min-w-35"
                        label={t("trade.agency.tile.unpaidInvoices")}
                        value={formatMinor(value, currency)}
                        detail={detail}
                        hasDetail
                        hasCompare={false}
                        attention={false}
                        twoLineLabel={false}
                        attentionLabel={attentionLabel}
                      />
                      <TodayTile
                        className="min-w-0 flex-1 min-w-35"
                        label={t("trade.agency.tile.overdueInvoices")}
                        value={formatMinor(value2, currency)}
                        detail={detail2}
                        hasDetail
                        hasCompare={false}
                        attention={false}
                        twoLineLabel={false}
                        attentionLabel={attentionLabel2}
                      />
                      <TodayTile
                        className="min-w-0 flex-1 min-w-35"
                        label={t("trade.agency.tile.usualTimeToPay")}
                        value={value3}
                        detail={detail3}
                        hasDetail
                        hasCompare={false}
                        attention={false}
                        twoLineLabel={false}
                        attentionLabel={attentionLabel3}
                      />
                    </>
                  }
                />
                <QueueGroup
                  className="self-stretch"
                  tone="plain"
                  hasNote
                  label={t("trade.agency.group.overdue")}
                  note={note}
                  rows={workRows.map((workRow) => (
                    <WorkRow
                      key={workRow.id}
                      className="self-stretch"
                      state="default"
                      attention={workRow.attention}
                      divider={workRow.divider}
                      fact2={formatMinor(workRow.fact2, currency)}
                      fact3={workRow.fact3}
                      hasAction={false}
                      hasAttention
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
                  label={t("trade.agency.group.notDue")}
                  rows={workRows2.map((workRow) => (
                    <WorkRow
                      key={workRow.id}
                      className="self-stretch"
                      state="default"
                      divider={false}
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
                <QueueGroup
                  className="self-stretch"
                  tone="plain"
                  hasNote={false}
                  label={t("trade.agency.group.open")}
                  rows={workRows3.map((workRow) => (
                    <WorkRow
                      key={workRow.id}
                      className="self-stretch"
                      state="default"
                      attention={workRow.attention}
                      divider={workRow.divider}
                      fact3={workRow.fact3}
                      hasAction={false}
                      hasAttention={workRow.hasAttention}
                      hasFact1={false}
                      hasFact2={false}
                      hasFact3
                      hasLine
                      hasName={false}
                      line={workRow.line}
                      strongFact2={false}
                      title={workRow.title}
                    />
                  ))}
                  count={count3}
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
                      {t("trade.agency.call")}
                    </Button>
                  }
                  detail={detail4}
                  hasActions
                  hasDetail
                  hasNote
                  name={name}
                  note={note2}
                  partyRole={t("trade.agency.role.propertyManager")}
                />
                <PartyCard
                  className="self-stretch"
                  frame="card"
                  actions={
                    <Button className="h-8" variant="outline" size="sm" {...callPress2}>
                      {t("trade.agency.call")}
                    </Button>
                  }
                  detail={detail5}
                  hasActions
                  hasDetail
                  hasNote
                  name={name2}
                  note={note3}
                  partyRole={t("trade.agency.role.accounts")}
                />
                <PartyCard
                  className="self-stretch"
                  frame="card"
                  detail={detail6}
                  hasActions={false}
                  hasDetail
                  hasNote={false}
                  name={name3}
                  partyRole={t("trade.agency.role.paymentTerms")}
                />
                <PartyCard
                  className="self-stretch"
                  frame="card"
                  detail={detail7}
                  hasActions={false}
                  hasDetail
                  hasNote={false}
                  name={name4}
                  partyRole={t("trade.agency.role.usualSpendingLimit")}
                />
              </div>
            }
            recordHeader={
              <RecordHeader
                className="self-stretch"
                avatar="square"
                hasAvatar={false}
                title={title10}
                subtitle={subtitle}
                backLabel={t("trade.agency.back")}
                back
                backHref={recordHeaderBackHref}
                hasSubtitle
                hasBadge
                badge={<Badge variant="destructive">{count4}</Badge>}
                actions={
                  <>
                    <Button className="h-8" variant="default" size="sm" {...statementPress}>
                      {t("trade.agency.statement")}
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
        {nothingOverdue && (
          <RecordLayout
            className="desk:h-auto self-stretch max-md:hidden max-md:hidden"
            main={
              <div className="flex flex-col gap-6 self-stretch">
                <TileRow
                  className="self-stretch"
                  tiles={
                    <>
                      <TodayTile
                        className="min-w-0 flex-1 min-w-35"
                        label={t("trade.agency.tile.unpaidInvoices")}
                        value={formatMinor(value, currency)}
                        detail={detail}
                        hasDetail
                        hasCompare={false}
                        attention={false}
                        twoLineLabel={false}
                        attentionLabel={attentionLabel}
                      />
                      <TodayTile
                        className="min-w-0 flex-1 min-w-35"
                        label={t("trade.agency.tile.overdueInvoices")}
                        value={formatMinor(value2, currency)}
                        detail={detail2}
                        hasDetail
                        hasCompare={false}
                        attention={false}
                        twoLineLabel={false}
                        attentionLabel={attentionLabel2}
                      />
                      <TodayTile
                        className="min-w-0 flex-1 min-w-35"
                        label={t("trade.agency.tile.usualTimeToPay")}
                        value={value3}
                        detail={detail3}
                        hasDetail
                        hasCompare={false}
                        attention={false}
                        twoLineLabel={false}
                        attentionLabel={attentionLabel3}
                      />
                    </>
                  }
                />
                <QueueGroup
                  className="self-stretch"
                  tone="plain"
                  hasNote={false}
                  label={t("trade.agency.group.notDue")}
                  rows={workRows4.map((workRow) => (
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
                  count={count}
                />
                <QueueGroup
                  className="self-stretch"
                  tone="plain"
                  hasNote={false}
                  label={t("trade.agency.group.open")}
                  rows={workRows5.map((workRow) => (
                    <WorkRow
                      key={workRow.id}
                      className="self-stretch"
                      state="default"
                      divider={workRow.divider}
                      fact3={workRow.fact3}
                      hasAction={false}
                      hasAttention={false}
                      hasFact1={false}
                      hasFact2={false}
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
                      {t("trade.agency.call")}
                    </Button>
                  }
                  detail={detail4}
                  hasActions
                  hasDetail
                  hasNote
                  name={name}
                  note={note}
                  partyRole={t("trade.agency.role.propertyManager")}
                />
                <PartyCard
                  className="self-stretch"
                  frame="card"
                  actions={
                    <Button className="h-8" variant="outline" size="sm" {...callPress2}>
                      {t("trade.agency.call")}
                    </Button>
                  }
                  detail={detail5}
                  hasActions
                  hasDetail
                  hasNote
                  name={name2}
                  note={note2}
                  partyRole={t("trade.agency.role.propertyManager")}
                />
                <PartyCard
                  className="self-stretch"
                  frame="card"
                  actions={
                    <Button className="h-8" variant="outline" size="sm" {...callPress3}>
                      {t("trade.agency.call")}
                    </Button>
                  }
                  detail={detail6}
                  hasActions
                  hasDetail
                  hasNote
                  name={name3}
                  note={note3}
                  partyRole={t("trade.agency.role.accounts")}
                />
                <PartyCard
                  className="self-stretch"
                  frame="card"
                  detail={detail7}
                  hasActions={false}
                  hasDetail
                  hasNote={false}
                  name={name4}
                  partyRole={t("trade.agency.role.paymentTerms")}
                />
                <PartyCard
                  className="self-stretch"
                  frame="card"
                  detail={detail8}
                  hasActions={false}
                  hasDetail
                  hasNote={false}
                  name={name5}
                  partyRole={t("trade.agency.role.usualSpendingLimit")}
                />
              </div>
            }
            recordHeader={
              <RecordHeader
                className="self-stretch"
                avatar="square"
                hasAvatar={false}
                title={title8}
                subtitle={subtitle}
                backLabel={t("trade.agency.back")}
                back
                backHref={recordHeaderBackHref}
                hasSubtitle
                hasBadge
                badge={<Badge variant="secondary">{t("trade.agency.state.nothingOverdue")}</Badge>}
                actions={
                  <Button className="w-9 shrink-0 h-9" variant="outline" size="icon" {...morePress}>
                    <EllipsisIcon />
                  </Button>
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
