import { formatMinor } from "@composable-os/client";
import { t } from "@composable-os/pack-jobs/messages";
import { Button } from "@composable-os/ui/components/button";
import { Item, ItemContent, ItemDescription, ItemTitle } from "@composable-os/ui/components/item";
import { ItemSheet } from "@composable-os/ui/components/item-sheet";
import { PageCount } from "@composable-os/ui/components/page-header";
import { PageHeader } from "@composable-os/ui/components/page-layout";
import { Queue, QueueGroup, WorkRow } from "@composable-os/ui/components/queue";
import { PlusIcon } from "lucide-react";
import { type ComponentProps, type FormEvent, type ReactNode, useId } from "react";
import { Field, FieldDescription, FieldLabel, Form } from "../../../../blocks/ui-field/field";
import { Input } from "../../../../blocks/ui-input/input";
import {
  Select,
  SelectContent,
  SelectTrigger,
  SelectValue,
} from "../../../../blocks/ui-select/select";
import { Textarea } from "../../../../blocks/ui-textarea/textarea";
import { PersonName } from "../../../../packs/jobs/blocks/jobs-parts/person-name";

export interface WorkOrderFromEmailViewWorkRow {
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

export interface WorkOrderFromEmailViewWorkRow2 {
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

export interface WorkOrderFromEmailViewWorkRow3 {
  id: string;
  fact1: string;
  fact2: string;
  fact3: string;
  line: string;
  name: string;
  title: string;
}

export interface WorkOrderFromEmailViewWorkRow4 {
  id: string;
  fact1: string;
  fact2: string;
  fact3: string;
  line: string;
  name: string;
  title: string;
  divider: boolean;
}

export interface WorkOrderFromEmailViewWorkRow5 {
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

export interface WorkOrderFromEmailViewQueueGroup {
  id: string;
  label: string;
  count: number;
  workRows: WorkOrderFromEmailViewWorkRow5[];
}

export interface WorkOrderFromEmailViewProps {
  newPress?: Partial<ComponentProps<typeof Button>>;
  pageCount: ComponentProps<typeof PageCount>["value"];
  queueGroups: WorkOrderFromEmailViewQueueGroup[];
  description: string;
  /** Add was pressed and nothing the form needs is missing. */
  onAdd?: () => void;
  notAWorkOrderPress?: Partial<ComponentProps<typeof Button>>;
  title13: string;
  agency: string;
  agencySelect?: Partial<ComponentProps<typeof Select>>;
  propertyManager: string;
  propertyManagerSelect?: Partial<ComponentProps<typeof Select>>;
  agencysNumber: string;
  agencyNumberInput?: Partial<ComponentProps<typeof Input>>;
  property: string;
  propertySelect?: Partial<ComponentProps<typeof Select>>;
  whatIsWrong: string;
  whatIsWrongTextarea?: Partial<ComponentProps<typeof Textarea>>;
  tenantFirstName: string;
  tenantFirstInput?: Partial<ComponentProps<typeof Input>>;
  tenantLastName: string;
  tenantLastInput?: Partial<ComponentProps<typeof Input>>;
  tenantsMobile: string;
  tenantMobileInput?: Partial<ComponentProps<typeof Input>>;
  value: number;
  currency: string;
  spendingLimitInput?: Partial<ComponentProps<typeof Input>>;
  agency2: string;
  itemChildren?: ReactNode;
  agencyOptions?: ReactNode;
  propertyManagerOptions?: ReactNode;
  propertyOptions?: ReactNode;
  itemSheetOnOpenChange?: ComponentProps<typeof ItemSheet>["onOpenChange"];
}

export function WorkOrderFromEmailView({
  newPress,
  pageCount,
  queueGroups,
  description,
  onAdd,
  notAWorkOrderPress,
  title13,
  agency,
  agencySelect,
  propertyManager,
  propertyManagerSelect,
  agencysNumber,
  agencyNumberInput,
  property,
  propertySelect,
  whatIsWrong,
  whatIsWrongTextarea,
  tenantFirstName,
  tenantFirstInput,
  tenantLastName,
  tenantLastInput,
  tenantsMobile,
  tenantMobileInput,
  value,
  currency,
  spendingLimitInput,
  agency2,
  itemChildren,
  agencyOptions,
  propertyManagerOptions,
  propertyOptions,
  itemSheetOnOpenChange,
}: WorkOrderFromEmailViewProps) {
  const formId = useId();
  const add = (event: FormEvent) => {
    event.preventDefault();
    onAdd?.();
  };
  return (
    <div className="flex flex-col items-start">
      <PageHeader
        className="self-stretch"
        title={t("trade.workOrders.title")}
        count={<PageCount value={pageCount} />}
        actions={
          <Button className="h-9" variant="default" size="default" {...newPress}>
            <PlusIcon />
            {t("trade.workOrders.new")}
          </Button>
        }
      />
      <Queue
        className="self-stretch"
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
                hasName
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
      <ItemSheet
        open
        onOpenChange={itemSheetOnOpenChange}
        title={t("trade.workOrders.check.title")}
        description={description}
        footer={
          <>
            <Button
              className="h-9 self-stretch w-auto"
              variant="default"
              size="default"
              type="submit"
              form={formId}
            >
              {t("trade.workOrders.form.add")}
            </Button>
            <Button
              className="h-9 self-stretch w-auto"
              variant="outline"
              size="default"
              {...notAWorkOrderPress}
            >
              {t("trade.workOrders.form.notAWorkOrder")}
            </Button>
          </>
        }
      >
        {
          <Form id={formId} className="flex flex-col gap-3 self-stretch" noValidate onSubmit={add}>
            <Item className="h-17.75 self-stretch" variant="muted" size="sm">
              <ItemContent>
                <ItemTitle>{title13}</ItemTitle>
                <ItemDescription>{itemChildren}</ItemDescription>
              </ItemContent>
            </Item>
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
              <Field className="min-w-0 flex-1 gap-1.5" orientation="vertical" need="optional">
                {
                  <>
                    <FieldLabel>{t("trade.workOrders.form.propertyManager")}</FieldLabel>
                    <Select defaultValue={propertyManager} {...propertyManagerSelect}>
                      <SelectTrigger className="h-9 self-stretch" size="default">
                        <SelectValue>
                          {propertyManagerSelect?.value === undefined ? propertyManager : undefined}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>{propertyManagerOptions}</SelectContent>
                    </Select>
                  </>
                }
              </Field>
              <Field className="min-w-0 flex-1 gap-1.5" orientation="vertical" need="optional">
                {
                  <>
                    <FieldLabel>{t("trade.workOrders.form.agencyNumber")}</FieldLabel>
                    <Input
                      className="h-9 self-stretch"
                      defaultValue={agencysNumber}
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
                  <Select defaultValue={property} {...propertySelect}>
                    <SelectTrigger className="h-9 self-stretch" size="default">
                      <SelectValue>
                        {propertySelect?.value === undefined ? property : undefined}
                      </SelectValue>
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
                    defaultValue={whatIsWrong}
                    {...whatIsWrongTextarea}
                  />
                </>
              }
            </Field>
            <PersonName
              title={t("trade.workOrders.form.tenant")}
              firstInput={{ defaultValue: tenantFirstName, ...tenantFirstInput }}
              lastInput={{ defaultValue: tenantLastName, ...tenantLastInput }}
            />
            <Field
              className="self-stretch gap-1.5"
              orientation="vertical"
              need="required"
              missing={t("trade.form.mobile.missing")}
            >
              <FieldLabel>{t("trade.workOrders.form.tenantMobile")}</FieldLabel>
              <Input
                className="h-9 self-stretch"
                defaultValue={tenantsMobile}
                {...tenantMobileInput}
              />
            </Field>
            <Field className="self-stretch gap-1.5" orientation="vertical" need="optional">
              {
                <>
                  <FieldLabel>{t("trade.workOrders.form.spendingLimit")}</FieldLabel>
                  <Input
                    className="h-9 self-stretch"
                    defaultValue={formatMinor(value, currency, { digits: 0 })}
                    {...spendingLimitInput}
                  />
                  <FieldDescription className="self-stretch">
                    {t("trade.workOrders.limitNotInEmail", { agency: agency2 })}
                  </FieldDescription>
                </>
              }
            </Field>
          </Form>
        }
      </ItemSheet>
    </div>
  );
}
