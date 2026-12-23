import { t } from "@composable-os/pack-jobs/messages";
import { AtWidth } from "@composable-os/ui/components/at-width";
import { Button } from "@composable-os/ui/components/button";
import { EmptyState } from "@composable-os/ui/components/empty-state";
import { ItemSheet } from "@composable-os/ui/components/item-sheet";
import { PageCount } from "@composable-os/ui/components/page-header";
import { PageHeader } from "@composable-os/ui/components/page-layout";
import { QueueGroup, WorkRow } from "@composable-os/ui/components/queue";
import { Toggle } from "@composable-os/ui/components/toggle";
import { PlusIcon } from "lucide-react";
import { type ComponentProps, type FormEvent, type ReactNode, useId } from "react";
import { Field, FieldLabel, Form } from "../../../../blocks/ui-field/field";
import { Input } from "../../../../blocks/ui-input/input";
import {
  Select,
  SelectContent,
  SelectTrigger,
  SelectValue,
} from "../../../../blocks/ui-select/select";
import { Textarea } from "../../../../blocks/ui-textarea/textarea";
import { PersonName } from "../../../../packs/jobs/blocks/jobs-parts/person-name";

export interface PropertiesViewWorkRow {
  id: string;
  attention?: string;
  fact1: string;
  fact3: string;
  line: string;
  title: string;
  divider: boolean;
  hasAttention: boolean;
}

export interface PropertiesViewWorkRow2 {
  id: string;
  fact1: string;
  fact3: string;
  line: string;
  title: string;
  divider: boolean;
}

export interface PropertiesViewQueueGroup {
  id: string;
  agency: string;
  count: number;
  workRows: PropertiesViewWorkRow[];
}

export interface PropertiesViewProps {
  newOpen?: boolean;
  noMatch?: boolean;
  newPress?: Partial<ComponentProps<typeof Button>>;
  pageCount: ComponentProps<typeof PageCount>["value"];
  inputInput?: Partial<ComponentProps<typeof Input>>;
  count: number;
  agencySelect?: Partial<ComponentProps<typeof Select>>;
  count2: number;
  repeatFaultsPress?: Partial<ComponentProps<typeof Toggle>>;
  count3: number;
  openWorkOrdersPress?: Partial<ComponentProps<typeof Toggle>>;
  queueGroups: PropertiesViewQueueGroup[];
  buttonPress?: Partial<ComponentProps<typeof Button>>;
  /** Add was pressed and nothing the form needs is missing. */
  onAdd?: () => void;
  cancelPress?: Partial<ComponentProps<typeof Button>>;
  address: string;
  addressInput?: Partial<ComponentProps<typeof Input>>;
  agency4: string;
  agencySelect2?: Partial<ComponentProps<typeof Select>>;
  landlordFirstInput?: Partial<ComponentProps<typeof Input>>;
  landlordLastInput?: Partial<ComponentProps<typeof Input>>;
  tenantFirstInput?: Partial<ComponentProps<typeof Input>>;
  tenantLastInput?: Partial<ComponentProps<typeof Input>>;
  tenantMobileInput?: Partial<ComponentProps<typeof Input>>;
  gettingInTextarea?: Partial<ComponentProps<typeof Textarea>>;
  value: string;
  valueInput?: Partial<ComponentProps<typeof Input>>;
  agencyOptions?: ReactNode;
  selectTriggerChildren?: ReactNode;
  itemSheetOnOpenChange?: ComponentProps<typeof ItemSheet>["onOpenChange"];
}

export function PropertiesView({
  newOpen = false,
  noMatch = false,
  newPress,
  pageCount,
  inputInput,
  count,
  agencySelect,
  count2,
  repeatFaultsPress,
  count3,
  openWorkOrdersPress,
  queueGroups,
  buttonPress,
  onAdd,
  cancelPress,
  address,
  addressInput,
  agency4,
  agencySelect2,
  landlordFirstInput,
  landlordLastInput,
  tenantFirstInput,
  tenantLastInput,
  tenantMobileInput,
  gettingInTextarea,
  value,
  valueInput,
  agencyOptions,
  selectTriggerChildren,
  itemSheetOnOpenChange,
}: PropertiesViewProps) {
  const formId = useId();
  const add = (event: FormEvent) => {
    event.preventDefault();
    onAdd?.();
  };
  return (
    <div className="flex flex-col items-start">
      <>
        <PageHeader
          className="self-stretch max-md:hidden"
          title={t("trade.properties.title")}
          count={<PageCount value={pageCount} />}
          actions={
            <Button className="h-9" variant="default" size="default" {...newPress}>
              <PlusIcon />
              {t("trade.properties.new")}
            </Button>
          }
        />
        <PageHeader
          className="self-stretch md:hidden"
          title={t("trade.properties.title")}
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
      </>
      <div className="flex flex-col gap-5 md:px-6 md:pt-5 md:pb-8 items-start self-stretch max-md:px-4 max-md:pt-4 max-md:pb-6">
        <div className="flex gap-2 md:items-center self-stretch max-md:flex-col max-md:items-start">
          <>
            {!noMatch && (
              <Input
                className="w-80 shrink-0 h-9 max-md:hidden"
                placeholder={t("trade.properties.search")}
                {...inputInput}
              />
            )}
            <Input
              className="h-11 self-stretch md:hidden"
              placeholder={t("trade.properties.search")}
              {...inputInput}
            />
            {noMatch && (
              <Input
                className="w-80 shrink-0 h-9 max-md:hidden"
                defaultValue={value}
                {...valueInput}
              />
            )}
          </>
          <div className="flex flex-wrap gap-2 items-start self-stretch md:hidden">
            <Select defaultValue={t("trade.properties.filter.agency", { count })} {...agencySelect}>
              <SelectTrigger className="w-60 shrink-0 h-11" size="touch">
                <SelectValue>
                  {agencySelect?.value === undefined
                    ? t("trade.properties.filter.agency", { count })
                    : undefined}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>{agencyOptions}</SelectContent>
            </Select>
            <Toggle
              className="max-w-full h-11 min-w-11"
              variant="outline"
              size="touch"
              {...repeatFaultsPress}
            >
              {t("trade.properties.filter.repeatFaults", { count: count2 })}
            </Toggle>
            <Toggle
              className="max-w-full h-11 min-w-11"
              variant="outline"
              size="touch"
              {...openWorkOrdersPress}
            >
              {t("trade.properties.filter.openWorkOrders", { count: count3 })}
            </Toggle>
          </div>
          <div className="contents max-md:hidden">
            <Select defaultValue={t("trade.properties.filter.agency", { count })} {...agencySelect}>
              <SelectTrigger className="w-60 shrink-0 h-8" size="sm">
                <SelectValue>
                  {agencySelect?.value === undefined
                    ? t("trade.properties.filter.agency", { count })
                    : undefined}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>{agencyOptions}</SelectContent>
            </Select>
          </div>
          {!noMatch && (
            <Toggle
              className="h-8 min-w-8 max-md:hidden"
              variant="outline"
              size="sm"
              {...repeatFaultsPress}
            >
              {t("trade.properties.filter.repeatFaults", { count: count2 })}
            </Toggle>
          )}
          {!noMatch && (
            <Toggle
              className="h-8 min-w-8 max-md:hidden"
              variant="outline"
              size="sm"
              {...openWorkOrdersPress}
            >
              {t("trade.properties.filter.openWorkOrders", { count: count3 })}
            </Toggle>
          )}
        </div>
        {noMatch && (
          <div className="flex flex-col gap-4 py-8 items-center self-stretch max-md:hidden">
            <EmptyState
              className="w-128"
              title={t("trade.properties.empty.noMatch")}
              description={t("trade.properties.empty.noMatchDescription")}
            />
          </div>
        )}
        {!noMatch &&
          queueGroups.map((queueGroup) => (
            <QueueGroup
              key={queueGroup.id}
              className="self-stretch"
              tone="plain"
              hasNote={false}
              label={queueGroup.agency}
              rows={queueGroup.workRows.map((workRow) => (
                <WorkRow
                  key={workRow.id}
                  className="self-stretch"
                  state="default"
                  attention={workRow.attention}
                  divider={workRow.divider}
                  fact1={workRow.fact1}
                  fact3={workRow.fact3}
                  hasAction={false}
                  hasAttention={workRow.hasAttention}
                  hasFact1
                  hasFact2={false}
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
      {newOpen && (
        <AtWidth phone={false}>
          <ItemSheet
            open
            onOpenChange={itemSheetOnOpenChange}
            title={t("trade.properties.form.title")}
            footer={
              <>
                <Button
                  className="h-9 self-stretch w-auto"
                  variant="default"
                  size="default"
                  type="submit"
                  form={formId}
                >
                  {t("trade.properties.form.add")}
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
                id={formId}
                className="flex flex-col gap-3 self-stretch"
                noValidate
                onSubmit={add}
              >
                <Field
                  className="self-stretch gap-1.5"
                  orientation="vertical"
                  need="required"
                  missing={t("trade.form.address.missing")}
                >
                  {
                    <>
                      <FieldLabel>{t("trade.properties.form.address")}</FieldLabel>
                      <Input
                        className="h-9 self-stretch"
                        defaultValue={address}
                        {...addressInput}
                      />
                    </>
                  }
                </Field>
                <Field className="self-stretch gap-1.5" orientation="vertical" need="optional">
                  {
                    <>
                      <FieldLabel>{t("trade.properties.form.agency")}</FieldLabel>
                      <Select defaultValue={agency4} {...agencySelect2}>
                        <SelectTrigger className="h-9 self-stretch" size="default">
                          <SelectValue>{agency4}</SelectValue>
                        </SelectTrigger>
                        <SelectContent>{selectTriggerChildren}</SelectContent>
                      </Select>
                    </>
                  }
                </Field>
                <PersonName
                  title={t("trade.properties.form.landlord")}
                  need="optional"
                  firstInput={landlordFirstInput}
                  lastInput={landlordLastInput}
                />
                <PersonName
                  title={t("trade.properties.form.tenant")}
                  need="optional"
                  firstInput={tenantFirstInput}
                  lastInput={tenantLastInput}
                />
                <Field className="self-stretch gap-1.5" orientation="vertical" need="optional">
                  {
                    <>
                      <FieldLabel>{t("trade.properties.form.tenantMobile")}</FieldLabel>
                      <Input
                        className="h-9 self-stretch"
                        placeholder={t("trade.properties.form.tenantMobile.placeholder")}
                        {...tenantMobileInput}
                      />
                    </>
                  }
                </Field>
                <Field className="self-stretch gap-1.5" orientation="vertical" need="optional">
                  {
                    <>
                      <FieldLabel>{t("trade.properties.form.gettingIn")}</FieldLabel>
                      <Textarea
                        className="self-stretch"
                        placeholder={t("trade.properties.form.gettingIn.placeholder")}
                        {...gettingInTextarea}
                      />
                    </>
                  }
                </Field>
              </Form>
            }
          </ItemSheet>
        </AtWidth>
      )}
    </div>
  );
}
