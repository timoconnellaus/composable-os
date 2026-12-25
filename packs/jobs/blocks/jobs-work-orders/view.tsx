import { formatDayTime, formatMinor } from "@composable-os/client";
import { t } from "@composable-os/pack-jobs/messages";
import { PlusIcon } from "lucide-react";
import { type ComponentProps, type FormEvent, type ReactNode, useId } from "react";
import { PersonName } from "../jobs-parts/person-name.tsx";
import { AtWidth } from "../ui-at-width/at-width.tsx";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { Field, FieldDescription, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { ItemSheet } from "../ui-item-sheet/item-sheet.tsx";
import { MessageDraft } from "../ui-messages/messages.tsx";
import { PageCount } from "../ui-page-header/page-header.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { PartyCard } from "../ui-party-card/party-card.tsx";
import { Queue, QueueGroup, WorkRow } from "../ui-queue/queue.tsx";
import { DetailItem } from "../ui-record/record.tsx";
import { Select, SelectContent, SelectTrigger, SelectValue } from "../ui-select/select.tsx";
import { SpendingLimit } from "../ui-spending-limit/spending-limit.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";
import { TimelineEntry } from "../ui-timeline/timeline.tsx";

export interface WorkOrdersViewWorkRow {
  id: string;
  fact1: string;
  fact2: string;
  fact3: string;
  line: string;
  name: string;
  title: string;
  divider: boolean;
}

export interface WorkOrdersViewWorkRow2 {
  id: string;
  attention?: string;
  fact1: string;
  fact2: string;
  fact3: string;
  line: string;
  name: string;
  title: string;
  divider: boolean;
  hasAttention: boolean;
}

export interface WorkOrdersViewWorkRow3 {
  id: string;
  fact1: string;
  fact2: string;
  fact3: string;
  line: string;
  name: string;
  title: string;
}

export interface WorkOrdersViewWorkRow4 {
  id: string;
  fact1: string;
  fact2: string;
  fact3: string;
  line: string;
  name: string;
  title: string;
  attention?: string;
  divider: boolean;
  hasAttention: boolean;
}

export interface WorkOrdersViewQueueGroup {
  id: string;
  label: string;
  count: number;
  workRows: WorkOrdersViewWorkRow4[];
}

export interface WorkOrdersViewWorkRow5 {
  id: string;
  fact1: string;
  fact2: string;
  fact3: string;
  line: string;
  name: string;
  title: string;
  state: NonNullable<ComponentProps<typeof WorkRow>["state"]>;
  divider: boolean;
}

export interface WorkOrdersViewWorkRow6 {
  id: string;
  fact1: string;
  fact2: string;
  fact3: string;
  line: string;
  name: string;
  title: string;
  attention?: string;
  state: NonNullable<ComponentProps<typeof WorkRow>["state"]>;
  divider: boolean;
  hasAttention: boolean;
}

export interface WorkOrdersViewQueueGroup2 {
  id: string;
  label: string;
  count: number;
  workRows: WorkOrdersViewWorkRow6[];
}

export interface WorkOrdersViewWorkRow7 {
  id: string;
  attention?: string;
  fact1: string;
  fact2: string;
  fact3: string;
  line: string;
  name: string;
  title: string;
  state: NonNullable<ComponentProps<typeof WorkRow>["state"]>;
  divider: boolean;
  hasAttention: boolean;
}

export interface WorkOrdersViewQueueGroup3 {
  id: string;
  label: string;
  count: number;
  workRows: WorkOrdersViewWorkRow[];
}

export interface WorkOrdersViewProps {
  newOpen?: boolean;
  approvalOpen?: boolean;
  typed?: boolean;
  empty?: boolean;
  newPress?: Partial<ComponentProps<typeof Button>>;
  pageCount: ComponentProps<typeof PageCount>["value"];
  name12: string;
  queueGroups: WorkOrdersViewQueueGroup[];
  buttonPress?: Partial<ComponentProps<typeof Button>>;
  queueGroups2: WorkOrdersViewQueueGroup2[];
  title13: string;
  description: string;
  name13: string;
  sendTextPress?: Partial<ComponentProps<typeof Button>>;
  openWorkOrderPress?: Partial<ComponentProps<typeof Button>>;
  person: string;
  agency: string;
  when: string;
  value: string;
  callPress?: Partial<ComponentProps<typeof Button>>;
  detail: string;
  name14: string;
  timeToOffer: string;
  offerSelect?: Partial<ComponentProps<typeof Select>>;
  person2: string;
  suburb: string;
  secondTimeToOffer: string;
  offerSecondSelect?: Partial<ComponentProps<typeof Select>>;
  person3: string;
  suburb2: string;
  text: string;
  name15: string;
  phone: string;
  queueGroups3: WorkOrdersViewQueueGroup2[];
  sendEmailPress?: Partial<ComponentProps<typeof Button>>;
  cost: number;
  currency: string;
  diff: number;
  limit: number;
  when2: string;
  timeZone: string | null;
  body: string;
  meta: string;
  what: string;
  attached: string;
  subject: string;
  /** Add was pressed and nothing the form needs is missing. */
  onAdd?: () => void;
  cancelPress?: Partial<ComponentProps<typeof Button>>;
  agencySelect?: Partial<ComponentProps<typeof Select>>;
  propertyManager: string;
  propertyManagerSelect?: Partial<ComponentProps<typeof Select>>;
  agencyNumberInput?: Partial<ComponentProps<typeof Input>>;
  propertySelect?: Partial<ComponentProps<typeof Select>>;
  whatIsWrongTextarea?: Partial<ComponentProps<typeof Textarea>>;
  tenantFirstInput?: Partial<ComponentProps<typeof Input>>;
  tenantLastInput?: Partial<ComponentProps<typeof Input>>;
  tenantMobileInput?: Partial<ComponentProps<typeof Input>>;
  value2: number;
  spendingLimitInput?: Partial<ComponentProps<typeof Input>>;
  agency2: string;
  queueGroups4: WorkOrdersViewQueueGroup3[];
  placeholder: ComponentProps<typeof Input>["placeholder"];
  offerOptions?: ReactNode;
  offerSecondOptions?: ReactNode;
  itemSheetOnOpenChange?: ComponentProps<typeof ItemSheet>["onOpenChange"];
  agencyOptions?: ReactNode;
  propertyManagerOptions?: ReactNode;
  propertyOptions?: ReactNode;
}

export function WorkOrdersView({
  newOpen = false,
  approvalOpen = false,
  typed = false,
  empty = false,
  newPress,
  pageCount,
  name12,
  queueGroups,
  buttonPress,
  queueGroups2,
  title13,
  description,
  name13,
  sendTextPress,
  openWorkOrderPress,
  person,
  agency,
  when,
  value,
  callPress,
  detail,
  name14,
  timeToOffer,
  offerSelect,
  person2,
  suburb,
  secondTimeToOffer,
  offerSecondSelect,
  person3,
  suburb2,
  text,
  name15,
  phone,
  queueGroups3,
  sendEmailPress,
  cost,
  currency,
  diff,
  limit,
  when2,
  timeZone,
  body,
  meta,
  what,
  attached,
  subject,
  onAdd,
  cancelPress,
  agencySelect,
  propertyManager,
  propertyManagerSelect,
  agencyNumberInput,
  propertySelect,
  whatIsWrongTextarea,
  tenantFirstInput,
  tenantLastInput,
  tenantMobileInput,
  value2,
  spendingLimitInput,
  agency2,
  queueGroups4,
  placeholder,
  offerOptions,
  offerSecondOptions,
  itemSheetOnOpenChange,
  agencyOptions,
  propertyManagerOptions,
  propertyOptions,
}: WorkOrdersViewProps) {
  const formId = useId();
  const add = (event: FormEvent) => {
    event.preventDefault();
    onAdd?.();
  };
  return (
    <div className="flex flex-col items-start">
      <>
        {!empty && (
          <PageHeader
            className="self-stretch max-md:hidden"
            title={t("trade.workOrders.title")}
            count={<PageCount value={pageCount} />}
            actions={
              <Button className="h-9" variant="default" size="default" {...newPress}>
                <PlusIcon />
                {t("trade.workOrders.new")}
              </Button>
            }
          />
        )}
        {!empty && (
          <PageHeader
            className="self-stretch md:hidden"
            title={t("trade.workOrders.title")}
            count={<PageCount value={pageCount} />}
            actions={
              <Button
                className="w-11 shrink-0 h-11"
                variant="default"
                size="icon-touch"
                {...buttonPress}
              >
                <PlusIcon />
              </Button>
            }
          />
        )}
        {empty && (
          <PageHeader
            className="self-stretch max-md:hidden"
            title={t("trade.workOrders.title")}
            count={false}
            actions={
              <Button className="h-9" variant="default" size="default" {...newPress}>
                <PlusIcon />
                {t("trade.workOrders.new")}
              </Button>
            }
          />
        )}
        {empty && (
          <PageHeader
            className="self-stretch md:hidden"
            title={t("trade.workOrders.title")}
            count={false}
            actions={
              <Button
                className="w-11 shrink-0 h-11"
                variant="default"
                size="icon-touch"
                {...buttonPress}
              >
                <PlusIcon />
              </Button>
            }
          />
        )}
      </>
      {empty && (
        <div className="flex flex-col gap-4 md:px-6 md:py-12 items-center self-stretch max-md:px-4 max-md:py-8">
          <>
            <EmptyState className="w-128 max-md:hidden" title={t("trade.workOrders.empty.title")} />
            <EmptyState
              className="self-stretch md:hidden"
              title={t("trade.workOrders.empty.title")}
            />
          </>
        </div>
      )}
      {!empty && (
        <>
          {((!newOpen && !approvalOpen && !typed && !empty) ||
            (!newOpen && !approvalOpen && typed && !empty)) && (
            <Queue
              className="self-stretch max-md:hidden"
              groups={queueGroups.map((queueGroup) => (
                <QueueGroup
                  key={queueGroup.id}
                  className="self-stretch"
                  tone="plain"
                  hasNote={false}
                  label={queueGroup.label}
                  rows={queueGroup.workRows.map((workRow) => (
                    <WorkRow
                      key={workRow.id}
                      className="self-stretch"
                      state="default"
                      attention={workRow.attention}
                      divider={workRow.divider}
                      fact1={workRow.fact1}
                      fact2={workRow.fact2}
                      fact3={workRow.fact3}
                      hasAction={false}
                      hasAttention={workRow.hasAttention}
                      hasFact1
                      hasFact2
                      hasFact3
                      hasLine
                      hasName={!!workRow.name}
                      line={workRow.line}
                      name={workRow.name}
                      strongFact2={false}
                      title={workRow.title}
                    />
                  ))}
                  count={queueGroup.count}
                />
              ))}
            />
          )}
          {!newOpen && !approvalOpen && !typed && !empty && (
            <Queue
              className="self-stretch md:hidden"
              groups={queueGroups.map((queueGroup) => (
                <QueueGroup
                  key={queueGroup.id}
                  className="self-stretch"
                  tone="plain"
                  hasNote={false}
                  label={queueGroup.label}
                  rows={queueGroup.workRows.map((workRow) => (
                    <WorkRow
                      key={workRow.id}
                      className="self-stretch"
                      state="default"
                      attention={workRow.attention}
                      divider={workRow.divider}
                      fact1={workRow.fact1}
                      fact2={workRow.fact2}
                      fact3={workRow.fact3}
                      hasAction={false}
                      hasAttention={workRow.hasAttention}
                      hasFact1
                      hasFact2
                      hasFact3
                      hasLine
                      hasName={!!workRow.name}
                      line={workRow.line}
                      name={workRow.name}
                      strongFact2={false}
                      title={workRow.title}
                    />
                  ))}
                  count={queueGroup.count}
                />
              ))}
            />
          )}
          {((newOpen && !approvalOpen && !typed && !empty) ||
            (!newOpen && approvalOpen && !typed && !empty)) && (
            <Queue
              className="self-stretch max-md:hidden"
              groups={queueGroups2.map((queueGroup) => (
                <QueueGroup
                  key={queueGroup.id}
                  className="self-stretch"
                  tone="plain"
                  hasNote={false}
                  label={queueGroup.label}
                  rows={queueGroup.workRows.map((workRow) => (
                    <WorkRow
                      key={workRow.id}
                      className="self-stretch"
                      state={workRow.state}
                      attention={workRow.attention}
                      divider={workRow.divider}
                      fact1={workRow.fact1}
                      fact2={workRow.fact2}
                      fact3={workRow.fact3}
                      hasAction={false}
                      hasAttention={workRow.hasAttention}
                      hasFact1
                      hasFact2
                      hasFact3
                      hasLine
                      hasName={!!workRow.name}
                      line={workRow.line}
                      name={workRow.name}
                      strongFact2={false}
                      title={workRow.title}
                    />
                  ))}
                  count={queueGroup.count}
                />
              ))}
            />
          )}
          {((newOpen && !approvalOpen && !typed && !empty) ||
            (!newOpen && approvalOpen && !typed && !empty)) && (
            <Queue
              className="self-stretch md:hidden"
              groups={queueGroups3.map((queueGroup) => (
                <QueueGroup
                  key={queueGroup.id}
                  className="self-stretch"
                  tone="plain"
                  hasNote={false}
                  label={queueGroup.label}
                  rows={queueGroup.workRows.map((workRow) => (
                    <WorkRow
                      key={workRow.id}
                      className="self-stretch"
                      state={workRow.state}
                      attention={workRow.attention}
                      divider={workRow.divider}
                      fact1={workRow.fact1}
                      fact2={workRow.fact2}
                      fact3={workRow.fact3}
                      hasAction={false}
                      hasAttention={workRow.hasAttention}
                      hasFact1
                      hasFact2
                      hasFact3
                      hasLine
                      hasName={!!workRow.name}
                      line={workRow.line}
                      name={workRow.name}
                      strongFact2={false}
                      title={workRow.title}
                    />
                  ))}
                  count={queueGroup.count}
                />
              ))}
            />
          )}
          {typed && (
            <Queue
              className="self-stretch md:hidden"
              groups={queueGroups4.map((queueGroup) => (
                <QueueGroup
                  key={queueGroup.id}
                  className="self-stretch"
                  tone="plain"
                  hasNote={false}
                  label={queueGroup.label}
                  rows={queueGroup.workRows.map((workRow) => (
                    <WorkRow
                      key={workRow.id}
                      className="self-stretch"
                      state="default"
                      divider={workRow.divider}
                      fact1={workRow.fact1}
                      fact2={workRow.fact2}
                      fact3={workRow.fact3}
                      hasAction={false}
                      hasAttention={false}
                      hasFact1
                      hasFact2
                      hasFact3
                      hasLine
                      hasName={!!workRow.name}
                      line={workRow.line}
                      name={workRow.name}
                      strongFact2={false}
                      title={workRow.title}
                    />
                  ))}
                  count={queueGroup.count}
                />
              ))}
            />
          )}
        </>
      )}
      {((newOpen && !approvalOpen && !typed && !empty) ||
        (!newOpen && approvalOpen && !typed && !empty) ||
        (!newOpen && !approvalOpen && typed && !empty)) && (
        <>
          {newOpen && (
            <AtWidth phone={false}>
              <ItemSheet
                open
                onOpenChange={itemSheetOnOpenChange}
                title={title13}
                description={description}
                footer={
                  <>
                    <Button
                      className="h-9 self-stretch w-auto"
                      variant="default"
                      size="default"
                      {...sendTextPress}
                    >
                      {t("trade.workOrders.open.sendText", { name: name13 })}
                    </Button>
                    <Button
                      className="h-9 self-stretch w-auto"
                      variant="outline"
                      size="default"
                      {...openWorkOrderPress}
                    >
                      {t("trade.workOrders.open.openWorkOrder")}
                    </Button>
                  </>
                }
              >
                {
                  <div className="flex flex-col gap-3.5 self-stretch">
                    <DetailItem
                      className="self-stretch"
                      label={t("trade.workOrders.detail.fromPropertyManager", {
                        person,
                        agency,
                        when,
                      })}
                      value={value}
                    />
                    <PartyCard
                      className="self-stretch"
                      frame="card"
                      actions={
                        <Button className="h-8" variant="outline" size="sm" {...callPress}>
                          {t("trade.workOrders.call")}
                        </Button>
                      }
                      detail={detail}
                      hasActions
                      hasDetail
                      hasNote={false}
                      name={name14}
                      partyRole={t("trade.workOrders.role.tenant")}
                    />
                    <div className="flex flex-col gap-4 items-start self-stretch">
                      <Field className="self-stretch gap-1.5" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.workOrders.open.offer")}</FieldLabel>
                            <Select defaultValue={timeToOffer} {...offerSelect}>
                              <SelectTrigger className="h-9 self-stretch" size="default">
                                <SelectValue>
                                  {offerSelect?.value === undefined ? timeToOffer : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{offerOptions}</SelectContent>
                            </Select>
                            <FieldDescription className="self-stretch">
                              {t("trade.workOrders.crewNearby", { person: person2, suburb })}
                            </FieldDescription>
                          </>
                        }
                      </Field>
                      <Field className="self-stretch gap-1.5" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.workOrders.open.offerSecond")}</FieldLabel>
                            <Select defaultValue={secondTimeToOffer} {...offerSecondSelect}>
                              <SelectTrigger className="h-9 self-stretch" size="default">
                                <SelectValue>
                                  {offerSecondSelect?.value === undefined
                                    ? secondTimeToOffer
                                    : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{offerSecondOptions}</SelectContent>
                            </Select>
                            <FieldDescription className="self-stretch">
                              {t("trade.workOrders.crewStarts", {
                                person: person3,
                                suburb: suburb2,
                              })}
                            </FieldDescription>
                          </>
                        }
                      </Field>
                    </div>
                    <MessageDraft
                      className="self-stretch"
                      hasActions={false}
                      hasAttached={false}
                      hasSubject={false}
                      text={text}
                      to={t("trade.workOrders.text.to", { name: name15, phone })}
                    />
                  </div>
                }
              </ItemSheet>
            </AtWidth>
          )}
          {newOpen && (
            <AtWidth phone>
              <ItemSheet
                open
                onOpenChange={itemSheetOnOpenChange}
                title={title13}
                description={description}
                footer={
                  <>
                    <Button
                      className="h-11 self-stretch w-auto"
                      variant="default"
                      size="touch"
                      {...sendTextPress}
                    >
                      {t("trade.workOrders.open.sendText", { name: name12 })}
                    </Button>
                    <Button
                      className="h-11 self-stretch w-auto"
                      variant="outline"
                      size="touch"
                      {...openWorkOrderPress}
                    >
                      {t("trade.workOrders.open.openWorkOrder")}
                    </Button>
                  </>
                }
              >
                {
                  <div className="flex flex-col gap-3.5 self-stretch">
                    <DetailItem
                      className="self-stretch"
                      label={t("trade.workOrders.detail.fromPropertyManager", {
                        person,
                        agency,
                        when,
                      })}
                      value={value}
                    />
                    <PartyCard
                      className="self-stretch"
                      frame="card"
                      actions={
                        <Button
                          className="h-11 min-w-11"
                          variant="outline"
                          size="touch"
                          {...callPress}
                        >
                          {t("trade.workOrders.call")}
                        </Button>
                      }
                      detail={detail}
                      hasActions
                      hasDetail
                      hasNote={false}
                      name={name13}
                      partyRole={t("trade.workOrders.role.tenant")}
                    />
                    <div className="flex flex-col gap-3 items-start self-stretch">
                      <Field className="self-stretch gap-1.5" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.workOrders.open.offer")}</FieldLabel>
                            <Select defaultValue={timeToOffer} {...offerSelect}>
                              <SelectTrigger className="h-11 self-stretch" size="touch">
                                <SelectValue>
                                  {offerSelect?.value === undefined ? timeToOffer : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{offerOptions}</SelectContent>
                            </Select>
                            <FieldDescription className="self-stretch">
                              {t("trade.workOrders.crewNearby", { person: person2, suburb })}
                            </FieldDescription>
                          </>
                        }
                      </Field>
                      <Field className="self-stretch gap-1.5" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.workOrders.open.offerSecond")}</FieldLabel>
                            <Select defaultValue={secondTimeToOffer} {...offerSecondSelect}>
                              <SelectTrigger className="h-11 self-stretch" size="touch">
                                <SelectValue>
                                  {offerSecondSelect?.value === undefined
                                    ? secondTimeToOffer
                                    : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{offerSecondOptions}</SelectContent>
                            </Select>
                            <FieldDescription className="self-stretch">
                              {t("trade.workOrders.crewStarts", {
                                person: person3,
                                suburb: suburb2,
                              })}
                            </FieldDescription>
                          </>
                        }
                      </Field>
                    </div>
                    <MessageDraft
                      className="self-stretch"
                      hasActions={false}
                      hasAttached={false}
                      hasSubject={false}
                      text={text}
                      to={t("trade.workOrders.text.to", { name: name14, phone })}
                    />
                  </div>
                }
              </ItemSheet>
            </AtWidth>
          )}
          {approvalOpen && (
            <AtWidth phone={false}>
              <ItemSheet
                open
                onOpenChange={itemSheetOnOpenChange}
                title={title13}
                description={description}
                footer={
                  <>
                    <Button
                      className="h-9 self-stretch w-auto"
                      variant="default"
                      size="default"
                      {...sendEmailPress}
                    >
                      {t("trade.workOrders.open.sendEmail", { name: name13 })}
                    </Button>
                    <Button
                      className="h-9 self-stretch w-auto"
                      variant="outline"
                      size="default"
                      {...openWorkOrderPress}
                    >
                      {t("trade.workOrders.open.openWorkOrder")}
                    </Button>
                  </>
                }
              >
                {
                  <div className="flex flex-col gap-3.5 self-stretch">
                    <SpendingLimit
                      className="self-stretch"
                      state="asked"
                      cost={formatMinor(cost, currency, { digits: 0 })}
                      costLabel={t("trade.workOrders.limit.quotedToFix")}
                      diff={formatMinor(diff, currency, { digits: 0 })}
                      diffLabel={t("trade.workOrders.limit.overBy")}
                      hasDiff
                      hasMessage
                      limit={formatMinor(limit, currency, { digits: 0 })}
                      limitLabel={t("trade.workOrders.limit.spendingLimit")}
                      message={t("trade.workOrders.limit.askedNoAnswer", {
                        person,
                        when: formatDayTime(when2, {
                          weekday: "short",
                          year: false,
                          zone: timeZone,
                        }),
                      })}
                    />
                    <TimelineEntry
                      className="self-stretch"
                      kind="default"
                      body={body}
                      hasBody
                      meta={meta}
                      what={what}
                    />
                    <MessageDraft
                      className="self-stretch"
                      attached={attached}
                      hasActions={false}
                      hasAttached
                      hasSubject
                      subject={subject}
                      text={text}
                      to={t("trade.workOrders.approval.toAgain", { name: name14, agency })}
                    />
                  </div>
                }
              </ItemSheet>
            </AtWidth>
          )}
          {approvalOpen && (
            <AtWidth phone>
              <ItemSheet
                open
                onOpenChange={itemSheetOnOpenChange}
                title={title13}
                description={description}
                footer={
                  <>
                    <Button
                      className="h-11 self-stretch w-auto"
                      variant="default"
                      size="touch"
                      {...sendEmailPress}
                    >
                      {t("trade.workOrders.open.sendEmail", { name: name13 })}
                    </Button>
                    <Button
                      className="h-11 self-stretch w-auto"
                      variant="outline"
                      size="touch"
                      {...openWorkOrderPress}
                    >
                      {t("trade.workOrders.open.openWorkOrder")}
                    </Button>
                  </>
                }
              >
                {
                  <div className="flex flex-col gap-3.5 self-stretch">
                    <SpendingLimit
                      className="self-stretch"
                      state="asked"
                      cost={formatMinor(cost, currency, { digits: 0 })}
                      costLabel={t("trade.workOrders.limit.quotedToFix")}
                      diff={formatMinor(diff, currency, { digits: 0 })}
                      diffLabel={t("trade.workOrders.limit.overBy")}
                      hasDiff
                      hasMessage
                      limit={formatMinor(limit, currency, { digits: 0 })}
                      limitLabel={t("trade.workOrders.limit.spendingLimit")}
                      message={t("trade.workOrders.limit.askedNoAnswer", {
                        person,
                        when: formatDayTime(when2, {
                          weekday: "short",
                          year: false,
                          zone: timeZone,
                        }),
                      })}
                    />
                    <TimelineEntry
                      className="self-stretch"
                      kind="default"
                      body={body}
                      hasBody
                      meta={meta}
                      what={what}
                    />
                    <MessageDraft
                      className="self-stretch"
                      attached={attached}
                      hasActions={false}
                      hasAttached
                      hasSubject
                      subject={subject}
                      text={text}
                      to={t("trade.workOrders.approval.toAgain", { name: name14, agency })}
                    />
                  </div>
                }
              </ItemSheet>
            </AtWidth>
          )}
          {typed && (
            <AtWidth phone={false}>
              <ItemSheet
                open
                onOpenChange={itemSheetOnOpenChange}
                title={t("trade.workOrders.form.title")}
                description={description}
                footer={
                  <>
                    <Button
                      className="h-9 self-stretch w-auto"
                      variant="default"
                      size="default"
                      type="submit"
                      form={`${formId}-1`}
                    >
                      {t("trade.workOrders.form.add")}
                    </Button>
                    <Button
                      className="h-9 self-stretch w-auto"
                      variant="outline"
                      size="default"
                      {...cancelPress}
                    >
                      {t("trade.common.cancel")}
                    </Button>
                  </>
                }
              >
                {
                  <Form
                    id={`${formId}-1`}
                    className="flex flex-col gap-3 self-stretch"
                    noValidate
                    onSubmit={add}
                  >
                    <Field
                      className="self-stretch gap-1.5"
                      orientation="vertical"
                      need="required"
                      missing={t("trade.form.agency.missing")}
                    >
                      {
                        <>
                          <FieldLabel>{t("trade.workOrders.form.agency")}</FieldLabel>
                          <Select defaultValue={agency} {...agencySelect}>
                            <SelectTrigger className="h-9 self-stretch" size="default">
                              <SelectValue>
                                {agencySelect?.value === undefined ? agency : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{agencyOptions}</SelectContent>
                          </Select>
                        </>
                      }
                    </Field>
                    <div className="flex gap-3 items-start self-stretch">
                      <Field
                        className="min-w-0 flex-1 gap-1.5"
                        orientation="vertical"
                        need="optional"
                      >
                        {
                          <>
                            <FieldLabel>{t("trade.workOrders.form.propertyManager")}</FieldLabel>
                            <Select defaultValue={propertyManager} {...propertyManagerSelect}>
                              <SelectTrigger className="h-9 self-stretch" size="default">
                                <SelectValue>
                                  {propertyManagerSelect?.value === undefined
                                    ? propertyManager
                                    : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{propertyManagerOptions}</SelectContent>
                            </Select>
                          </>
                        }
                      </Field>
                      <Field
                        className="min-w-0 flex-1 gap-1.5"
                        orientation="vertical"
                        need="optional"
                      >
                        {
                          <>
                            <FieldLabel>{t("trade.workOrders.form.agencyNumber")}</FieldLabel>
                            <Input
                              className="h-9 self-stretch"
                              placeholder={t("trade.workOrders.form.agencyNumber.placeholder")}
                              {...agencyNumberInput}
                            />
                          </>
                        }
                      </Field>
                    </div>
                    <Field
                      className="self-stretch gap-1.5"
                      orientation="vertical"
                      need="required"
                      missing={t("trade.form.property.missing")}
                    >
                      {
                        <>
                          <FieldLabel>{t("trade.workOrders.form.property")}</FieldLabel>
                          <Select {...propertySelect}>
                            <SelectTrigger className="h-9 self-stretch" size="default">
                              <SelectValue
                                placeholder={t("trade.workOrders.form.property.placeholder")}
                              ></SelectValue>
                            </SelectTrigger>
                            <SelectContent>{propertyOptions}</SelectContent>
                          </Select>
                        </>
                      }
                    </Field>
                    <Field
                      className="self-stretch gap-1.5"
                      orientation="vertical"
                      need="required"
                      missing={t("trade.form.whatIsWrong.missing")}
                    >
                      {
                        <>
                          <FieldLabel>{t("trade.workOrders.form.whatIsWrong")}</FieldLabel>
                          <Textarea
                            className="self-stretch"
                            placeholder={t("trade.workOrders.form.whatIsWrong.placeholder")}
                            {...whatIsWrongTextarea}
                          />
                        </>
                      }
                    </Field>
                    <PersonName
                      title={t("trade.workOrders.form.tenant")}
                      firstInput={tenantFirstInput}
                      lastInput={tenantLastInput}
                    />
                    <Field
                      className="self-stretch gap-1.5"
                      orientation="vertical"
                      need="required"
                      missing={t("trade.form.mobile.missing")}
                    >
                      {
                        <>
                          <FieldLabel>{t("trade.workOrders.form.tenantMobile")}</FieldLabel>
                          <Input
                            className="h-9 self-stretch"
                            placeholder={t("trade.workOrders.form.tenantMobile.placeholder")}
                            {...tenantMobileInput}
                          />
                        </>
                      }
                    </Field>
                    <Field className="self-stretch gap-1.5" orientation="vertical" need="optional">
                      {
                        <>
                          <FieldLabel>{t("trade.workOrders.form.spendingLimit")}</FieldLabel>
                          <Input
                            className="h-9 self-stretch"
                            defaultValue={formatMinor(value2, currency, { digits: 0 })}
                            {...spendingLimitInput}
                          />
                          <FieldDescription className="self-stretch">
                            {t("trade.workOrders.usualLimit", { agency: agency2 })}
                          </FieldDescription>
                        </>
                      }
                    </Field>
                  </Form>
                }
              </ItemSheet>
            </AtWidth>
          )}
          {typed && (
            <AtWidth phone>
              <ItemSheet
                open
                onOpenChange={itemSheetOnOpenChange}
                title={t("trade.workOrders.form.title")}
                description={description}
                footer={
                  <>
                    <Button
                      className="h-11 self-stretch w-auto"
                      variant="default"
                      size="touch"
                      type="submit"
                      form={`${formId}-2`}
                    >
                      {t("trade.workOrders.form.add")}
                    </Button>
                    <Button
                      className="h-11 self-stretch w-auto"
                      variant="outline"
                      size="touch"
                      {...cancelPress}
                    >
                      {t("trade.common.cancel")}
                    </Button>
                  </>
                }
              >
                {
                  <Form
                    id={`${formId}-2`}
                    className="flex flex-col gap-3 self-stretch"
                    noValidate
                    onSubmit={add}
                  >
                    <Field
                      className="self-stretch gap-1.5"
                      orientation="vertical"
                      need="required"
                      missing={t("trade.form.agency.missing")}
                    >
                      {
                        <>
                          <FieldLabel>{t("trade.workOrders.form.agency")}</FieldLabel>
                          <Select defaultValue={agency} {...agencySelect}>
                            <SelectTrigger className="h-11 self-stretch" size="touch">
                              <SelectValue>
                                {agencySelect?.value === undefined ? agency : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{agencyOptions}</SelectContent>
                          </Select>
                        </>
                      }
                    </Field>
                    <div className="flex gap-3 items-start self-stretch">
                      <Field
                        className="min-w-0 flex-1 gap-1.5"
                        orientation="vertical"
                        need="optional"
                      >
                        {
                          <>
                            <FieldLabel>{t("trade.workOrders.form.propertyManager")}</FieldLabel>
                            <Select defaultValue={propertyManager} {...propertyManagerSelect}>
                              <SelectTrigger className="h-11 self-stretch" size="touch">
                                <SelectValue>
                                  {propertyManagerSelect?.value === undefined
                                    ? propertyManager
                                    : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{propertyManagerOptions}</SelectContent>
                            </Select>
                          </>
                        }
                      </Field>
                      <Field
                        className="min-w-0 flex-1 gap-1.5"
                        orientation="vertical"
                        need="optional"
                      >
                        {
                          <>
                            <FieldLabel>{t("trade.workOrders.form.agencyNumber")}</FieldLabel>
                            <Input
                              className="h-11 self-stretch"
                              placeholder={t("trade.workOrders.form.agencyNumber.placeholder")}
                              {...agencyNumberInput}
                            />
                          </>
                        }
                      </Field>
                    </div>
                    <Field
                      className="self-stretch gap-1.5"
                      orientation="vertical"
                      need="required"
                      missing={t("trade.form.property.missing")}
                    >
                      {
                        <>
                          <FieldLabel>{t("trade.workOrders.form.property")}</FieldLabel>
                          <Select {...propertySelect}>
                            <SelectTrigger className="h-11 self-stretch" size="touch">
                              <SelectValue
                                placeholder={t("trade.workOrders.form.property.placeholder")}
                              ></SelectValue>
                            </SelectTrigger>
                            <SelectContent>{propertyOptions}</SelectContent>
                          </Select>
                        </>
                      }
                    </Field>
                    <Field
                      className="self-stretch gap-1.5"
                      orientation="vertical"
                      need="required"
                      missing={t("trade.form.whatIsWrong.missing")}
                    >
                      {
                        <>
                          <FieldLabel>{t("trade.workOrders.form.whatIsWrong")}</FieldLabel>
                          <Textarea
                            className="h-16 self-stretch"
                            placeholder={t("trade.workOrders.form.whatIsWrong.placeholder")}
                            {...whatIsWrongTextarea}
                          />
                        </>
                      }
                    </Field>
                    <PersonName
                      title={t("trade.workOrders.form.tenant")}
                      size="touch"
                      firstInput={tenantFirstInput}
                      lastInput={tenantLastInput}
                    />
                    <Field
                      className="self-stretch gap-1.5"
                      orientation="vertical"
                      need="required"
                      missing={t("trade.form.mobile.missing")}
                    >
                      {
                        <>
                          <FieldLabel>{t("trade.workOrders.form.tenantMobile")}</FieldLabel>
                          <Input
                            className="h-11 self-stretch"
                            placeholder={placeholder}
                            {...tenantMobileInput}
                          />
                        </>
                      }
                    </Field>
                    <Field className="self-stretch gap-1.5" orientation="vertical" need="optional">
                      {
                        <>
                          <FieldLabel>{t("trade.workOrders.form.spendingLimit")}</FieldLabel>
                          <Input
                            className="h-11 self-stretch"
                            defaultValue={formatMinor(value2, currency, { digits: 0 })}
                            {...spendingLimitInput}
                          />
                          <FieldDescription className="self-stretch">
                            {t("trade.workOrders.usualLimit", { agency: agency2 })}
                          </FieldDescription>
                        </>
                      }
                    </Field>
                  </Form>
                }
              </ItemSheet>
            </AtWidth>
          )}
        </>
      )}
    </div>
  );
}
